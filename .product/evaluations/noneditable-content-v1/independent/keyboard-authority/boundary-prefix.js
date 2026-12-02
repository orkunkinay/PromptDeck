/* Test-only clipboard barrier in the content script isolated world, before production code. */
(()=>{
 const blocked=[];
 const deny=(kind)=>{blocked.push(kind);document.documentElement.setAttribute('data-readonly-clipboard',JSON.stringify(blocked));throw new Error('Clipboard blocked by readonly discovery observer');};
 Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async()=>deny('writeText'),readText:async()=>deny('readText'),write:async()=>deny('write'),read:async()=>deny('read')}});
 const exec=document.execCommand?.bind(document);
 document.execCommand=(command,...args)=>{if(['copy','cut','paste'].includes(String(command).toLowerCase()))return deny(command);return exec?.(command,...args)??false;};
 document.documentElement.setAttribute('data-readonly-clipboard-guard','installed');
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
