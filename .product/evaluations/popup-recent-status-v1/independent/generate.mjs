import fs from 'node:fs/promises';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
const revision="33c430274490483c6f8aa8de1f9203795573bfdc", pins={".product/evaluations/popup-library-readiness-discovery-v1/run.mjs": "90e4fda4f9131e4eba1c6249646f2e3801917be12bc0d5be15567f0dc61da4c0", ".product/evaluations/popup-library-readiness-discovery-v1/native-observer.mjs": "1e8ca0ee853aa1253b75d5ff0514266c6a933028b083c44c30591b4150e351c6", ".product/evaluations/popup-library-readiness-discovery-v1/preflight.mjs": "7035c42e14296aee79c9c42048be400371e78e1bb739d6c3ecda26fa6ac90850", ".product/evaluations/popup-library-readiness-discovery-v1/launch-budget.mjs": "e86d7de1d54a331f518ed975369dbeb9770575b9471beddc708eb3768d05bc9a", ".product/evaluations/popup-library-readiness-discovery-v1/fixture-identity.mjs": "4e8ce4c82aa337924914086f340f382e13ffd1395e4ad4913910d6b8082a5ca3", ".product/evaluations/popup-library-readiness-discovery-v1/protocol.json": "9df2efe759f14834da88e6511b950dc13d809b112f68684ce6e5c103ddd601ed", ".product/evaluations/manager-fixture-preflight-v1/fixtures.mjs": "8a5dc54a23f9793e806068bbd4b08880005f95cae2058ae4fe488e4872aeb26c", ".product/evaluations/dirty-saved-new-discovery-v1/helpers.mjs": "a6d436afb6e86f0e3e92f499646679f393c964456bbffb0a89a48027b1c0174f", ".product/evaluations/popup-configured-trigger-v1/independent/run.mjs": "53ee85adaa9a9f1d6f2bb3692140ebc9767499595b93502ef84ce2a3b66b961e"};
const out=process.argv[2]; if(!out)throw Error('NEW_PRIVATE_DIRECTORY required; generation only');
const sha=b=>createHash('sha256').update(b).digest('hex');
const originals={}; for(const [name,hash] of Object.entries(pins)){ const b=execFileSync('git',['show',revision+':'+name]); assert.equal(sha(b),hash,name); originals[name]=b.toString(); }
const base='.product/evaluations/popup-library-readiness-discovery-v1/';
const files={}; for(const name of ['run.mjs','native-observer.mjs','preflight.mjs','launch-budget.mjs','fixture-identity.mjs'])files[name]=originals[base+name];
files['fixtures.mjs']=originals['.product/evaluations/manager-fixture-preflight-v1/fixtures.mjs'];
files['helpers.mjs']=originals['.product/evaluations/dirty-saved-new-discovery-v1/helpers.mjs'];
function replace(old,value){assert.equal(files['run.mjs'].split(old).length,2,old.slice(0,70));files['run.mjs']=files['run.mjs'].replace(old,value);}
for(const [old,next] of [['../manager-fixture-preflight-v1/fixtures.mjs','./fixtures.mjs'],['../dirty-saved-new-discovery-v1/helpers.mjs','./helpers.mjs']]){files['run.mjs']=files['run.mjs'].split(old).join(next);}
replace('    fixtures = navigationFixtures(protocol);',"    fixtures = navigationFixtures(protocol).map((p,i) => ({...p,updatedAt:new Date(Date.UTC(2026,0,1,0,i)).toISOString()}));");
const protocol=JSON.parse(originals[base+'protocol.json']);
protocol.kind='synthetic-independent-popup-recent-status-acceptance'; protocol.configuredTrigger='<>';
protocol.cases=['bounded-native-pending','settings-failed-list-success','settings-held-list-success'];
protocol.fixture=Object.fromEntries(Array.from({length:8},(_,i)=>['record'+i,{id:'o92-row-'+i,title:'O92 '+String.fromCharCode(72-i)+' distinct title',command:'/o92-'+i,aliases:['/alternate92-'+i],content:'EXACT O92 BODY '+i+'\nsecond line'}]));
protocol.limits.overallMs=90000;
protocol.independentScope='Eight complete records; native pending plus opposite settings failure and genuine settings hold; no browser launch until released';
files['protocol.json']=JSON.stringify(protocol,null,2)+'\n';
const prior=originals['.product/evaluations/popup-configured-trigger-v1/independent/run.mjs'];
const start=prior.indexOf('      const get = chrome.storage.local.get.bind');
const end=prior.indexOf('    }, { mode, key });',start);
assert(start>0&&end>start);
files['settings-observer.mjs']='export function installSettingsObserver({mode,key}) {\n'+prior.slice(start,end)+'\n}\n';
files['settings-observer.mjs']=files['settings-observer.mjs'].replace("if (selectedMode === 'fail') return Promise.reject(Error('Independent popup settings read failed'));","if (selectedMode === 'fail') { p.controlledFailure = {name:'Error',message:'Independent popup settings read failed',boundary:'popup-settings-transport'}; return Promise.reject(Error('Independent popup settings read failed')); }");
replace("import fs from 'node:fs/promises';", "import fs from 'node:fs/promises';\nimport {installSettingsObserver} from './settings-observer.mjs';\nimport {assess} from './gates.mjs';");
replace('            await popup.addInitScript(installPopupNativeObserver, { failureVersion });',`            await popup.addInitScript(installPopupNativeObserver, { failureVersion });
            await popup.addInitScript(installSettingsObserver, {mode:id === 'settings-failed-list-success' ? 'fail' : id === 'settings-held-list-success' ? 'hold' : null,key:'promptdeck.settings'});`);
