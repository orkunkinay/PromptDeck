import fs from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
const base='.product/evaluations/settings-only-backup-restore-v1/';
const revision='5287e73ef22bda1ae7b5128861cb4a08930fe86d';
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
let run=execFileSync('git',['show',revision+':'+base+'run.mjs']).toString();
assert.equal(sha(run),'4dfbc8e5b60dedd73527fc4af35029591aa46720fcef2bd6102dcc5ef29d9606');
function replace(old,value){assert.equal(run.split(old).length,2,old.slice(0,80));run=run.replace(old,value);}
replace('import path from "node:path";','import path from "node:path";\nimport {sampleNotice} from "../settings-only-backup-restore-v1/transport/visibility.mjs";');
replace('    viewport: protocol.viewport,','    viewport: protocol.viewports[id],');
replace('async function ready() {',`async function ready() {
  if (idForViewport === 'narrow') {
    const disclosure=manager.getByRole('button',{name:'Workspace & backups',exact:true});
    if (await disclosure.getAttribute('aria-expanded') !== 'true') await disclosure.click();
  }`);
replace('let context, manager, peer, record, phase = "setup";','let context, manager, peer, record, idForViewport, phase = "setup";');
replace('  for (const id of protocol.cases) {','  for (const id of protocol.cases) {\n    idForViewport=id;');
replace('"o106-" + id','"o107-" + id');
replace('if (id === "empty" &&\n               name === "manager"', 'if (phase === "delete" &&\n               name === "manager"');
// Chooser remains actual and ownership-checked, but refusal is a terminal outcome too.
replace('  await chooser.setFiles(file.path);', `  choice.chooserObservedAt=Date.now();
  const success=manager.locator('p').filter({hasText:/^Backup exported$/});
  if(await success.count()===1) choice.successBeforeSetFiles=await success.evaluate(sampleNotice);
  choice.beforeSetFilesAt=Date.now();
  await chooser.setFiles(file.path);`);
replace('  await manager.locator("dialog[open]").waitFor();',`  await manager.waitForFunction(expected =>
    Boolean(document.querySelector('dialog[open]')) ||
    [...document.querySelectorAll('p')].some(element=>element.textContent.trim()===expected), record.expectedNotice);
`);
// Native snapshots precede presentation capture without scrolling the manager.
replace('  const state = { label, prompts, settings, raw, storage, peerGuard, ui };',`  const session=await manager.context().newCDPSession(manager);
  try {
    const {root}=await session.send('DOM.getDocument');
    const {nodeIds}=await session.send('DOM.querySelectorAll',{nodeId:root.nodeId,selector:'p'});
    const elements=await manager.locator('p').elementHandles();
    ui.notices=[];
    for(let index=0;index<elements.length;index++){
      const text=(await elements[index].textContent())?.trim();
      if(text!==record.expectedNotice && text!=='Backup exported') continue;
      const notice=await elements[index].evaluate(sampleNotice);
      const {node}=await session.send('DOM.describeNode',{nodeId:nodeIds[index]});
      const {nodes}=await session.send('Accessibility.getPartialAXTree',{backendNodeId:node.backendNodeId,fetchRelatives:false});
      notice.backendDOMNodeId=node.backendNodeId;
      notice.ax=nodes.filter(item=>item.backendDOMNodeId===node.backendNodeId).map(item=>({ignored:item.ignored,role:item.role?.value,name:item.name?.value}));
      ui.notices.push(notice);
    }
  } finally { await session.detach(); }
  const state = { label, prompts, settings, raw, storage, peerGuard, ui };`);
