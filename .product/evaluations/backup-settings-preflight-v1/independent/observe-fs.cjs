const fs=require('node:fs');
const path=require('node:path');
const append=fs.appendFileSync.bind(fs);
const realpath=fs.realpathSync.bind(fs);
const root=path.resolve(process.env.PD064_STORAGE);
const physical=realpath(root);
function record(method,value){
 if(value===0){append(process.env.PD064_ACCESS,JSON.stringify({method,role:'stdin',fd:0})+'\n');return;}
 if(typeof value!=='string'&&!Buffer.isBuffer(value)&&!(value instanceof URL))return;
 const absolute=path.resolve(value instanceof URL?require('node:url').fileURLToPath(value):String(value));
 if(absolute===root||absolute.startsWith(root+path.sep)||absolute===physical||absolute.startsWith(physical+path.sep)){
  append(process.env.PD064_ACCESS,JSON.stringify({method,role:'storage',path:absolute})+'\n');
 }
}
for(const method of ['readFileSync','writeFileSync','appendFileSync','openSync','existsSync','statSync','lstatSync','accessSync','mkdirSync','mkdtempSync','readdirSync','rmdirSync','unlinkSync','rmSync','renameSync','realpathSync']){
 const original=fs[method].bind(fs),native=fs[method].native?.bind(fs);
 const wrapped=function(...args){record(method,args[0]);if(method==='renameSync')record(method+':destination',args[1]);return original(...args);};
 if(native)wrapped.native=function(...args){record(method+'.native',args[0]);return native(...args);};
 fs[method]=wrapped;
}
