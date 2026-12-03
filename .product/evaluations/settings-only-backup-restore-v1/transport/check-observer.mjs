import vm from 'node:vm';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {installLostAckObserver} from './loss-observer.mjs';
import {simulationProven} from './gates.mjs';
const backup=JSON.parse(await fs.readFile(new URL('../promptdeck-backup-2026-12-03.json',import.meta.url)));
const settings=backup.data.settings,message='The message port closed before a response was received.';
const pause=()=>new Promise(resolve=>setTimeout(resolve,0));
function environment({descriptor='own',mismatch=false,nativeFailure=false}={}){
 const forwards=[],received=[],stored={'promptdeck.settings':{...settings,trigger:'!?'}};
 const runtime={sendMessage(request,callback){forwards.push(structuredClone(request));if(request.type==='SETTINGS_SAVE'&&!mismatch&&!nativeFailure)stored['promptdeck.settings']=structuredClone(request.settings);callback(nativeFailure?{ok:false,error:'Actual native failure'}:{ok:true,data:request.type==='SETTINGS_SAVE'?settings:stored['promptdeck.settings']});}};
 if(descriptor==='own')Object.defineProperty(runtime,'lastError',{value:undefined,writable:true,configurable:true,enumerable:true});
 if(descriptor==='locked')Object.defineProperty(runtime,'lastError',{value:undefined,configurable:false});
 const chrome={runtime,storage:{local:{get:async()=>structuredClone(stored)}}};
 const context={window:{},chrome,structuredClone,Date,JSON,Object,Array,Error};
 const invoke=()=>vm.runInNewContext('('+installLostAckObserver.toString()+')(options)',{...context,options:{settings,transientMessage:message}});
 const callback=response=>received.push({response:structuredClone(response),lastError:runtime.lastError?.message});
 return {runtime,context,forwards,received,stored,invoke,callback};
}
let n=0;
for(const descriptor of ['own','absent']){
 const env=environment({descriptor});const initial=Object.getOwnPropertyDescriptor(env.runtime,'lastError');
 const calibration=env.invoke();assert.equal(calibration.getterReads,1);assert(calibration.descriptorRestored);assert.equal(env.forwards.length,0);
 env.context.window.restoreTransport.armed=true;
 env.runtime.sendMessage({type:'SETTINGS_SAVE',settings},env.callback);await pause();
 const trace=env.context.window.restoreTransport.snapshot();
 assert(simulationProven(trace,settings));assert.equal(env.forwards.length,1);assert.equal(env.received[0].response,undefined);assert.equal(env.received[0].lastError,message);assert.deepEqual(Object.getOwnPropertyDescriptor(env.runtime,'lastError'),initial);n++;
 env.runtime.sendMessage({type:'SETTINGS_SAVE',settings},env.callback);await pause();
 const repeated=env.context.window.restoreTransport.snapshot();assert.equal(repeated.attempts.length,2);assert.equal(repeated.nativeForwards,1);assert.equal(repeated.blockedRepeats.length,1);assert.equal(env.forwards.length,1);assert.match(env.received[1].response.error,/Observer blocked/);n++;
}
const locked=environment({descriptor:'locked'});assert.throws(locked.invoke,/not configurable/);assert.equal(locked.forwards.length,0);n++;
const mismatch=environment({mismatch:true});mismatch.invoke();mismatch.context.window.restoreTransport.armed=true;mismatch.runtime.sendMessage({type:'SETTINGS_SAVE',settings},mismatch.callback);await pause();assert.equal(mismatch.context.window.restoreTransport.injections.length,0);assert.match(mismatch.context.window.restoreTransport.fault,/durable/);assert(!simulationProven(mismatch.context.window.restoreTransport.snapshot(),settings));n++;
const nativeFailure=environment({nativeFailure:true});nativeFailure.invoke();nativeFailure.context.window.restoreTransport.armed=true;nativeFailure.runtime.sendMessage({type:'SETTINGS_SAVE',settings},nativeFailure.callback);await pause();assert.equal(nativeFailure.context.window.restoreTransport.injections.length,0);assert(!simulationProven(nativeFailure.context.window.restoreTransport.snapshot(),settings));n++;
const unread=environment();unread.invoke();unread.context.window.restoreTransport.armed=true;unread.runtime.sendMessage({type:'SETTINGS_SAVE',settings},()=>{});await pause();assert.equal(unread.context.window.restoreTransport.injections[0].getterReads,0);assert.match(unread.context.window.restoreTransport.fault,/exactly one/);assert(!simulationProven(unread.context.window.restoreTransport.snapshot(),settings));n++;
const doubleRead=environment();doubleRead.invoke();doubleRead.context.window.restoreTransport.armed=true;doubleRead.runtime.sendMessage({type:'SETTINGS_SAVE',settings},()=>{void doubleRead.runtime.lastError;void doubleRead.runtime.lastError;});await pause();assert.equal(doubleRead.context.window.restoreTransport.injections[0].getterReads,2);assert(!simulationProven(doubleRead.context.window.restoreTransport.snapshot(),settings));n++;
const ordinary=environment();ordinary.invoke();ordinary.context.window.restoreTransport.armed=true;ordinary.runtime.sendMessage({type:'SETTINGS_GET',optional:undefined},ordinary.callback);await pause();assert.equal(ordinary.forwards.length,1);assert.equal(ordinary.context.window.restoreTransport.attempts.length,0);n++;
const unarmed=environment();unarmed.invoke();unarmed.runtime.sendMessage({type:'SETTINGS_SAVE',settings},unarmed.callback);await pause();assert.equal(unarmed.forwards.length,1);assert.equal(unarmed.context.window.restoreTransport.attempts.length,0);n++;
console.log(JSON.stringify({kind:'pure-owned-callback-loss-observer-calibration',passed:n,total:n,browserLaunches:0,productExecutions:0,nativeCallsAreMocks:true}));
