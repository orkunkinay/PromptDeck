const fs = require('node:fs');
const path = require('node:path');
const vscode = require('vscode');

const directory = process.env.PD043_FIXED_DIRECTORY;
const library = process.env.PROMPTDECK_LIBRARY;
const secondLibrary = process.env.PD043_SECOND_LIBRARY;
const scenario = JSON.parse(process.env.PD043_SCENARIO);
const delay = milliseconds => new Promise(done => setTimeout(done, milliseconds));
const lines = name => {
  const file = path.join(directory, name);
  return fs.existsSync(file) ? fs.readFileSync(file, 'utf8').trim().split('\n').filter(Boolean).map(JSON.parse) : [];
};
async function waitFor(name) {
  const target = path.join(directory, name);
  const deadline = Date.now() + 30000;
  while (!fs.existsSync(target)) {
    if (Date.now() > deadline) throw Error('Native coordination timeout ' + name);
    await delay(20);
  }
  return JSON.parse(fs.readFileSync(target, 'utf8'));
}
const writeReceipt = (name, value) => fs.writeFileSync(path.join(directory, name), JSON.stringify(value, null, 2));
const libraries = () => Object.fromEntries([library, secondLibrary].map(file => [file, {
  text: fs.readFileSync(file, 'utf8'), payload: JSON.parse(fs.readFileSync(file, 'utf8'))
}]));
const makeDraft = text => text.replace('BASE-BODY', 'NATIVE-DRAFT-BODY')
  .replace('title: Base title', 'title: Native draft title')
  .replace('description: Base description', 'description: Native draft description')
  .replace('aliases: [/base-alias]', 'aliases: [/native-alias]')
  .replace('tags: [base-tag]', 'tags: [native-tag]');

exports.run = async () => {
  const report = { evidenceType: 'synthetic actual native provider and packaged CLI', nativeVersion: vscode.version, cases: [] };
  const persist = () => writeReceipt('native-result.json', report);
  let document, editor;
  try {
    await vscode.extensions.getExtension('promptdeck.promptdeck-vscode').activate();
    const uri = vscode.Uri.parse('promptdeck:/stale-record.prompt.md');
    const observe = () => ({
      document: document ? {
        uri: document.uri.toString(), text: document.getText(), dirty: document.isDirty, closed: document.isClosed,
        version: document.version, active: vscode.window.activeTextEditor?.document.uri.toString(),
        selection: editor.selections.map(selection => ({
          anchor: { line: selection.anchor.line, character: selection.anchor.character },
          active: { line: selection.active.line, character: selection.active.character }
        }))
      } : null,
      configuredPath: vscode.workspace.getConfiguration('promptdeck').get('libraryPath'),
      libraries: libraries(), attempts: lines('attempts.jsonl'), mutations: lines('mutations.jsonl'),
      feedback: lines('feedback.jsonl'), copies: lines('copies.jsonl')
    });
    if (scenario.direct) {
      report.noNativeDocument = !vscode.workspace.textDocuments.some(item => item.uri.toString() === uri.toString());
      const initial = new TextDecoder().decode(await vscode.workspace.fs.readFile(uri));
      report.beforeSave = observe();
      await vscode.workspace.fs.writeFile(uri, new TextEncoder().encode(makeDraft(initial)));
      await delay(100);
      report.afterSave = observe();
      report.completed = true;
      return;
    }
    if (scenario.newDocument) {
      await vscode.commands.executeCommand('promptdeck.newPrompt');
      editor = vscode.window.activeTextEditor;
      document = editor?.document;
      if (!document || document.uri.scheme !== 'promptdeck' || !document.uri.query.includes('new=1')) throw Error('Native New did not open its document');
    } else {
      document = await vscode.workspace.openTextDocument(uri);
      editor = await vscode.window.showTextDocument(document);
    }
    const initialText = document.getText();
    report.initialText = initialText;
    const draft = scenario.newDocument
      ? '---\ncommand: /new-native\ntitle: Native draft title\naliases: [/native-alias]\ntags: [native-tag]\ndescription: Native draft description\n---\nNATIVE-DRAFT-BODY\n'
      : makeDraft(initialText);
    const replace = async text => {
      const accepted = await editor.edit(builder => builder.replace(new vscode.Range(document.positionAt(0), document.positionAt(document.getText().length)), text));
      if (!accepted || document.getText() !== text || !document.isDirty) throw Error('Actual native draft edit failed');
      const offset = text.indexOf('BODY');
      editor.selection = new vscode.Selection(document.positionAt(offset + 4), document.positionAt(offset));
    };
    await replace(draft);
    report.ready = observe();
    writeReceipt('native-ready.json', report.ready);
    report.external = await waitFor('external-complete.json');
    if (scenario.external === 'path') {
      await vscode.workspace.getConfiguration('promptdeck').update('libraryPath', secondLibrary, vscode.ConfigurationTarget.Global);
    }
    if (scenario.incidentalRead) {
      report.incidentalRead = new TextDecoder().decode(await vscode.workspace.fs.readFile(document.uri));
      report.afterIncidentalRead = observe();
    }
    report.beforeSave = observe();
    const save = async () => {
      let receipt;
      try {
        await vscode.commands.executeCommand('workbench.action.files.save');
        receipt = { commandResolved: true };
      } catch (error) { receipt = { commandResolved: false, error: String(error) }; }
      await delay(120);
      return { receipt, ...observe() };
    };
    report.firstSave = await save();
    if (scenario.recover) {
      report.reloadCommand = { id: 'workbench.action.revertAndCloseActiveEditor', started: true };
      await vscode.commands.executeCommand(report.reloadCommand.id);
      report.reloadCommand.completed = true;
      await delay(70);
      report.originalClosed = document.isClosed;
      document = await vscode.workspace.openTextDocument(uri);
      editor = await vscode.window.showTextDocument(document);
      report.reopened = observe();
      await replace(document.getText().replace(/(?:CLI-NEW-BODY|NATIVE-DRAFT-BODY)/g, 'FRESH-NATIVE-BODY'));
      report.beforeFreshSave = observe();
      report.freshSave = await save();
    }
    if (scenario.repeat) {
      await replace(document.getText().replace('NATIVE-DRAFT-BODY', 'NATIVE-SECOND-BODY'));
      report.beforeRepeat = observe();
      report.repeatSave = await save();
    }
    report.afterSave = observe();
    report.completed = true;
  } catch (error) { report.error = String(error.stack || error); }
  finally { persist(); }
};
