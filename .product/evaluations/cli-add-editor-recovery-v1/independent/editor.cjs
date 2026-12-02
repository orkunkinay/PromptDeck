const fs = require('node:fs');
const path = require('node:path');
const folder = process.env.PD_ADD_CONTROL;
const filename = process.argv.at(-1);
const mode = process.env.PD_ADD_MODE;
const initial = fs.readFileSync(filename, 'utf8');
const body = 'PRIVATE-INDEPENDENT-DRAFT\r\nUnicode café 😀\r\n\r\n';
let edited;
if (mode === 'recover') {
  const retained = fs.readFileSync(process.env.PD_ADD_RETAINED, 'utf8');
  edited = retained.replace(/^command:.*$/m, 'command: /independent-recovered').replace(/^aliases:.*$/m, 'aliases: []');
} else if (mode === 'malformed') {
  edited = '---\r\ncommand: /independent-added\r\ntitle: Broken header\r\n' + body;
} else {
  const aliases = mode === 'alias' ? '[/independent-held-alias]' : '[]';
  edited = ['---', 'command: /independent-added', 'title: Independent draft', 'aliases: ' + aliases, 'tags: []', 'description: Local recovery holdout', '---'].join('\r\n') + '\r\n' + body;
}
fs.appendFileSync(path.join(folder, 'invocations.jsonl'), JSON.stringify({ filename, mode, initial, edited, body }) + '\n');
fs.writeFileSync(filename, edited);
