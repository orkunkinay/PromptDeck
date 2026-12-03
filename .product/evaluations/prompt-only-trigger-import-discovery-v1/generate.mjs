import fs from 'node:fs/promises';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
const revision = 'f417927bca75c6a1d3fb1dc7e460fb170e9cb445';
const base = '.product/evaluations/settings-free-import-discovery-v1/';
const pins = {"run.mjs": "25bf86ed8f3ef72e72703e7ea2bd5aac1dff2f00b5a952f683fb000f357158b0", "gates.mjs": "aa78b350d4a43522f2f10b4824dd2a066716ec55743703a9bd6d63ed322e772a", "check-gates.mjs": "ddf34b3e581546cc514bd536e566be719279e5468a4831bd9f62b4928b512169", "fixture.json": "6e2d08a3e29cf9d8de02e124fc1ac2c02442beb1ef9ba0bffc028342fe736f5e", "preflight.mjs": "96c1880afee992fb57493569d0c02055ab96fdac6f06b0b49591c04723fb8795"};
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const output = process.argv[2];
if (!output) throw new Error('NEW_OUTPUT_DIRECTORY required; generation only, no runtime');
await fs.mkdir(output, {recursive:false,mode:0o700});
const files = {};
for (const [name, hash] of Object.entries(pins)) {
  const bytes = execFileSync('git',['show',`${revision}:${base}${name}`]);
  assert.equal(sha(bytes),hash,name);
  files[name] = bytes.toString();
}
function replace(name, old, replacement) {
  assert.equal(files[name].split(old).length,2,`Exactly one transformation: ${name} ${old.slice(0,50)}`);
  files[name] = files[name].replace(old,replacement);
}
const fixture = JSON.parse(files['fixture.json']);
assert.deepEqual(fixture.externalChanges,{trigger:'!?',theme:'dark'});
fixture.externalChanges = {trigger:'!?'};
files['fixture.json'] = JSON.stringify(fixture,null,2)+'\n';
replace('run.mjs', "from '../dirty-saved-new-discovery-v1/helpers.mjs'", "from './helpers.mjs'");
replace('run.mjs', "new URL('../dirty-saved-new-discovery-v1/helpers.mjs', import.meta.url)", "new URL('./helpers.mjs', import.meta.url)");
const themeStart = files['run.mjs'].indexOf('      const count = await external.evaluate');
const themeEnd = files['run.mjs'].indexOf('\n    }\n    const beforeApply',themeStart);
assert(themeStart > 0 && themeEnd > themeStart);
const removedTheme = files['run.mjs'].slice(themeStart,themeEnd);
assert(removedTheme.includes("await theme.press('ArrowDown')") && removedTheme.endsWith('count);'));
replace('run.mjs',removedTheme,'');
replace('run.mjs', "    current.phase = 'apply';", `    const peerWrites = beforeApply.peer.receipts.filter(r => r.message.type === 'SETTINGS_SAVE');
    const triggerInputs = beforeApply.peer.specific.filter(e => e.control === 'trigger' && e.type === 'input');
    const peerReady = arm.externalEdit ? peerWrites.length === 1 && peerWrites[0].reply?.ok === true && equal(peerWrites[0].message.settings, expectedPreferences) && equal(peerWrites[0].reply.data, expectedPreferences) && triggerInputs.length === 1 && triggerInputs[0].trusted && triggerInputs[0].value === fixture.externalChanges.trigger : peerWrites.length === 0 && triggerInputs.length === 0;
    if (!peerReady || beforeApply.peer.specific.some(e => e.control === 'theme')) throw new Error('Trigger-only peer setup unverified; no Apply');
    current.phase = 'apply';`);
replace('run.mjs', 'synthetic-actual-mv3-settings-free-import-discovery', 'synthetic-actual-mv3-trigger-only-prompt-import-discovery');
const themeGate = files['gates.mjs'].slice(files['gates.mjs'].indexOf('  const peerTheme ='),files['gates.mjs'].indexOf('  const validity ='));
replace('gates.mjs',themeGate,`  const peerWrites = preApply.peer.receipts.filter(r => r.message.type === 'SETTINGS_SAVE');
  const triggerInputs = after.peer.specific.filter(e => e.control === 'trigger' && e.type === 'input');
  const noThemeAction = after.peer.specific.every(e => e.control !== 'theme');
`);
replace('gates.mjs','(peerTrigger && peerTheme)','peerTrigger');
replace('gates.mjs','    exactPeerPreferencesBeforeApply:',`    singleAcknowledgedPeerTriggerWrite: arm.externalEdit ? peerWrites.length === 1 && peerWrites[0].reply?.ok === true && equal(peerWrites[0].message.settings, expectedPeer) && equal(peerWrites[0].reply.data, expectedPeer) && triggerInputs.length === 1 : peerWrites.length === 0 && triggerInputs.length === 0,
    noThemeAction,
    exactModeAndApplyCounts: after.ui.specific.filter(e => e.control === 'mode').length === 1 && after.ui.specific.filter(e => e.control === 'apply').length === 1,
    noLatePeerWrite: equal(after.peer.receipts.filter(r => r.message.type === 'SETTINGS_SAVE'), peerWrites),
    exactPeerPreferencesBeforeApply:`);