const a=run.indexOf('      phase = "setup";\n      const start =');
const b=run.indexOf('      record.assessment = assess(',a);
assert(a>0&&b>a);
const end=run.indexOf('\n    } catch (error)',b);
run=run.slice(0,a)+`      phase='setup';
      record.expectedNotice=protocol.expectedNotices[id];
      record.earlierRecoveryText=earlier;
      await peer.evaluate(({key,text})=>chrome.storage.local.set({[key]:text}),{key:safetyKey,text:earlier});
      record.preDelete=await snapshot('preDelete');
      await clear();
      phase='delete';
      await manager.getByRole('button',{name:'Delete all library prompts',exact:true}).click();
      await bounded(Promise.all(dialogs));
      await manager.waitForFunction(()=>observerReceipts.some(receipt=>receipt.message.type==='PROMPTS_REPLACE_ALL'&&receipt.reply?.ok));
      record.deleteWrites=await manager.evaluate(()=>observerReceipts.filter(receipt=>!['PROMPTS_LIST','SETTINGS_GET'].includes(receipt.message.type)));
      phase='observe';
      await manager.reload();
      await ready();
      await guardPreflight(manager);
      await clear();
      record.before=await snapshot('before');
      if(record.before.prompts.length) throw Error('Empty setup did not persist');
      if(id==='desktop'){
        const pending=manager.waitForEvent('download');
        await manager.getByRole('button',{name:'Export backup',exact:true}).click();
        const download=await pending;
        const file=path.join(path.dirname(output),'desktop-export.json');
        await download.saveAs(file);
        const bytes=await fs.readFile(file);
        record.export={suggestedFilename:download.suggestedFilename(),text:bytes.toString(),sha256:sha(bytes),failure:await download.failure()};
        await manager.getByRole('status').filter({hasText:'Backup exported'}).waitFor();
        record.priorSuccess=await snapshot('priorSuccess');
      }
      await clear();
      record.beforeChoice=await snapshot('beforeChoice');
      const target=path.join(path.dirname(output),id+'.json');
      const targetText=await fs.readFile(new URL('./'+id+'.json',import.meta.url),'utf8');
      await fs.writeFile(target,targetText,{flag:'wx',mode:0o600});
      record.selectedText=targetText;
      await choose({path:target,sha256:sha(targetText)});
      record.afterChoice=await snapshot('afterChoice');
      record.afterChoiceCapturedAt=Date.now();
      const screenshot=path.join(path.dirname(output),id+'-refusal.png');
      const bytes=await manager.screenshot({path:screenshot,timeout:protocol.limits.operationMs});
      record.screenshot={file:screenshot,sha256:sha(bytes),width:bytes.readUInt32BE(16),height:bytes.readUInt32BE(20)};
      await save();
      // A contrary real preview is retained and deliberately cancelled, never applied.
      if(record.afterChoice.ui.dialog){
        const cancels=manager.locator('dialog[open]').getByRole('button',{name:'Cancel',exact:true});
        if(await cancels.count()!==2) throw Error('Expected actual Cancel pair');
        await cancels.first().click();
        await manager.locator('dialog[open]').waitFor({state:'detached'});
      }
      record.after=await snapshot('after');
      record.assessment=assess(record,protocol);
`+run.slice(end);
// Fixture setup remains hash-pinned to the already reviewed immutable files.
replace('new URL("./" + protocol.fixture','new URL("../settings-only-backup-restore-v1/" + protocol.fixture');
replace('new URL("./" + protocol.recovery','new URL("../settings-only-backup-restore-v1/" + protocol.recovery');
await fs.writeFile(new URL('./run.mjs',import.meta.url),run);
const preflight=execFileSync('git',['show',revision+':'+base+'preflight.mjs']).toString();
assert.equal(sha(preflight),'812b89e87f8456cc5dea503725ca6b698c9fcfa64b7e7127c52ee817f3dafbdb');
let prepared=preflight.replace(base+'run.mjs','.product/evaluations/pre-preview-backup-feedback-v1/run.mjs');
prepared=prepared.replace('const supplied = JSON.parse(await fs.readFile(file));', 'const supplied = JSON.parse(await fs.readFile(file));\n  if (supplied.kind !== "One O107 pre-preview backup feedback discovery") throw Error("Exact O107 discovery release kind required");');
prepared=prepared.replace('const proofBytes = await fs.readFile(supplied.candidateVerificationPath);', 'if (supplied.candidateVerificationPath !== protocol.acceptedPackage || supplied.revision !== protocol.acceptedRevision) throw Error("Exact accepted O107 baseline required");\n  const proofBytes = await fs.readFile(supplied.candidateVerificationPath);');
prepared=prepared.replace('sha(proofBytes) !== supplied.candidateVerificationSha256','sha(proofBytes) !== supplied.candidateVerificationSha256 || freeze.fileHashes[supplied.candidateVerificationPath] !== supplied.candidateVerificationSha256');
prepared=prepared.replace('"src/background/index.ts"','"src/background/index.ts", "src/options/Sidebar.tsx", "src/shared/backup/parseBackup.ts", "src/shared/backup/migrateBackup.ts"');
await fs.writeFile(new URL('./preflight.mjs',import.meta.url),prepared);
console.log(JSON.stringify({kind:'offline-O107-generation',runSha256:sha(run),browserLaunches:0}));
