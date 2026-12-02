const fs = require('node:fs');
const path = require('node:path');
const watches = JSON.parse(process.env.PD058_WATCHES);
const log = process.env.PD058_LOG;
const append = fs.appendFileSync.bind(fs);
function event(method, value) {
  if (value === 0) {
    append(log, JSON.stringify({ method, role: 'stdin', fd: 0 }) + '\n');
    return;
  }
  if (typeof value !== 'string' && !Buffer.isBuffer(value) && !(value instanceof URL)) return;
  const absolute = path.resolve(value instanceof URL ? require('node:url').fileURLToPath(value) : String(value));
  const role = Object.entries(watches).find(([, target]) => absolute === target || absolute.startsWith(target + path.sep))?.[0];
  if (role) append(log, JSON.stringify({ method, role, path: absolute }) + '\n');
}
for (const name of ['readFileSync', 'writeFileSync', 'appendFileSync', 'openSync', 'statSync', 'lstatSync', 'accessSync', 'existsSync', 'mkdirSync', 'mkdtempSync', 'readdirSync', 'rmdirSync', 'unlinkSync', 'rmSync', 'renameSync', 'realpathSync']) {
  const original = fs[name].bind(fs);
  const native = fs[name].native?.bind(fs);
  const wrapped = function (...args) {
    event(name, args[0]);
    if (name === 'renameSync') event(name + ':destination', args[1]);
    return original(...args);
  };
  if (native) wrapped.native = function (...args) { event(name + '.native', args[0]); return native(...args); };
  fs[name] = wrapped;
}
