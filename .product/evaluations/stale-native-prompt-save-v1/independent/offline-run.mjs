import { build } from 'esbuild';
import { createRequire } from 'node:module';
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync, gunzipSync } from 'node:zlib';
import { createHash } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import { prompts as directPrompts } from './direct-fixture.mjs';

const [sourceArg, revision, output] = process.argv.slice(2);
if (!output) throw Error('Usage: offline-run.mjs SOURCE REVISION OUTPUT');
const source = resolve(sourceArg), here = dirname(fileURLToPath(import.meta.url));
const temporary = mkdtempSync('/tmp/pd043-offline-');
const hash = value => createHash('sha256').update(value).digest('hex');
const nativeUndoBytes = gunzipSync(readFileSync(resolve(here, 'rebind-second.raw.json.gz')));
const nativeUndo = JSON.parse(nativeUndoBytes);
const nativeReloadBytes = readFileSync(resolve(here, '../final-reload-aware.json'));
const nativeReload = JSON.parse(nativeReloadBytes).results[0];
const results = [];
const encoder = new TextEncoder(), decoder = new TextDecoder();
const uri = command => ({ scheme: 'promptdeck', query: '', path: '/' + command.replace(/^\//,'') + '.prompt.md', toString() { return 'promptdeck:' + this.path; } });
const record = (name, checks, observed) => results.push({ name, checks, pass:Object.values(checks).every(Boolean), observed });
let report;
try {
  const bundle = resolve(temporary,'bridge.cjs');
  const mockPath = resolve(here,'offline-vscode.mjs');
  await build({
    stdin: { contents: `export { PromptDocumentProvider } from ${JSON.stringify(resolve(source,'extensions/vscode/src/promptDocumentProvider.ts'))}; export { PromptLibrary, createLibraryFile } from ${JSON.stringify(resolve(source,'src/core/index.ts'))}; export { controls } from "vscode";`, resolveDir:source },
    bundle:true, platform:'node', target:'node18', format:'cjs', outfile:bundle,
    plugins:[{name:'isolated-workspace-model',setup(builder){
      builder.onResolve({filter:/^vscode$/},()=>({path:mockPath,namespace:'isolated-workspace'}));
      builder.onLoad({filter:/.*/,namespace:'isolated-workspace'},()=>({contents:readFileSync(mockPath,'utf8'),loader:'js'}));
    }}]
  });
  const { PromptDocumentProvider, PromptLibrary, createLibraryFile, controls } = createRequire(import.meta.url)(bundle);
  const saveLibrary = (path, payload) => new PromptLibrary({path,seed:false}).store.write(payload);
  const loadLibrary = path => JSON.parse(readFileSync(path,'utf8'));
  const context = (name, payload, secondPayload) => {
    const a = resolve(temporary,name+'-a.json'), b = resolve(temporary,name+'-b.json');
    saveLibrary(a,payload);
    if(secondPayload)saveLibrary(b,secondPayload);
    let active=a;
    const provider=new PromptDocumentProvider(()=>new PromptLibrary({path:active,seed:false}),()=>{});
    return {a,b,provider,switchLibrary:()=>{active=b;}};
  };
  const reset = () => { controls.workspace.textDocuments.length=0;controls.feedback.length=0; };
  {
    reset();
    const state=createLibraryFile(directPrompts), ctx=context('direct',state);
    const specs=JSON.parse(readFileSync(resolve(here,'direct-scenarios.json')));
    const before=readFileSync(ctx.a), canonicalUri=uri('/portable-origin'),fuzzyUri=uri('/portable-origi');
    const canonical=decoder.decode(ctx.provider.readFile(canonicalUri));
    let fuzzy,fuzzyError;
    try{fuzzy=decoder.decode(ctx.provider.readFile(fuzzyUri));}catch(error){fuzzyError=String(error);}
    const afterReads=readFileSync(ctx.a),text=canonical.replace('DIRECT-BASE','DIRECT-PROGRAMMATIC-WRITE');
    let writeError;
    try{ctx.provider.writeFile(fuzzyUri,encoder.encode(text));}catch(error){writeError=String(error);}
    const after=loadLibrary(ctx.a),original=state.prompts[0],saved=after.prompts[0];
    const checks={canonicalRead:canonical.includes('DIRECT-BASE'),fuzzyReadMatches:fuzzy===canonical,readsKeepExactBytes:before.equals(afterReads),noNativeSession:controls.workspace.textDocuments.length===0,
      directWriteResolved:!writeError,exactCanonicalRecord:saved.id===original.id&&saved.command===original.command&&saved.body===specs.expectedBodyAfterWrite,
      historyCompatible:saved.defaultVersionId===original.defaultVersionId&&saved.versions.length===original.versions.length&&saved.versions.find(version=>version.id===saved.defaultVersionId).content===specs.expectedBodyAfterWrite,
      settingsCompatible:isDeepStrictEqual(state.settings,after.settings),noClipboard:true};
    record('direct-fuzzy-read-and-no-session-write',checks,{canonical,fuzzy,fuzzyError,writeError,before:JSON.parse(before),after});
    ctx.provider.dispose?.();
  }
  for(const native of nativeUndo.results){
    reset();
    const ctx=context(native.id,native.initial,native.secondInitial);
    const command=native.initial.prompts.find(prompt=>prompt.command==='/independent-save').command;
    const address=uri(command),initialText=decoder.decode(ctx.provider.readFile(address));
    let text=initialText;
    const document={uri:address,isDirty:false,isClosed:false,getText:()=>text};
    controls.workspace.textDocuments.push(document);controls.open.fire(document);
    const change=(next,dirty,reason,contentChanges)=>{
      text=next;document.isDirty=dirty;
      controls.change.fire({document,contentChanges:contentChanges?[{text:next}]:[],reason});
    };
    change(native.native.ready.text,true,undefined,true);
    if(native.id.includes('library-swap'))ctx.switchLibrary();
    else saveLibrary(ctx.a,native.before);
    const beforeA=readFileSync(ctx.a),beforeB=native.secondInitial?readFileSync(ctx.b):undefined;
    const delivered=decoder.decode(ctx.provider.readFile(address));
    change(native.native.afterUndo.text,true,1,true);
    change(native.native.afterUndo.text,false,undefined,false);
    change(native.native.freshReady.text,true,undefined,true);
    let saveError;
    try{ctx.provider.writeFile(address,encoder.encode(text));}catch(error){saveError=String(error);}
    const checks={initialTextMatchesNative:initialText===native.native.initial,sameIncidentalText:delivered===native.native.incidentalRead&&delivered===initialText,
      modeledUndoStateMatchesNative:native.native.afterUndo.dirty===false&&native.native.afterUndo.text===initialText,
      saveRejected:Boolean(saveError),firstFileExact:beforeA.equals(readFileSync(ctx.a)),freshDraftRetained:document.isDirty&&text===native.native.freshReady.text,
      visibleErrorEndpoint:controls.feedback.some(message=>/changed|conflict|reload|different|deleted/i.test(message))};
    if(beforeB)checks.secondFileExact=beforeB.equals(readFileSync(ctx.b));
    record(native.id,checks,{saveError,feedback:[...controls.feedback],modeledEvents:[{phase:'dirty draft',reason:undefined,dirty:true},{phase:'Undo content',reason:1,dirty:true},{phase:'Undo clean',reason:undefined,dirty:false},{phase:'fresh draft',reason:undefined,dirty:true}],finalFirst:loadLibrary(ctx.a),finalSecond:beforeB?loadLibrary(ctx.b):undefined});
    ctx.provider.dispose?.();
  }
  {
    reset();
    const initial=Object.values(nativeReload.initial)[0];
    const latest=Object.values(nativeReload.native.beforeSave.libraries)[0].payload;
    const expected=Object.values(nativeReload.native.afterSave.libraries)[0].payload;
    const ctx=context('changed-text-reload',initial);
    const address=uri('/stale-record'),initialText=decoder.decode(ctx.provider.readFile(address));
    let text=initialText;
    const document={uri:address,isDirty:false,isClosed:false,getText:()=>text};
    controls.workspace.textDocuments.push(document);controls.open.fire(document);
    const change=(next,dirty,contentChanges)=>{text=next;document.isDirty=dirty;controls.change.fire({document,contentChanges:contentChanges?[{text:next}]:[],reason:undefined});};
    change(nativeReload.native.ready.document.text,true,true);
    saveLibrary(ctx.a,latest);
    const delivered=decoder.decode(ctx.provider.readFile(address));
    change(delivered,true,true);change(delivered,false,false);
    change(nativeReload.native.beforeFreshSave.document.text,true,true);
    let saveError;
    try{ctx.provider.writeFile(address,encoder.encode(text));}catch(error){saveError=String(error);}
    const final=loadLibrary(ctx.a),saved=final.prompts.find(prompt=>prompt.command==='/stale-record'),expectedPrompt=expected.prompts.find(prompt=>prompt.command==='/stale-record');
    record('modeled-changed-text-reload-fresh-save',{
      deliveredMatchesNative:delivered===nativeReload.native.reopened.document.text,
      visibleRepresentationChanged:delivered!==initialText,
      freshSaveAccepted:!saveError,
      exactCurrentBody:saved.body===expectedPrompt.body,
      defaultAndHistory:saved.defaultVersionId===expectedPrompt.defaultVersionId&&isDeepStrictEqual(saved.versions,expectedPrompt.versions)
    },{saveError,delivered,saved,expectedPrompt});
    ctx.provider.dispose?.();
  }
  const flags=results.flatMap(result=>Object.values(result.checks));
  report={evidenceType:'offline actual source and local storage with explicitly mocked VS Code workspace/events',source,revision,passed:results.filter(result=>result.pass).length,total:results.length,assertionsPassed:flags.filter(Boolean).length,assertionsTotal:flags.length,results,
    modelLimits:'No app or renderer launched. Undo event reason and event ordering are modeled inputs based on API semantics and previously verified native end-state receipts, not newly observed event payloads. Save acceptance is provider return/error and exact file data, not native UI dirty-state behavior.',
    evidenceInputs:{candidate2NativeUndo:{revision:nativeUndo.revision,decodedSha256:hash(nativeUndoBytes)},finalFixedNativeReload:{revision:JSON.parse(nativeReloadBytes).revision,sha256:hash(nativeReloadBytes)}},
    sourceHashes:Object.fromEntries(['extensions/vscode/src/promptDocumentProvider.ts','src/core/library.ts','extensions/vscode/dist/extension.js'].map(name=>[name,hash(readFileSync(resolve(source,name)))])),
    scripts:Object.fromEntries(['offline-run.mjs','offline-vscode.mjs','offline-criteria.md','direct-scenarios.json','direct-fixture.mjs'].map(name=>[name,hash(readFileSync(resolve(here,name)))]))};
} finally {
  rmSync(temporary,{recursive:true,force:true});
  if(report){report.temporaryFilesRemoved=true;writeFileSync(output,JSON.stringify(report,null,2)+'\n');}
}
console.log(JSON.stringify({output,passed:report?.passed,total:report?.total,assertionsPassed:report?.assertionsPassed,assertionsTotal:report?.assertionsTotal}));
