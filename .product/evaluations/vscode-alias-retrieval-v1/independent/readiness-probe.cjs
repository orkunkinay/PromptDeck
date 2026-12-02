const fs = require("node:fs");
const vscode = require("vscode");

const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const within = (promise, label) => Promise.race([
  promise,
  wait(6000).then(() => { throw new Error("Timed out: " + label); }),
]);
const timestamp = "2026-01-01T00:00:00.000Z";
const inserted = "SYNTHETIC INSERTION";
const original = "ORIGINAL DOCUMENT";
const readLines = file => fs.existsSync(file)
  ? fs.readFileSync(file, "utf8").trim().split("\n").filter(Boolean).map(line => JSON.parse(line))
  : [];
const fixture = content => ({
  id: "native-outcome-probe",
  title: "Native outcome probe",
  command: "/native-outcome-probe",
  aliases: [],
  tags: [],
  description: "Synthetic insertion outcome evaluation",
  body: content,
  defaultVersionId: "v1",
  versions: [{
    id: "v1",
    promptId: "native-outcome-probe",
    label: "Original",
    content,
    changelog: "Fixture",
    createdAt: timestamp,
    createdBy: "local user",
    isDefault: true,
  }],
  variants: [],
  variables: {},
  createdAt: timestamp,
  updatedAt: timestamp,
  usageCount: 0,
});

