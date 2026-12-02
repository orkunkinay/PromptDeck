/* Test-only isolated-world clipboard recorder and native-setter observer. No OS clipboard delegation. */
(()=>{
 const calls=[],setters=[];
 const publish=()=>document.documentElement.setAttribute('data-pd070-clipboard',JSON.stringify(calls));
 const permit=()=>{if(document.documentElement.getAttribute('data-pd070-allow-copy')!=='once')return false;document.documentElement.removeAttribute('data-pd070-allow-copy');return true;};
 const reject=kind=>{calls.push({api:kind,allowed:false});publish();throw new Error('Clipboard denied by owned single-line fixture');};
 Object.defineProperty(navigator,'clipboard',{configurable:true,value:{read:async()=>reject('read'),readText:async()=>reject('readText'),write:async items=>{if(!permit())return reject('write');const entry={api:'write',allowed:true,items:[]};calls.push(entry);for(const item of items){const payload={};for(const type of item.types)payload[type]=await(await item.getType(type)).text();entry.items.push(payload);}publish();},writeText:async text=>{if(!permit())return reject('writeText');calls.push({api:'writeText',allowed:true,text});publish();}}});
 const exec=document.execCommand?.bind(document);document.execCommand=(cmd,...args)=>{if(['copy','cut','paste'].includes(String(cmd).toLowerCase()))return reject(cmd);return exec?.(cmd,...args)??false;};
 for(const proto of [HTMLInputElement.prototype,HTMLTextAreaElement.prototype]){const d=Object.getOwnPropertyDescriptor(proto,'value');Object.defineProperty(proto,'value',{...d,set(value){const entry=this.id==='editor'?{type:this.type,tag:this.tagName,requested:String(value),before:d.get.call(this)}:null;try{d.set.call(this,value);if(entry)entry.after=d.get.call(this);}catch(error){if(entry)entry.error=String(error);throw error;}finally{if(entry){setters.push(entry);document.documentElement.setAttribute('data-pd070-setters',JSON.stringify(setters));}}}});}
 document.documentElement.setAttribute('data-pd070-guard','installed');
})();

/* Test-only transport observer: retain real PROMPTS_LIST replies until the owned page releases them. */
(()=>{
 const send=chrome.runtime.sendMessage.bind(chrome.runtime), replies=[];
 const trace=[];
 const publish=()=>document.documentElement.setAttribute('data-pd056-trace',JSON.stringify(trace));
 chrome.runtime.sendMessage=(message,callback)=>{
  trace.push({phase:'request',message});publish();
  return send(message,(response)=>{
   const error=chrome.runtime.lastError?.message;
   if(error){trace.push({phase:'transport-error',type:message.type,error});publish();callback(response);return;}
   const deliver=()=>{trace.push({phase:'reply',type:message.type,response});publish();callback(response);};
   if(message.type==='PROMPTS_LIST'&&!document.documentElement.hasAttribute('data-pd056-released')){
    replies.push(deliver);document.documentElement.setAttribute('data-pd056-held',String(replies.length));
   }else deliver();
  });
 };
 document.addEventListener('pd056-release',()=>{
  document.documentElement.setAttribute('data-pd056-released','true');
  replies.splice(0).forEach(deliver=>deliver());
  document.documentElement.setAttribute('data-pd056-held','0');
 });
})();
