const fs = require('node:fs');
const path = require('node:path');
const folder = process.env.PD_EDITOR_CONTROL;
const filename = process.argv.at(-1);
const initial = fs.readFileSync(filename, 'utf8');
const mode = process.env.PD_EDITOR_MODE || 'save';
const opened = { filename, initial, mode, editorPid: process.pid };
fs.appendFileSync(path.join(folder, 'openings.jsonl'), JSON.stringify(opened) + '\n');
fs.writeFileSync(path.join(folder, 'opened.json'), JSON.stringify(opened));
const deadline = Date.now() + 15000;
async function run() {
  while (!fs.existsSync(path.join(folder, 'release'))) {
    if (Date.now() > deadline) throw Error('Synthetic editor release timeout');
    await new Promise(done => setTimeout(done, 20));
  }
  if (mode === 'cancel') { fs.writeFileSync(path.join(folder, 'outcome.json'), JSON.stringify({ mode, filename, initial })); process.exitCode = 1; return; }
  if (mode === 'unchanged') { fs.writeFileSync(path.join(folder, 'outcome.json'), JSON.stringify({ mode, filename, initial, edited: initial })); return; }
  const close = initial.indexOf('\n---\n');
  if (close < 0) throw Error('Synthetic editor received no closing frontmatter delimiter');
  const title = mode === 'fresh' ? 'Fresh explicit title' : 'Local editor title';
  const body = mode === 'fresh' ? 'FRESH-EXPLICIT-BODY\n' : 'LOCAL-DRAFT-EXACT\nUnicode café 😀\n\n';
  const edited = initial.slice(0, close).replace(/^title:.*$/m, 'title: ' + title) + '\n---\n' + body;
  fs.writeFileSync(filename, edited);
  fs.writeFileSync(path.join(folder, 'outcome.json'), JSON.stringify({ mode, filename, initial, edited, title, body }));
}
run().catch(error => { fs.writeFileSync(path.join(folder, 'error.json'), JSON.stringify({ error: error.message })); process.exitCode = 2; });
