const fs = require("node:fs");
const vscode = require("vscode");

const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const within = (promise, label) => Promise.race([
  promise,
  wait(6000).then(() => { throw new Error("Timed out: " + label); }),
]);
const timestamp = "2026-01-01T00:00:00.000Z";
const body = "SYNTHETIC {{subject}}";
const rendered = "SYNTHETIC VALUE";
const fixture = () => ({
  id: "native-target-probe",
  title: "Native target probe",
  command: "/native-target-probe",
  aliases: [],
  tags: [],
  description: "Synthetic target evaluation",
  body,
  defaultVersionId: "v1",
  versions: [{
    id: "v1",
    promptId: "native-target-probe",
    label: "Original",
    content: body,
    changelog: "Fixture",
    createdAt: timestamp,
    createdBy: "local user",
    isDefault: true,
  }],
  variants: [],
  variables: { subject: { name: "subject", required: true, inputKind: "text", defaultValue: "VALUE" } },
  createdAt: timestamp,
  updatedAt: timestamp,
  usageCount: 0,
});

exports.run = async () => {
  const result = {
    kind: "vscode-insertion-target-v1",
    evidenceType: "synthetic",
    version: vscode.version,
    cases: [],
  };
  const library = process.env.PROMPTDECK_LIBRARY;
  const output = process.env.PROMPTDECK_PROBE_RESULT;
  const copyFile = process.env.PROMPTDECK_PROBE_COPIES;
  const feedbackFile = process.env.PROMPTDECK_PROBE_FEEDBACK;
  const readLines = path => fs.existsSync(path)
    ? fs.readFileSync(path, "utf8").trim().split("\n").filter(Boolean).map(line => JSON.parse(line))
    : [];
  const usage = () => JSON.parse(fs.readFileSync(library, "utf8")).prompts[0].usageCount;
  const reset = async () => {
    for (let index = 0; vscode.window.activeTextEditor && index < 20; index += 1) {
      await vscode.commands.executeCommand("workbench.action.revertAndCloseActiveEditor");
    }
    if (vscode.window.activeTextEditor) throw new Error("Could not close isolated editors.");
    fs.writeFileSync(library, JSON.stringify({kind:"promptdeck.library",schemaVersion:1,prompts:[fixture()]}));
    fs.writeFileSync(copyFile, "");
    fs.writeFileSync(feedbackFile, "");
  };
  const open = async text => {
    const document = await vscode.workspace.openTextDocument({ content: text, language: "plaintext" });
    const editor = await vscode.window.showTextDocument(document, { viewColumn: vscode.ViewColumn.One });
    editor.selection = new vscode.Selection(0, 0, 0, 0);
    return { document, editor };
  };
  const begin = async (search = false) => {
    const completion = vscode.commands.executeCommand(search ? "promptdeck.searchPrompt" : "promptdeck.insertPrompt");
    await wait(350);
    await vscode.commands.executeCommand("workbench.action.acceptSelectedQuickOpenItem");
    await wait(350);
    if (search) {
      await vscode.commands.executeCommand("workbench.action.acceptSelectedQuickOpenItem");
      await wait(350);
    }
    return { completion };
  };
  const accept = async completion => {
    await vscode.commands.executeCommand("workbench.action.acceptSelectedQuickOpenItem");
    await within(completion, "insert action");
    await wait(100);
  };
  const observe = () => ({
    usageCount: usage(),
    copies: readLines(copyFile),
    feedback: readLines(feedbackFile),
  });
  const record = (id, passed, observed) => result.cases.push({ id, passed, observed });

  try {
    if (![library, output, copyFile, feedbackFile].every(Boolean)) throw new Error("Isolated probe paths are required.");
    const extension = vscode.extensions.getExtension("promptdeck.promptdeck-vscode");
    if (!extension) throw new Error("PromptDeck extension was not discovered.");
    await extension.activate();
    result.active = extension.isActive;

    for (const id of ["insert-cursor", "insert-selection", "insert-multicursor", "search-insert-cursor"]) {
      await reset();
      const initial = id === "insert-multicursor" ? "FIRST\nSECOND" : "DOCUMENT A";
      const { document, editor } = await open(initial);
      let expected = rendered + initial;
      if (id === "insert-selection") {
        editor.selection = new vscode.Selection(0, 9, 0, 10);
        expected = "DOCUMENT " + rendered;
      }
      if (id === "insert-multicursor") {
        editor.selections = [new vscode.Selection(0, 0, 0, 0), new vscode.Selection(1, 0, 1, 0)];
        expected = rendered + "FIRST\n" + rendered + "SECOND";
      }
      const { completion } = await begin(id === "search-insert-cursor");
      await accept(completion);
      const observed = { ...observe(), text: document.getText(), expected };
      record(id, observed.text === expected && observed.usageCount === 1 && observed.copies.length === 0, observed);
    }

    for (const id of ["insert-target-drift", "search-insert-target-drift", "insert-target-disappears"]) {
      await reset();
      const first = await open("DOCUMENT A");
      const { completion } = await begin(id === "search-insert-target-drift");
      let second;
      if (id === "insert-target-disappears") {
        await vscode.commands.executeCommand("workbench.action.revertAndCloseActiveEditor");
      } else {
        const document = await vscode.workspace.openTextDocument({ content: "DOCUMENT B", language: "plaintext" });
        const editor = await vscode.window.showTextDocument(document, { viewColumn: vscode.ViewColumn.One, preserveFocus: true });
        editor.selection = new vscode.Selection(0, 0, 0, 0);
        second = document;
      }
      const activeUriDuringInput = vscode.window.activeTextEditor?.document.uri.toString() ?? null;
      await accept(completion);
      const firstText = first.document.isClosed ? null : first.document.getText();
      const observed = {
        ...observe(),
        firstClosed: first.document.isClosed,
        firstText,
        secondText: second?.getText() ?? null,
        activeUriDuringInput,
      };
      const feedback = observed.feedback.some(entry => /editor|document/i.test(entry.message) && /retry|again|intended|return|start/i.test(entry.message));
      record(id,
        (firstText === "DOCUMENT A" || observed.firstClosed)
        && (!second || observed.secondText === "DOCUMENT B")
        && observed.usageCount === 0 && observed.copies.length === 0 && feedback,
        observed);
    }

    await reset();
    const { completion: withoutEditor } = await begin();
    await accept(withoutEditor);
    const noEditor = observe();
    record("insert-without-editor",
      noEditor.copies.length === 1 && noEditor.copies[0] === rendered && noEditor.usageCount === 0
      && noEditor.feedback.some(entry => /no active editor/i.test(entry.message) && /copied/i.test(entry.message)),
      noEditor);

    await reset();
    const cancelled = await open("DOCUMENT A");
    const { completion: cancellation } = await begin();
    await vscode.commands.executeCommand("workbench.action.closeQuickOpen");
    await within(cancellation, "cancelled insert");
    const cancelledObserved = { ...observe(), text: cancelled.document.getText() };
    record("insert-cancel-placeholder",
      cancelledObserved.text === "DOCUMENT A" && cancelledObserved.usageCount === 0 && cancelledObserved.copies.length === 0,
      cancelledObserved);
    result.completed = true;
  } catch (error) {
    result.error = String(error.stack || error);
  }
  result.passed = result.cases.filter(entry => entry.passed).length;
  result.total = result.cases.length;
  fs.writeFileSync(output, JSON.stringify(result, null, 2));
};
