const fs = require('node:fs');
const file = process.argv[2];
const text = fs.readFileSync(file, 'utf8');
const end = text.indexOf('\n---\n', 4);
if (end < 0) throw Error('Expected synthetic prompt document');
fs.appendFileSync(process.env.PD060_EDITOR_LOG, JSON.stringify({file, initial:text}) + '\n');
fs.writeFileSync(file, text.slice(0, end + 5) + 'EDITOR-BODY\n');
