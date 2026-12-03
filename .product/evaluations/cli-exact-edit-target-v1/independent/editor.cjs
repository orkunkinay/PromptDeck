// Pinned deterministic noninteractive fixture; never invokes an external application.
const fs = require('node:fs');
const path = require('node:path');
const control = fs.realpathSync(process.env.PD104_CONTROL);
const filename = process.argv.at(-1);
if (!path.resolve(filename).startsWith(control + path.sep)) throw Error('Editor draft outside exact owned control root');
const initial = fs.readFileSync(filename, 'utf8');
fs.appendFileSync(path.join(control, 'editor-invocations.jsonl'), JSON.stringify({ filename, initial, pid: process.pid, openedAt: Date.now() }) + '\n');
fs.writeFileSync(path.join(control, 'editor-opened.json'), JSON.stringify({ filename, initial, pid: process.pid, openedAt: Date.now() }));
(async () => {
  if (process.env.PD104_HELD === '1') {
    const deadline = Date.now() + 10000;
    while (!fs.existsSync(path.join(control, 'release'))) {
      if (Date.now() > deadline) throw Error('Owned editor release cap');
      await new Promise(resolve => setTimeout(resolve, 20));
    }
  }
  const delimiter = initial.indexOf('\n---\n');
  if (delimiter < 0) throw Error('Actual editor draft missing frontmatter delimiter');
  const edited = initial.slice(0, delimiter) + '\n---\n' + process.env.PD104_EDITOR_BODY;
  fs.writeFileSync(filename, edited);
  fs.writeFileSync(path.join(control, 'editor-outcome.json'), JSON.stringify({ filename, initial, edited, pid: process.pid, closedAt: Date.now() }));
})().catch(error => {
  fs.writeFileSync(path.join(control, 'editor-error.json'), JSON.stringify({ error: String(error.stack || error) }));
  process.exitCode = 2;
});
