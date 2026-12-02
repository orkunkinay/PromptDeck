const fs = require('node:fs');
const path = require('node:path');
const folder = process.env.PD_DISCOVERY_CONTROL;
const filename = process.argv.at(-1);
const initial = fs.readFileSync(filename, 'utf8');
const opened = { filename, initial, editorPid: process.pid, mode: process.env.PD_DISCOVERY_MODE };
fs.writeFileSync(path.join(folder, 'opened.json'), JSON.stringify(opened));
const deadline = Date.now() + 15000;
async function main() {
  while (!fs.existsSync(path.join(folder, 'release'))) {
    if (Date.now() > deadline) throw Error('Synthetic editor release timeout');
    await new Promise(done => setTimeout(done, 20));
  }
  if (process.env.PD_DISCOVERY_MODE === 'cancel') {
    fs.writeFileSync(path.join(folder, 'editor-outcome.json'), JSON.stringify({ action: 'cancel', initial, filename }));
    process.exitCode = 1;
    return;
  }
  const closing = initial.indexOf('\n---\n');
  if (closing < 0) throw Error('Editor received no closing frontmatter delimiter');
  const header = initial.slice(0, closing).replace(/^title:.*$/m, 'title: Local stale title');
  const edited = header + '\n---\nLocal authored body\n';
  fs.writeFileSync(filename, edited);
  fs.writeFileSync(path.join(folder, 'editor-outcome.json'), JSON.stringify({ action: 'save', initial, edited, filename, existsBeforeExit: fs.existsSync(filename) }));
}
main().catch(error => { fs.writeFileSync(path.join(folder, 'editor-error.json'), JSON.stringify({ error: error.message })); process.exitCode = 2; });
