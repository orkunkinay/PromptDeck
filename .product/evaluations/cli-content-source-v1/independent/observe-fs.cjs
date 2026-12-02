const fs = require('node:fs');
const path = require('node:path');
const append = fs.appendFileSync.bind(fs);
const watches = JSON.parse(process.env.PD060_WATCHES);
function record(method, value) {
  if (value === 0) {
    append(process.env.PD060_ACCESS_LOG, JSON.stringify({method,role:'stdin',fd:0}) + '\n');
    return;
  }
  if (typeof value !== 'string' && !Buffer.isBuffer(value) && !(value instanceof URL)) return;
  const absolute = path.resolve(value instanceof URL ? require('node:url').fileURLToPath(value) : String(value));
  const role = Object.entries(watches).find(([,target])=>absolute===target||absolute.startsWith(target+path.sep))?.[0];
  if (role) append(process.env.PD060_ACCESS_LOG, JSON.stringify({method,role,path:absolute}) + '\n');
}
for (const method of ['readFileSync','writeFileSync','openSync','statSync','lstatSync','existsSync','accessSync','mkdirSync','mkdtempSync','readdirSync','rmdirSync','unlinkSync','rmSync','renameSync','realpathSync']) {
  const original = fs[method].bind(fs), native = fs[method].native?.bind(fs);
  const wrapped = function (...args) {
    record(method,args[0]);
    if(method==='renameSync')record(method+':destination',args[1]);
    return original(...args);
  };
  if(native)wrapped.native=function(...args){record(method+'.native',args[0]);return native(...args);};
  fs[method]=wrapped;
}
