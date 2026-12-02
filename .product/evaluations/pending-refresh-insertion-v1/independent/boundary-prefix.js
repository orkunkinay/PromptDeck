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
