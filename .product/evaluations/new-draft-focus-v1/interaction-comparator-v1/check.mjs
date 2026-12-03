import assert from 'node:assert/strict';
import { createDialogController } from './dialog-controller.mjs';
function fakePage() { const listeners=[];return {on(type,fn){assert.equal(type,'dialog');listeners.push(fn)},async emit(dialog){for(const fn of listeners)await fn(dialog)}}; }
const question='Discard unsaved changes and create a new prompt?';
async function trial(expected,messages){let accepts=0,latest;const page=fakePage(),controller=createDialogController(page,expected,async report=>{latest=report});await controller.begin('held-old-editor-input',1280);await controller.expect('owned retry',async()=>{for(const message of messages)await page.emit({type:()=> 'confirm',message:()=>message,accept:async()=>accepts++})});return{summary:await controller.finishObservation(),accepts,latest}}
const old=await trial(0,[]);assert.equal(old.summary.passed,true);assert.equal(old.accepts,0);
const candidate=await trial(1,[question]);assert.equal(candidate.summary.passed,true);assert.equal(candidate.accepts,1);
const duplicate=await trial(1,[question,question]);assert.equal(duplicate.summary.passed,false);assert.equal(duplicate.accepts,1);assert.equal(duplicate.summary.comparisons[0].actualCount,2);
const wrong=await trial(1,['Unrelated confirmation']);assert.equal(wrong.summary.passed,false);assert.equal(wrong.accepts,0);
console.log('Offline fake-dialog controls pass; no browser/product runtime launched.');
