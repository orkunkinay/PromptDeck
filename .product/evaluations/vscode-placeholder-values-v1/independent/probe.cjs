const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const vscode = require('vscode');
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
exports.run = async () => {
  const directory = process.env.PD044_COORD;
  const scenarios = JSON.parse(fs.readFileSync(process.env.PD044_SCENARIOS, 'utf8')).cases;
  const original = JSON.parse(fs.readFileSync(process.env.PROMPTDECK_LIBRARY, 'utf8'));
  const report = { evidenceType: 'synthetic actual native independent Search Copy placeholder values', vscode: vscode.version, versions: process.versions, cases: [] };
  let sequence = 0;
  const stage = async (index, phase, specification) => {
    const current = sequence++, ack = path.join(directory, 'ack-' + current + '.json');
    fs.writeFileSync(path.join(directory, 'stage.json'), JSON.stringify({ sequence: current, index, phase, title: '[Extension Development Host] PD-O44-INDEPENDENT-' + index + '.txt', ...specification }));
    for (let attempt = 0; attempt < 200 && !fs.existsSync(ack); attempt++) await delay(50);
    if (!fs.existsSync(ack)) throw Error('No verified native acknowledgment ' + current);
    return JSON.parse(fs.readFileSync(ack, 'utf8'));
  };
  const copies = () => fs.existsSync(process.env.PD044_COPIES) ? fs.readFileSync(process.env.PD044_COPIES, 'utf8').split('\n').filter(Boolean).map(line => JSON.parse(line)) : [];
  const ownAuthored = prompt => { const result = { ...prompt }; delete result.usageCount; delete result.useCount; delete result.lastUsedAt; return result; };
  try {
    await vscode.extensions.getExtension('promptdeck.promptdeck-vscode').activate();
    for (const [index, spec] of scenarios.entries()) {
      fs.writeFileSync(process.env.PROMPTDECK_LIBRARY, JSON.stringify(original));
      fs.writeFileSync(process.env.PD044_COPIES, '');
      const document = await vscode.workspace.openTextDocument(vscode.Uri.parse('untitled:PD-O44-INDEPENDENT-' + index + '.txt'));
      const editor = await vscode.window.showTextDocument(document);
      await editor.edit(builder => builder.insert(new vscode.Position(0, 0), 'PREFIX\nreplace me\nSUFFIX'));
      editor.selection = new vscode.Selection(1, 0, 1, 10);
      const beforeText = document.getText(), beforeSelection = [editor.selection.anchor.line, editor.selection.anchor.character, editor.selection.active.line, editor.selection.active.character];
      const operation = vscode.commands.executeCommand('promptdeck.' + spec.command);
      await delay(100);
      const promptObservation = await stage(index, 'prompt', { cue: '/independent-' + spec.id });
      let actionObservation;
      if (spec.command === 'searchPrompt') actionObservation = await stage(index, 'action', { cue: 'Insert at cursor' });
      const inputs = [];
      for (const [variableIndex, name] of spec.names.entries()) {
        inputs.push(await stage(index, 'input', { name, cue: spec.values[variableIndex], acceptDefault: Boolean(spec.acceptDefault), cancel: variableIndex === spec.cancelAt }));
        if (variableIndex === spec.cancelAt) break;
      }
      await Promise.race([operation, delay(3000).then(() => { throw Error('Native command did not finish'); })]);
      const cancelled = Number.isInteger(spec.cancelAt), copyOnly = spec.command === 'copyPrompt';
      const expectedText = cancelled || copyOnly ? beforeText : 'PREFIX\n' + spec.output + '\nSUFFIX';
      const after = JSON.parse(fs.readFileSync(process.env.PROMPTDECK_LIBRARY, 'utf8'));
      const savedPrompt = after.prompts.find(prompt => prompt.id === spec.id);
      const initialPrompt = original.prompts.find(prompt => prompt.id === spec.id);
      let authoredExact = true;
      try { assert.deepEqual(after.prompts.map(ownAuthored), original.prompts.map(ownAuthored)); } catch { authoredExact = false; }
      const expectedUsage = cancelled ? 4 : 5;
      const actualCopies = copies(), expectedCopies = !cancelled && copyOnly ? [spec.output] : [];
      const selection = [editor.selection.anchor.line, editor.selection.anchor.character, editor.selection.active.line, editor.selection.active.character];
      const checks = {
        promptQuery: promptObservation.actualQuery === '/independent-' + spec.id,
        actionQuery: !actionObservation || actionObservation.actualQuery === 'Insert at cursor',
        liveValues: inputs.every((input, i) => input.actualQuery === spec.values[i] && input.widgetText.includes(spec.names[i])),
        exactDocument: document.getText() === expectedText,
        exactCopies: JSON.stringify(actualCopies) === JSON.stringify(expectedCopies),
        exactUsage: savedPrompt.usageCount === expectedUsage && savedPrompt.useCount === expectedUsage,
        otherUsageUnchanged: after.prompts.filter(prompt => prompt.id !== spec.id).every(prompt => { const old = original.prompts.find(p => p.id === prompt.id); return prompt.usageCount === old.usageCount && prompt.useCount === old.useCount && prompt.lastUsedAt === old.lastUsedAt; }),
        authoredExact,
        cancelLibraryExact: !cancelled || JSON.stringify(after) === JSON.stringify(original),
        retainedSelection: (!cancelled && !copyOnly) || JSON.stringify(selection) === JSON.stringify(beforeSelection),
        defaultPrefill: !spec.acceptDefault || inputs[0].initialQuery === spec.defaultValues[0],
        optionalPrefill: !spec.optional || inputs[0].initialQuery === spec.defaultValues[0]
      };
      report.cases.push({ id: spec.id, spec, promptObservation, actionObservation, inputs, beforeText, expectedText, actualText: document.getText(), beforeSelection, selection, copies: actualCopies, initialPrompt, savedPrompt, library: after, checks, pass: Object.values(checks).every(Boolean) });
      fs.writeFileSync(process.env.PD044_RESULT, JSON.stringify({ ...report, incomplete: true }, null, 2));
      await vscode.commands.executeCommand('workbench.action.closeActiveEditor');
    }
    report.completed = true;
  } catch (error) { report.error = String(error.stack || error); }
  finally { fs.writeFileSync(process.env.PD044_RESULT, JSON.stringify(report, null, 2)); }
};
