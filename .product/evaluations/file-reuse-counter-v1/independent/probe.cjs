const fs = require('node:fs');
const path = require('node:path');
const { isDeepStrictEqual } = require('node:util');
const vscode = require('vscode');
const delay = milliseconds => new Promise(done => setTimeout(done, milliseconds));
exports.run = async () => {
  const directory = process.env.PD042_COORD;
  const libraryPath = process.env.PROMPTDECK_LIBRARY;
  const copyPath = process.env.PD042_COPIES;
  const specifications = JSON.parse(fs.readFileSync(process.env.PD042_SCENARIOS, 'utf8'));
  const original = JSON.parse(fs.readFileSync(libraryPath, 'utf8'));
  const authored = library => library.prompts.map(({ usageCount, useCount, lastUsedAt, ...prompt }) => prompt);
  const copies = () => fs.existsSync(copyPath) ? fs.readFileSync(copyPath, 'utf8').trim().split('\n').filter(Boolean).map(JSON.parse) : [];
  const report = { evidenceType: 'synthetic actual native repeated insertion counters', version: vscode.version, cases: [] };
  let sequence = 0;
  async function stage(index, use, specification) {
    const current = sequence++;
    const ack = path.join(directory, `ack-${current}.json`);
    fs.writeFileSync(path.join(directory, 'stage.json'), JSON.stringify({ sequence: current, phase: 'prompt', cue: '/' + specification.id,
      expectedPrefix: '/' + specification.id + specification.title,
      title: `[Extension Development Host] PD-O42-${index}-${use}.txt` }));
    for(let attempt = 0; attempt < 200 && !fs.existsSync(ack); attempt++) await delay(50);
    if (!fs.existsSync(ack)) throw Error('Verified native row acknowledgement missing');
    return JSON.parse(fs.readFileSync(ack, 'utf8'));
  }
  try {
    await vscode.extensions.getExtension('promptdeck.promptdeck-vscode').activate();
    for (const [index, specification] of specifications.entries()) {
      const prompt = original.prompts.find(item => item.id === specification.id);
      const observations = [];
      for (let use = 0; use < 2; use++) {
        const document = await vscode.workspace.openTextDocument(vscode.Uri.parse(`untitled:PD-O42-${index}-${use}.txt`));
        const editor = await vscode.window.showTextDocument(document);
        await editor.edit(builder => builder.insert(new vscode.Position(0, 0), 'BEFORE\n\nAFTER'));
        editor.selection = new vscode.Selection(1, 0, 1, 0);
        const beforeVersion = document.version;
        const before = JSON.parse(fs.readFileSync(libraryPath, 'utf8'));
        const command = vscode.commands.executeCommand('promptdeck.insertPrompt');
        await delay(100);
        const native = await stage(index, use, specification);
        await Promise.race([command, delay(5000).then(() => { throw Error('Native Insert did not finish'); })]);
        const after = JSON.parse(fs.readFileSync(libraryPath, 'utf8'));
        const saved = after.prompts.find(item => item.id === specification.id);
        const [usage, count] = specification.expected[use];
        const checks = {
          exactInsert: document.getText() === 'BEFORE\n' + prompt.body + '\nAFTER',
          nativeMutation: document.isDirty && document.version > beforeVersion,
          selectedCanonical: native.actualQuery === '/' + specification.id && native.selectedRow.startsWith('/' + specification.id + specification.title) && native.remainsAfterAccept === false,
          exactCounters: saved.usageCount === usage && saved.useCount === count,
          exactAuthored: isDeepStrictEqual(authored(original), authored(after)),
          exactSettings: isDeepStrictEqual(original.settings, after.settings),
          timestamp: typeof saved.lastUsedAt === 'string' && Number.isFinite(Date.parse(saved.lastUsedAt)),
          noClipboard: copies().length === 0
        };
        observations.push({ use: use + 1, native, before, after, text: document.getText(), dirty: document.isDirty, beforeVersion, afterVersion: document.version, checks, pass: Object.values(checks).every(Boolean) });
        await vscode.commands.executeCommand('workbench.action.revertAndCloseActiveEditor');
      }
      report.cases.push({ id: specification.id, observations, pass: observations.every(item => item.pass) });
    }
    report.completed = true;
  } catch (error) { report.error = String(error.stack || error); }
  finally { fs.writeFileSync(process.env.PD042_RESULT, JSON.stringify(report, null, 2)); }
};
