const fs = require('node:fs');
const path = require('node:path');
const vscode = require('vscode');
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
exports.run = async () => {
  const directory = process.env.PD038_COORD;
  const scenarios = JSON.parse(fs.readFileSync(process.env.PD038_SCENARIOS, 'utf8')).cases;
  const original = JSON.parse(fs.readFileSync(process.env.PROMPTDECK_LIBRARY, 'utf8'));
  const report = { evidenceType: 'synthetic-actual-native-VSCode-QuickPick', vscode: vscode.version, versions: process.versions, cases: [] };
  let sequence = 0;
  async function stage(index, phase, specification) {
    const current = sequence++;
    const ack = path.join(directory, `ack-${current}.json`);
    fs.writeFileSync(path.join(directory, 'stage.json'), JSON.stringify({ sequence: current, index, phase,
      title: `[Extension Development Host] PD-O38-INDEPENDENT-${index}.txt`, ...specification }));
    for (let repeat = 0; repeat < 200 && !fs.existsSync(ack); repeat++) await delay(50);
    if (!fs.existsSync(ack)) throw Error(`No verified renderer acknowledgment: ${current}`);
    return JSON.parse(fs.readFileSync(ack, 'utf8'));
  }
  const copies = () => fs.existsSync(process.env.PD038_COPIES) ? fs.readFileSync(process.env.PD038_COPIES, 'utf8').trim().split('\n').filter(Boolean).map(JSON.parse) : [];
  try {
    await vscode.extensions.getExtension('promptdeck.promptdeck-vscode').activate();
    for (const [index, scenario] of scenarios.entries()) {
      fs.writeFileSync(process.env.PROMPTDECK_LIBRARY, JSON.stringify(original));
      const doc = await vscode.workspace.openTextDocument(vscode.Uri.parse(`untitled:PD-O38-INDEPENDENT-${index}.txt`));
      const editor = await vscode.window.showTextDocument(doc);
      await editor.edit(builder => builder.insert(new vscode.Position(0, 0), 'BEFORE\n\nAFTER'));
      editor.selection = new vscode.Selection(1, 0, 1, 0);
      const copiesBefore = copies().length;
      let settled = false;
      const command = vscode.commands.executeCommand('promptdeck.' + scenario.command).then(() => { settled = true; });
      await delay(150);
      const promptObservation = await stage(index, 'prompt', { cue: scenario.cue, selectPrefix: scenario.selectPrefix,
        mayOpenAction: Boolean(scenario.action), cancel: Boolean(scenario.cancel), initialCue: scenario.initialCue, rapid: Boolean(scenario.rapid), optionalSelection: Boolean(scenario.optionalSelection) });
      await delay(100);
      let actionObservation = null;
      if (scenario.action && !settled) actionObservation = await stage(index, 'action', { cue: '', selectPrefix: scenario.action });
      if (!settled) await vscode.commands.executeCommand('workbench.action.closeQuickOpen');
      await Promise.race([command, delay(3000).then(() => { throw Error('Command did not finish after explicit cancel'); })]);
      const copied = copies().slice(copiesBefore), text = doc.getText();
      const unchanged = text === 'BEFORE\n\nAFTER';
      const contentPass = promptObservation.optionalSelectionUnavailable ? unchanged && copied.length === 0 : ['absent', 'cancel'].includes(scenario.expect) ? unchanged && copied.length === 0 :
        scenario.copyOnly ? unchanged && JSON.stringify(copied) === JSON.stringify([scenario.body]) : text === `BEFORE\n${scenario.body}\nAFTER` && copied.length === 0;
      report.cases.push({ id: scenario.id, cue: scenario.cue, promptObservation, actionObservation,
        text, copies: copied, library: JSON.parse(fs.readFileSync(process.env.PROMPTDECK_LIBRARY, 'utf8')),
        pass: contentPass && promptObservation.actualQuery === scenario.cue &&
          (scenario.expect !== 'absent' || promptObservation.rows.length === 0) });
      await vscode.commands.executeCommand('workbench.action.closeActiveEditor');
    }
    report.completed = true;
  } catch (error) { report.error = String(error.stack || error); }
  finally { fs.writeFileSync(process.env.PD038_RESULT, JSON.stringify(report, null, 2)); }
};
