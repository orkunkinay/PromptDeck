const fs = require('node:fs');
const path = require('node:path');
const folder = process.env.PD046_CONTROL;
const filename = process.argv.at(-1);
const initial = fs.readFileSync(filename, 'utf8');
fs.writeFileSync(path.join(folder, 'opened.json'), JSON.stringify({ filename, initial, editorPid: process.pid }));
async function main() {
    const deadline = Date.now() + 20000;
    while (!fs.existsSync(path.join(folder, 'release'))) {
        if (Date.now() > deadline)
            throw Error('Synthetic non-GUI editor release timed out');
        await new Promise(done => setTimeout(done, 20));
    }
    const closing = initial.indexOf('\n---\n');
    if (closing < 0)
        throw Error('Editor received no frontmatter document');
    const title = process.env.PD046_FRESH === '1' ? 'Fresh informed title' : 'Pending local title';
    const body = process.env.PD046_FRESH === '1' ? 'EXPLICIT FRESH BODY\n' : 'INDEPENDENT LOCAL DRAFT\n';
    const edited = initial.slice(0, closing).replace(/^title:.*$/m, 'title: ' + title) + '\n---\n' + body;
    fs.writeFileSync(filename, edited);
    fs.writeFileSync(path.join(folder, 'editor-outcome.json'), JSON.stringify({ filename, initial, edited, action: 'save', existsBeforeExit: fs.existsSync(filename) }));
}
main().catch(error => { fs.writeFileSync(path.join(folder, 'editor-error.json'), JSON.stringify({ error: String(error.stack || error) })); process.exitCode = 2; });