replace('check-gates.mjs',"peer: { specific: [], guard:","peer: { receipts: [], specific: [], guard:");
const oldEvents = files['check-gates.mjs'].slice(files['check-gates.mjs'].indexOf('  after.peer.specific = ['),files['check-gates.mjs'].indexOf('  if (rawMismatch)'));
replace('check-gates.mjs',oldEvents,`  after.peer.specific = [{control:'trigger',type:'input',value:fixture.externalChanges.trigger,trusted:true}];
  preApply.peer.receipts = [{message:{type:'SETTINGS_SAVE',settings:structuredClone(newer)},reply:{ok:true,data:structuredClone(newer)}}];
  after.peer.receipts = structuredClone(preApply.peer.receipts);
`);
replace('check-gates.mjs','badTrust.states[3].peer.specific[1].trusted','badTrust.states[3].peer.specific[0].trusted');
replace('check-gates.mjs','specific-untrusted-theme-invalid','specific-untrusted-trigger-invalid');
replace('check-gates.mjs','  noEdit.externalEdit = false;',`  noEdit.externalEdit = false;
  noEdit.states[2].peer.receipts = [];
  noEdit.states[3].peer.specific = [];
  noEdit.states[3].peer.receipts = [];`);
const extra = `
const duplicate = sample(); duplicate.states[2].peer.receipts.push(structuredClone(duplicate.states[2].peer.receipts[0])); assert(!assessArm(duplicate,fixture).valid);
const rejected = sample(); rejected.states[2].peer.receipts[0].reply.ok=false; assert(!assessArm(rejected,fixture).valid);
const wrongReply = sample(); wrongReply.states[2].peer.receipts[0].reply.data=old; assert(!assessArm(wrongReply,fixture).valid);
const duplicateInput = sample(); duplicateInput.states[3].peer.specific.push(structuredClone(duplicateInput.states[3].peer.specific[0])); assert(!assessArm(duplicateInput,fixture).valid);
const themeAction = sample(); themeAction.states[3].peer.specific.push({control:'theme',type:'keydown',trusted:true,key:'ArrowDown'}); assert(!assessArm(themeAction,fixture).valid);
const wrongPayload = sample(); wrongPayload.states[2].peer.receipts[0].message.settings={...newer,theme:'dark'}; assert(!assessArm(wrongPayload,fixture).valid);
const noEditWrite = threeArms(); noEditWrite[1].states[2].peer.receipts=structuredClone(sample().states[2].peer.receipts); assert(!assessArm(noEditWrite[1],fixture).valid);
const doubleApply = sample(); doubleApply.states[3].ui.specific.push({control:'apply',trusted:true}); assert(!assessArm(doubleApply,fixture).valid);
const doubleMode = sample(); doubleMode.states[3].ui.specific.push(structuredClone(doubleMode.states[3].ui.specific[0])); assert(!assessArm(doubleMode,fixture).valid);
const latePeer = sample(); latePeer.states[3].peer.receipts.push(structuredClone(latePeer.states[3].peer.receipts[0])); assert(!assessArm(latePeer,fixture).valid);
console.log(JSON.stringify({kind:'offline-trigger-only-additional-controls',passed:10,total:10,browserLaunches:0}));
`;
files['check-gates.mjs'] += extra;
const helper = execFileSync('git',['show',`${revision}:.product/evaluations/dirty-saved-new-discovery-v1/helpers.mjs`]);
assert.equal(sha(helper),'a6d436afb6e86f0e3e92f499646679f393c964456bbffb0a89a48027b1c0174f');
files['helpers.mjs'] = helper.toString();
const generated = {};
for (const [name,bytes] of Object.entries(files)) { await fs.writeFile(path.join(output,name),bytes,{flag:'wx',mode:0o600}); generated[name]=sha(bytes); }
const manifest={kind:'offline-hash-pinned-O89-generation',preregistration:'1214288',baseRevision:revision,baseHashes:pins,generatedHashes:generated,browserLaunches:0,transformations:['trigger-only fixture externalChanges','remove Theme interaction block','retain generic Theme event capture and reject Theme action','single acknowledged exact peer write plus one trusted trigger input','relocate exact helper for portable generation','retain thirteen historical outcome controls and add ten scope/count controls']};
await fs.writeFile(path.join(output,'generation.json'),JSON.stringify(manifest,null,2)+'\n',{flag:'wx'});
console.log(JSON.stringify(manifest));
