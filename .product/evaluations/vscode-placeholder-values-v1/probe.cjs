const fs = require('node:fs');
const path = require('node:path');
const { isDeepStrictEqual } = require('node:util');
const vscode = require('vscode');

const delay = milliseconds => new Promise(resolve => setTimeout(resolve, milliseconds));
const authored = prompt => {
  const { usageCount, useCount, lastUsedAt, ...fields } = prompt;
  return fields;
};

exports.run = async () => {
  const directory = process.env.PD044_COORD;
  const scenarios = JSON.parse(fs.readFileSync(process.env.PD044_SCENARIOS, 'utf8')).cases;
  const original = JSON.parse(fs.readFileSync(process.env.PROMPTDECK_LIBRARY, 'utf8'));
  const report = { evidenceType: 'synthetic-actual-native-VSCode-placeholder-values', vscode: vscode.version, versions: process.versions, cases: [] };
  let sequence = 0;
  const copies = () => fs.existsSync(process.env.PD044_COPIES)
    ? fs.readFileSync(process.env.PD044_COPIES, 'utf8').trim().split('\n').filter(Boolean).map(JSON.parse)
    : [];

  const stage = async (index, phase, specification) => {
    const current = sequence++;
    const acknowledgement = path.join(directory, 'ack-' + current + '.json');
    fs.writeFileSync(path.join(directory, 'stage.json'), JSON.stringify({
      sequence: current, index, phase,
      title: '[Extension Development Host] PD-O44-FIXED-' + index + '.txt',
      ...specification
    }));
    for (let attempt = 0; attempt < 200 && !fs.existsSync(acknowledgement); attempt++) await delay(50);
    if (!fs.existsSync(acknowledgement)) throw Error('No verified native acknowledgement ' + current);
    return JSON.parse(fs.readFileSync(acknowledgement, 'utf8'));
  };

  try {
    await vscode.extensions.getExtension('promptdeck.promptdeck-vscode').activate();
    for (const [index, scenario] of scenarios.entries()) {
      fs.writeFileSync(process.env.PROMPTDECK_LIBRARY, JSON.stringify(original));
      const document = await vscode.workspace.openTextDocument(vscode.Uri.parse('untitled:PD-O44-FIXED-' + index + '.txt'));
      const editor = await vscode.window.showTextDocument(document);
      await editor.edit(builder => builder.insert(new vscode.Position(0, 0), 'BEFORE\n\nAFTER'));
      editor.selection = new vscode.Selection(1, 0, 1, 0);
      const copyCount = copies().length;
      const command = vscode.commands.executeCommand('promptdeck.insertPrompt');
      await delay(150);
      const promptObservation = await stage(index, 'prompt', { cue: '/o44-' + scenario.id });
      const inputs = [];
      for (const [variableIndex, name] of scenario.names.entries()) {
        inputs.push(await stage(index, 'input', {
          name, cue: scenario.values[variableIndex],
          cancel: Boolean(scenario.cancel), keepInitial: Boolean(scenario.keepInitial)
        }));
        if (scenario.cancel) break;
      }
      await Promise.race([command, delay(3000).then(() => { throw Error('Insert command did not finish'); })]);
      const library = JSON.parse(fs.readFileSync(process.env.PROMPTDECK_LIBRARY, 'utf8'));
      const selected = library.prompts.find(prompt => prompt.id === scenario.id);
      const expectedBody = scenario.cancel ? '' : scenario.expected;
      const expectedText = 'BEFORE\n' + expectedBody + '\nAFTER';
      const expectedCaret = scenario.cancel ? 0 : expectedBody.length;
      const selection = [editor.selection.start.line, editor.selection.start.character, editor.selection.end.line, editor.selection.end.character];
      const checks = {
        exactText: document.getText() === expectedText,
        exactCaret: isDeepStrictEqual(selection, [1, expectedCaret, 1, expectedCaret]),
        exactPromptQuery: promptObservation.actualQuery === '/o44-' + scenario.id,
        exactEnteredValues: inputs.every((input, variableIndex) => input.actualQuery === scenario.values[variableIndex]),
        namedInputBoxes: inputs.every((input, variableIndex) => input.widgetText.includes('{{' + scenario.names[variableIndex] + '}}')),
        selectedCanonicalRow: promptObservation.active.length === 1 && promptObservation.active[0].startsWith('/o44-' + scenario.id + 'O44 ' + scenario.id),
        oneInputPerDistinctName: inputs.length === scenario.names.length,
        zeroClipboard: copies().length === copyCount,
        savedAuthoringUnchanged: isDeepStrictEqual(library.prompts.map(authored), original.prompts.map(authored)),
        usage: scenario.cancel
          ? isDeepStrictEqual(library, original)
          : selected.usageCount === 1 && selected.useCount === 1 && typeof selected.lastUsedAt === 'string' &&
            library.prompts.filter(prompt => prompt.id !== scenario.id).every(prompt => prompt.usageCount === 0 && prompt.useCount === 0)
      };
      report.cases.push({
        id: scenario.id, names: scenario.names, values: scenario.values, promptObservation, inputs,
        expectedText, actualText: document.getText(), selection, copies: copies().slice(copyCount), library,
        checks, pass: Object.values(checks).every(Boolean)
      });
      await vscode.commands.executeCommand('workbench.action.closeActiveEditor');
    }
    report.completed = true;
  } catch (error) {
    report.error = String(error.stack || error);
  } finally {
    fs.writeFileSync(process.env.PD044_RESULT, JSON.stringify(report, null, 2));
  }
};