exports.run = async () => {
  const result = {
    kind: "vscode-insertion-outcome-v1",
    evidenceType: "synthetic",
    version: vscode.version,
    cases: [],
  };
  const output = process.env.PROMPTDECK_PROBE_RESULT;
  const library = process.env.PROMPTDECK_LIBRARY;
  const copies = process.env.PROMPTDECK_PROBE_COPIES;
  const feedback = process.env.PROMPTDECK_PROBE_FEEDBACK;
  const edits = process.env.PROMPTDECK_PROBE_EDITS;
  let readySequence = 0;
  async function observeNativeReady() {
    const sequence = readySequence++;
    const dir = process.env.PD038_COORD;
    const ack = require('node:path').join(dir, `ack-${sequence}.json`);
    fs.writeFileSync(require('node:path').join(dir, 'stage.json'), JSON.stringify({ sequence, phase: 'readiness', title: '[Extension Development Host] PD-O38-READINESS' }));
    for(let attempt = 0; attempt < 200 && !fs.existsSync(ack); attempt++) await wait(50);
    if(!fs.existsSync(ack)) throw Error('No verified native readiness acknowledgement');
  }
  const disposables = [];
  const changes = [];
  const rejectedWrites = [];
  let uriSequence = 0;
  const reset = async content => {
    for (let index = 0; vscode.window.activeTextEditor && index < 25; index += 1) {
      await vscode.commands.executeCommand("workbench.action.revertAndCloseActiveEditor");
    }
    if (vscode.window.activeTextEditor) throw new Error("Could not close isolated editors.");
    fs.writeFileSync(library, JSON.stringify({ kind: "promptdeck.library", schemaVersion: 1, prompts: [fixture(content)] }));
    for (const file of [copies, feedback, edits]) fs.writeFileSync(file, "");
    changes.length = 0;
  };
  const observe = document => ({
    text: document.getText(),
    eol: document.eol,
    version: document.version,
    isDirty: document.isDirty,
    isClosed: document.isClosed,
    usageCount: JSON.parse(fs.readFileSync(library, "utf8")).prompts[0].usageCount,
    copies: readLines(copies),
    feedback: readLines(feedback),
    nativeEdits: readLines(edits),
    changes: [...changes],
  });
  const fsProvider = readonly => ({
    onDidChangeFile: new vscode.EventEmitter().event,
    stat: () => ({
      type: vscode.FileType.File,
      ctime: 0,
      mtime: 0,
      size: Buffer.byteLength(original),
      ...(readonly ? { permissions: vscode.FilePermission.Readonly } : {}),
    }),
    readFile: () => Buffer.from(original),
    writeFile: () => {
      if (readonly) {
        rejectedWrites.push("write attempted");
        throw vscode.FileSystemError.NoPermissions();
      }
    },
    readDirectory: () => [],
    watch: () => new vscode.Disposable(() => {}),
    createDirectory: () => {
      if (readonly) throw vscode.FileSystemError.NoPermissions();
    },
    delete: () => {
      if (readonly) throw vscode.FileSystemError.NoPermissions();
    },
    rename: () => {
      if (readonly) throw vscode.FileSystemError.NoPermissions();
    },
  });

  try {
    if (![output, library, copies, feedback, edits].every(Boolean)) throw new Error("Isolated probe paths are required.");
    const extension = vscode.extensions.getExtension("promptdeck.promptdeck-vscode");
    if (!extension) throw new Error("PromptDeck extension was not discovered.");
    await extension.activate();
    result.active = extension.isActive;
    disposables.push(vscode.workspace.onDidChangeTextDocument(event => changes.push({
      uri: event.document.uri.toString(),
      version: event.document.version,
      changes: event.contentChanges.map(change => ({ text: change.text, rangeLength: change.rangeLength })),
    })));
    disposables.push(vscode.workspace.registerTextDocumentContentProvider("pd-outcome-content", {
      provideTextDocumentContent: () => original,
    }));
    disposables.push(vscode.workspace.registerFileSystemProvider("pd-outcome-readonly", fsProvider(true), {
      isReadonly: true,
      isCaseSensitive: true,
    }));
    disposables.push(vscode.workspace.registerFileSystemProvider("pd-outcome-writable", fsProvider(false), {
      isReadonly: false,
      isCaseSensitive: true,
    }));

    const holdouts=[
      {id:'reversed-unicode-selection',initial:'😀 before TARGET after',content:'βeta',selections:[[0,16,0,10]],expected:'😀 before βeta after'},
      {id:'multiple-nonempty-reverse-order',initial:'first XX last\nsecond YY done',content:'VALUE',selections:[[1,9,1,7],[0,8,0,6]],expected:'first VALUE last\nsecond VALUE done'},
      {id:'crlf-crossline-selection',initial:'ONE\r\nTWO\r\nTHREE',content:'α\nβ',selections:[[1,2,0,1]],expected:'Oα\r\nβO\r\nTHREE'},
      {id:'identical-partial-selected-unicode',initial:'prefix 😀 suffix',content:'😀',selections:[[0,9,0,7]],expected:'prefix 😀 suffix'},
      {id:'readonly-selected-same-text',scheme:'pd-outcome-content',content:original,selections:[[0,0,0,original.length]],expected:original,readonly:true,observation:true},
      {id:'readonly-selected-different-text',scheme:'pd-outcome-readonly',content:'OTHER',selections:[[0,0,0,8]],expected:original,readonly:true},
    ];
    for(const f of holdouts){await reset(f.content);const document=f.scheme?await vscode.workspace.openTextDocument(vscode.Uri.parse(f.scheme+':/holdout-'+uriSequence+++'.txt')):await vscode.workspace.openTextDocument({content:f.initial,language:'plaintext'});const editor=await vscode.window.showTextDocument(document,{viewColumn:vscode.ViewColumn.One});editor.selections=f.selections.map(args=>new vscode.Selection(...args));await wait(100);const before=observe(document);const completion=vscode.commands.executeCommand('promptdeck.insertPrompt');await wait(350);await observeNativeReady();await vscode.commands.executeCommand('workbench.action.acceptSelectedQuickOpenItem');await within(completion,f.id);const after=observe(document);const failure=after.feedback.some(x=>/could not|failed|did not|unable|stopped/i.test(x.message));const passed=after.text===f.expected&&after.copies.length===0&&(f.readonly?(after.usageCount===0&&failure):(after.usageCount===1&&!failure));if(f.observation){(result.observations??=[]).push({id:f.id,before,after,expected:f.expected,classification:"Ambiguous readonly intentional-noop boundary; not acceptance metric"});}else result.cases.push({id:f.id,passed,before,after,expected:f.expected});}

    await reset(inserted);
    const directDocument = await vscode.workspace.openTextDocument({ content: original, language: "plaintext" });
    const directEditor = await vscode.window.showTextDocument(directDocument);
    const nativeConcurrentResults = await Promise.all([
      directEditor.edit(builder => builder.insert(new vscode.Position(0, 0), "FIRST")),
      directEditor.edit(builder => builder.insert(new vscode.Position(0, 0), "SECOND")),
    ]);
    await wait(200);
    result.nativeApiObservation = {
      classification: "Direct VS Code API concurrency control, outside PromptDeck command acceptance cases",
      results: nativeConcurrentResults,
      text: directDocument.getText(),
      version: directDocument.version,
    };
    result.profileRemoved = true;
    result.completed = true;
  } catch (error) {
    result.error = String(error.stack || error);
  } finally {
    for (const disposable of disposables) disposable.dispose();
  }
  result.passed = result.cases.filter(entry => entry.passed).length;
  result.total = result.cases.length;
  fs.writeFileSync(output, JSON.stringify(result, null, 2));
};