replace('            native: structuredClone(window.popupNative),',`            guidance: document.querySelector('h1 + p')?.textContent,
            settingsProbe: window.popupReview ? {reads:popupReview.reads,writes:popupReview.writes,messages:popupReview.messages,forwarded:popupReview.forwarded,delivered:popupReview.delivered,ready:popupReview.ready,held:Boolean(popupReview.release),reply:popupReview.reply,mode:popupReview.mode,controlledFailure:popupReview.controlledFailure} : null,
            statusIdentity: (() => { const node=document.querySelector('[role="status"]'); if(!window.o92Status && node)window.o92Status=node; return {exists:Boolean(node),same:node === window.o92Status,text:node?.textContent,rect:node?rect(node):null}; })(),
            native: structuredClone(window.popupNative),`);
replace('            record.before = await nativeSnapshot(prep);',`            record.beforePreferences = await prep.evaluate(() => chrome.storage.local.get('promptdeck.settings'));
            record.before = await nativeSnapshot(prep);`);
replace(`            if (id === 'popup-only-native-version-error')
                await popup.waitForFunction`,`            if (id === 'settings-held-list-success') {
                await popup.waitForFunction(() => popupReview.ready && popupReview.release && popupNative.reads.some(r => r.store === 'prompts' && r.terminal && popupNative.transactions.find(t => t.id === r.transaction)?.complete));
                await popupSnapshot(popup,'settings-pending');
                await popup.evaluate(() => popupReview.release());
                await popup.waitForFunction(() => popupReview.delivered === 1);
            }
            if (id === 'popup-only-native-version-error')
                await popup.waitForFunction`);
replace(`            if (id === 'popup-only-native-version-error') {
                const next`,`            if (id === 'settings-failed-list-success') {
                await prep.close();
                const next`);
replace('            record.durableUnchanged = equal(record.before, record.after);',`            const readPage = id === 'settings-failed-list-success' ? context.pages().find(p => p.url().includes(release.optionsPage)) : prep;
            record.afterPreferences = await readPage.evaluate(() => chrome.storage.local.get('promptdeck.settings'));
            record.durableUnchanged = equal(record.before, record.after) && equal(record.beforePreferences,record.afterPreferences);`);
replace("    preflightHelperSha256: sha(await fs.readFile(new URL('./preflight.mjs', import.meta.url))),", "    preflightHelperSha256: sha(await fs.readFile(new URL('./preflight.mjs', import.meta.url))),\n    settingsObserverSha256: sha(await fs.readFile(new URL('./settings-observer.mjs', import.meta.url))),\n    gatesSha256: sha(await fs.readFile(new URL('./gates.mjs', import.meta.url))),");
replace('titlesAndCommands: fixtures.every(p => final.rows.some(r => r.title === p.title && r.command === p.command)),', `titlesAndCommands: equal(final.rows.map(({title,command}) => ({title,command})), [...fixtures].sort((a,b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0,6).map(({title,command}) => ({title,command}))),`);
replace('            record.fixtureGatesComplete = true;',`            record.fixtureGatesComplete = true;
            record.assessment = assess(record,fixtures,protocol);`);
files['gates.mjs']=await fs.readFile(new URL('./gates.mjs',import.meta.url),'utf8');
await fs.mkdir(out,{mode:0o700});
const generatedHashes={}; for(const [name,bytes]of Object.entries(files)){await fs.writeFile(path.join(out,name),bytes,{flag:'wx',mode:0o600});generatedHashes[name]=sha(bytes);}
const manifest={kind:'offline-O92-independent-generation',sourceRevision:revision,inputHashes:pins,generatedHashes,settingsFailureProvenance:'Exact O41 independently frozen popup chrome.storage.local.get one-shot Promise rejection: Independent popup settings read failed. Actual prompt repository untouched; no fake list result.',browserLaunches:0};
await fs.writeFile(path.join(out,'generation.json'),JSON.stringify(manifest,null,2)+'\n',{flag:'wx'});console.log(JSON.stringify(manifest));
