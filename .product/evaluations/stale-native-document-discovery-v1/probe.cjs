const fs = require('node:fs');
const path = require('node:path');
const vscode = require('vscode');
const directory = process.env.PD043_DIRECTORY;
const library = process.env.PROMPTDECK_LIBRARY;
const delay = ms => new Promise(done => setTimeout(done, ms));
const readLines = name => {
  const file = path.join(directory, name);
  return fs.existsSync(file) ? fs.readFileSync(file, 'utf8').trim().split('\n').filter(Boolean).map(JSON.parse) : [];
};
async function waitFor(name) {
  const file = path.join(directory, name);
  const deadline = Date.now() + 30000;
  while (!fs.existsSync(file)) {
    if (Date.now() > deadline) throw Error('Coordination timeout ' + name);
    await delay(20);
  }
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}
exports.run = async () => {
  const report = { evidenceType: 'synthetic actual dirty native document then sequential CLI edit', version: vscode.version };
  const persist = () => fs.writeFileSync(path.join(directory, 'native-result.json'), JSON.stringify(report, null, 2));
  try {
    await vscode.extensions.getExtension('promptdeck.promptdeck-vscode').activate();
    const document = await vscode.workspace.openTextDocument(vscode.Uri.parse('promptdeck:/stale-record.prompt.md'));
    const editor = await vscode.window.showTextDocument(document);
    const initial = document.getText();
    if (!initial.includes('BASE-BODY')) throw Error('Synthetic base body missing');
    const draft = initial.replace('BASE-BODY', 'NATIVE-DRAFT-BODY')
      .replace('title: Base title', 'title: Native draft title')
      .replace('description: Base description', 'description: Native draft description')
      .replace('aliases: [/base-alias]', 'aliases: [/native-alias]')
      .replace('tags: [base-tag]', 'tags: [native-tag]');
    const accepted = await editor.edit(edit => edit.replace(new vscode.Range(document.positionAt(0), document.positionAt(initial.length)), draft));
    if (!accepted || !document.isDirty || document.getText() !== draft) throw Error('Native draft setup failed');
    const observe = () => ({
      uri: document.uri.toString(), text: document.getText(), dirty: document.isDirty,
      version: document.version, activeDocument: vscode.window.activeTextEditor?.document.uri.toString(),
      selection: editor.selections.map(selection => ({ anchor: selection.anchor, active: selection.active })),
      library: JSON.parse(fs.readFileSync(library, 'utf8')),
      feedback: readLines('feedback.jsonl'), copies: readLines('copies.jsonl')
    });
    report.initial = { text: initial };
    report.ready = observe();
    fs.writeFileSync(path.join(directory, 'native-ready.json'), JSON.stringify(report.ready));
    report.external = await waitFor('external-complete.json');
    report.beforeSave = observe();
    try {
      await vscode.commands.executeCommand('workbench.action.files.save');
      report.save = { commandResolved: true };
    } catch (error) { report.save = { commandResolved: false, error: String(error) }; }
    await delay(150);
    report.afterSave = observe();
    report.completed = true;
  } catch (error) { report.error = String(error.stack || error); }
  finally { persist(); }
};
