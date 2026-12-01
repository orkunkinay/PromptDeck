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

    const scenarios = [
      { id: "untitled-insert" },
      { id: "readonly-content-insert", scheme: "pd-outcome-content", readonly: true },
      { id: "readonly-content-search", scheme: "pd-outcome-content", readonly: true, search: true },
      { id: "readonly-filesystem-insert", scheme: "pd-outcome-readonly", readonly: true },
      { id: "readonly-filesystem-search", scheme: "pd-outcome-readonly", readonly: true, search: true },
      { id: "writable-filesystem-insert", scheme: "pd-outcome-writable" },
      { id: "selected-text-replacement", selected: true },
      { id: "identical-text-noop", identical: true },
      { id: "multiple-cursors", multiple: true },
      { id: "multiline-crlf", multiline: true },
      { id: "cancel-prompt-picker", cancel: true },
    ];
    for (const scenario of scenarios) {
      const promptContent = scenario.identical ? original
        : scenario.multiline ? "LINE ONE\nLINE TWO" : inserted;
      const initialText = scenario.multiple ? "FIRST\nSECOND"
        : scenario.multiline ? "FIRST\r\nSECOND" : original;
      await reset(promptContent);
      const document = scenario.scheme
        ? await vscode.workspace.openTextDocument(vscode.Uri.parse(scenario.scheme + ":/fixture-" + uriSequence++ + ".txt"))
        : await vscode.workspace.openTextDocument({ content: initialText, language: "plaintext" });
      const editor = await vscode.window.showTextDocument(document, { viewColumn: vscode.ViewColumn.One });
      editor.selection = scenario.identical
        ? new vscode.Selection(0, 0, 0, original.length)
        : scenario.selected
          ? new vscode.Selection(0, 0, 0, 8)
          : new vscode.Selection(0, 0, 0, 0);
      if (scenario.multiple) {
        editor.selections = [new vscode.Selection(0, 0, 0, 0), new vscode.Selection(1, 0, 1, 0)];
      }
      await wait(100);
      const before = observe(document);
      const completion = vscode.commands.executeCommand(scenario.search ? "promptdeck.searchPrompt" : "promptdeck.insertPrompt");
      await wait(350);
      await vscode.commands.executeCommand(scenario.cancel
        ? "workbench.action.closeQuickOpen"
        : "workbench.action.acceptSelectedQuickOpenItem");
      if (scenario.search) {
        await wait(350);
        await vscode.commands.executeCommand("workbench.action.acceptSelectedQuickOpenItem");
      }
      await within(completion, scenario.id);
      const atCommandResolution = observe(document);
      await wait(500);
      const settled = observe(document);
      const copyFree = settled.copies.length === 0;
      const unchanged = settled.text === original;
      const successFeedback = settled.feedback.length === 0;
      const failureFeedback = settled.feedback.some(entry =>
        /could not|couldn't|unable|failed|did not|stopped/i.test(entry.message)
        && /editable|copy|retry|try again|document/i.test(entry.message));
      const expectedText = scenario.identical ? original
        : scenario.multiple ? inserted + "FIRST\n" + inserted + "SECOND"
          : scenario.multiline ? "LINE ONE\r\nLINE TWOFIRST\r\nSECOND"
            : scenario.selected ? inserted + " DOCUMENT"
          : inserted + original;
      const passed = scenario.cancel
        ? unchanged && settled.usageCount === 0 && copyFree
        : scenario.readonly
          ? unchanged && settled.usageCount === 0 && copyFree && failureFeedback
          : settled.text === expectedText && settled.usageCount === 1 && copyFree && successFeedback;
      result.cases.push({
        id: scenario.id,
        passed,
        scheme: document.uri.scheme,
        writable: scenario.scheme ? vscode.workspace.fs.isWritableFileSystem(scenario.scheme) : true,
        before,
        atCommandResolution,
        settled,
        rejectedWrites: [...rejectedWrites],
      });
    }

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
