const fs = require('node:fs');
const path = require('node:path');
const vscode = require('vscode');
const delay = milliseconds => new Promise(done => setTimeout(done, milliseconds));
const directory = process.env.PD040_DIRECTORY;
const library = process.env.PROMPTDECK_LIBRARY;
const feedbackFile = process.env.PD040_FEEDBACK;
const readFeedback = () => fs.existsSync(feedbackFile) ? fs.readFileSync(feedbackFile, 'utf8').trim().split('\n').filter(Boolean).map(JSON.parse) : [];
async function waitFor(name) {
  const target = path.join(directory, name);
  const deadline = Date.now() + 30000;
  while (!fs.existsSync(target)) {
    if (Date.now() > deadline) throw Error('Native coordination timeout ' + name);
    await delay(20);
  }
  return JSON.parse(fs.readFileSync(target, 'utf8'));
}
exports.run = async () => {
  const report = { evidenceType: 'synthetic actual native prompt-document Save', version: vscode.version };
  const persist = () => fs.writeFileSync(path.join(directory, 'native-result.json'), JSON.stringify(report, null, 2));
  try {
    await vscode.extensions.getExtension('promptdeck.promptdeck-vscode').activate();
    const doc = await vscode.workspace.openTextDocument(vscode.Uri.parse('promptdeck:/mixed-beta.prompt.md'));
    const editor = await vscode.window.showTextDocument(doc);
    const initial = doc.getText();
    if (!initial.includes('B-BASE exact')) throw Error('Expected synthetic saved body missing');
    const edited = initial.replace('B-BASE exact', 'B-EDIT exact');
    const editAccepted = await editor.edit(builder => builder.replace(new vscode.Range(doc.positionAt(0), doc.positionAt(initial.length)), edited));
    if (!editAccepted || !doc.isDirty || doc.getText() !== edited) throw Error('Native draft edit did not take');
    report.before = { text: doc.getText(), dirty: doc.isDirty, library: JSON.parse(fs.readFileSync(library, 'utf8')) };
    fs.writeFileSync(path.join(directory, 'native-ready.json'), JSON.stringify({ uri: doc.uri.toString(), dirty: doc.isDirty }));
    await waitFor('save-first.json');
    const save = async () => {
      let receipt;
      try {
        await vscode.commands.executeCommand('workbench.action.files.save');
        receipt = { resolved: true };
      } catch (error) { receipt = { resolved: false, error: String(error) }; }
      await delay(100);
      return { receipt, text: doc.getText(), dirty: doc.isDirty, feedback: readFeedback(), library: JSON.parse(fs.readFileSync(library, 'utf8')) };
    };
    report.first = await save();
    report.first.knownBusy = report.first.feedback.some(item => /busy/i.test(item.message));
    report.first.noFalseSuccess = report.first.knownBusy ? report.first.dirty && report.first.text === edited : !report.first.dirty;
    fs.writeFileSync(path.join(directory, 'save-first-result.json'), JSON.stringify(report.first));
    const decision = await waitFor('after-cli.json');
    report.afterCli = { decision, text: doc.getText(), dirty: doc.isDirty, library: JSON.parse(fs.readFileSync(library, 'utf8')) };
    if (decision.retry === true) {
      if (!report.first.knownBusy) throw Error('Retry requested without a known busy receipt');
      report.retry = await save();
    }
    report.final = { text: doc.getText(), dirty: doc.isDirty, library: JSON.parse(fs.readFileSync(library, 'utf8')), feedback: readFeedback() };
    report.completed = true;
  } catch (error) { report.error = String(error.stack || error); }
  finally { persist(); }
};
