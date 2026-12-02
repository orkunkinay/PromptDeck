const fs = require('node:fs');
const vscode = require('vscode');
const { isDeepStrictEqual } = require('node:util');
exports.run = async () => {
  const report = {evidenceType:'synthetic actual direct native provider compatibility',version:vscode.version,cases:[]};
  const library = process.env.PROMPTDECK_LIBRARY;
  const specifications = JSON.parse(fs.readFileSync(process.env.PD043DIRECT_SCENARIOS,'utf8'));
  const copies = () => fs.existsSync(process.env.PD043DIRECT_COPIES) ? fs.readFileSync(process.env.PD043DIRECT_COPIES,'utf8').trim() : '';
  try {
    await vscode.extensions.getExtension('promptdeck.promptdeck-vscode').activate();
    const beforeBytes = fs.readFileSync(library), before = JSON.parse(beforeBytes);
    const canonicalUri = vscode.Uri.parse(specifications.canonicalUri), fuzzyUri = vscode.Uri.parse(specifications.fuzzyUri);
    const decoder = new TextDecoder(), encoder = new TextEncoder();
    const canonical = decoder.decode(await vscode.workspace.fs.readFile(canonicalUri));
    let fuzzy, fuzzyError;
    try { fuzzy = decoder.decode(await vscode.workspace.fs.readFile(fuzzyUri)); }
    catch(error) { fuzzyError=String(error); }
    const afterReadsBytes = fs.readFileSync(library);
    const noSession = !vscode.workspace.textDocuments.some(document=>document.uri.scheme==='promptdeck');
    const text = canonical.replace('DIRECT-BASE','DIRECT-PROGRAMMATIC-WRITE');
    let writeReceipt;
    try { await vscode.workspace.fs.writeFile(fuzzyUri,encoder.encode(text)); writeReceipt={resolved:true}; }
    catch(error) { writeReceipt={resolved:false,error:String(error)}; }
    const after = JSON.parse(fs.readFileSync(library));
    const original=before.prompts[0],saved=after.prompts[0];
    const checks={canonicalRead:canonical.includes('DIRECT-BASE'),fuzzyReadMatches:fuzzy===canonical,readsKeepExactBytes:beforeBytes.equals(afterReadsBytes),noNativeSession:noSession,
      directWriteResolved:writeReceipt.resolved,exactCanonicalRecord:saved.id===original.id&&saved.command===original.command&&saved.body===specifications.expectedBodyAfterWrite,
      historyCompatible:saved.defaultVersionId===original.defaultVersionId&&saved.versions.length===original.versions.length&&saved.versions.find(version=>version.id===saved.defaultVersionId).content===specifications.expectedBodyAfterWrite,
      settingsCompatible:before.settings===undefined||isDeepStrictEqual(before.settings,after.settings),noClipboard:copies()===''};
    report.cases.push({id:'direct-fuzzy-read-and-no-session-write',checks,pass:Object.values(checks).every(Boolean),before,canonical,fuzzy,fuzzyError,noSession,writeReceipt,after});
    report.completed=true;
  }catch(error){report.error=String(error.stack||error);}
  finally{fs.writeFileSync(process.env.PD043DIRECT_RESULT,JSON.stringify(report,null,2));}
};
