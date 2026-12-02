/* Test-only clipboard barrier in the content script isolated world, before production code. */
(()=>{
 const blocked=[];
 const deny=(kind)=>{blocked.push(kind);document.documentElement.setAttribute('data-readonly-clipboard',JSON.stringify(blocked));throw new Error('Clipboard blocked by readonly discovery observer');};
 Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async()=>deny('writeText'),readText:async()=>deny('readText'),write:async()=>deny('write'),read:async()=>deny('read')}});
 const exec=document.execCommand?.bind(document);
 document.execCommand=(command,...args)=>{if(['copy','cut','paste'].includes(String(command).toLowerCase()))return deny(command);return exec?.(command,...args)??false;};
 document.documentElement.setAttribute('data-readonly-clipboard-guard','installed');
})();
/* Test-only initial response control; forwards real background calls and records injected failure separately. */
(()=>{
 const send=chrome.runtime.sendMessage.bind(chrome.runtime),held={PROMPTS_LIST:[],SETTINGS_GET:[]},released=new Set(),trace=[];
 const publish=()=>document.documentElement.setAttribute('data-startup-trace',JSON.stringify(trace));
 chrome.runtime.sendMessage=(message,callback)=>{
  trace.push({phase:'request',message});publish();
  return send(message,response=>{
   const error=chrome.runtime.lastError?.message;
   if(error){trace.push({phase:'transport-error',error,type:message.type});publish();callback(response);return;}
   const deliver=()=>{let actual=response;if(message.type==='SETTINGS_GET'&&document.documentElement.hasAttribute('data-startup-fail-settings-once')){document.documentElement.removeAttribute('data-startup-fail-settings-once');actual={ok:false,error:'Controlled first settings failure'};trace.push({phase:'test-only-failure',type:message.type,realResponse:response});}trace.push({phase:'reply',type:message.type,response:actual});publish();callback(actual);};
   if(held[message.type]&&!released.has(message.type)){held[message.type].push(deliver);document.documentElement.setAttribute('data-held-'+message.type,String(held[message.type].length));}else deliver();
  });
 };
 for(const type of Object.keys(held))document.addEventListener('startup-release-'+type,()=>{released.add(type);held[type].splice(0).forEach(f=>f());document.documentElement.setAttribute('data-held-'+type,'0');});
})();
