const fs = require("node:fs");
const vscode = require("vscode");

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const within = (promise, label) =>
  Promise.race([
    promise,
    wait(6000).then(() => {
      throw new Error("Timed out: " + label);
    }),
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
  versions: [
    {
      id: "v1",
      promptId: "native-target-probe",
      label: "Original",
      content: body,
      changelog: "Fixture",
      createdAt: timestamp,
      createdBy: "local user",
      isDefault: true,
    },
  ],
  variants: [],
  variables: {
    subject: {
      name: "subject",
      required: true,
      inputKind: "text",
      defaultValue: "VALUE",
    },
  },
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
  const readLines = (path) =>
    fs.existsSync(path)
      ? fs
          .readFileSync(path, "utf8")
          .trim()
          .split("\n")
          .filter(Boolean)
          .map((line) => JSON.parse(line))
      : [];
  const usage = () =>
    JSON.parse(fs.readFileSync(library, "utf8")).prompts[0].usageCount;
  const reset = async () => {
    for (
      let index = 0;
      vscode.window.activeTextEditor && index < 20;
      index += 1
    ) {
      await vscode.commands.executeCommand(
        "workbench.action.revertAndCloseActiveEditor",
      );
    }
    if (vscode.window.activeTextEditor)
      throw new Error("Could not close isolated editors.");
    fs.writeFileSync(
      library,
      JSON.stringify({
        kind: "promptdeck.library",
        schemaVersion: 1,
        prompts: [fixture()],
      }),
    );
    fs.writeFileSync(copyFile, "");
    fs.writeFileSync(feedbackFile, "");
  };
  const open = async (text) => {
    const document = await vscode.workspace.openTextDocument({
      content: text,
      language: "plaintext",
    });
    const editor = await vscode.window.showTextDocument(document, {
      viewColumn: vscode.ViewColumn.One,
    });
    editor.selection = new vscode.Selection(0, 0, 0, 0);
    return { document, editor };
  };
  const begin = async (search = false) => {
    const completion = vscode.commands.executeCommand(
      search ? "promptdeck.searchPrompt" : "promptdeck.insertPrompt",
    );
    await wait(350);
    await vscode.commands.executeCommand(
      "workbench.action.acceptSelectedQuickOpenItem",
    );
    await wait(350);
    if (search) {
      await vscode.commands.executeCommand(
        "workbench.action.acceptSelectedQuickOpenItem",
      );
      await wait(350);
    }
    return { completion };
  };
  const accept = async (completion) => {
    await vscode.commands.executeCommand(
      "workbench.action.acceptSelectedQuickOpenItem",
    );
    await within(completion, "insert action");
    await wait(100);
  };
  const observe = () => ({
    usageCount: usage(),
    copies: readLines(copyFile),
    feedback: readLines(feedbackFile),
  });
  const record = (id, passed, observed) =>
    result.cases.push({ id, passed, observed });

  try {
    if (![library, output, copyFile, feedbackFile].every(Boolean))
      throw new Error("Isolated probe paths are required.");
    const extension = vscode.extensions.getExtension(
      "promptdeck.promptdeck-vscode",
    );
    if (!extension) throw new Error("PromptDeck extension was not discovered.");
    await extension.activate();
    result.active = extension.isActive;

    for (const search of [false, true]) {
      await reset();
      const first = await open("FIRST TARGET");
      first.editor.selection = new vscode.Selection(0, 6, 0, 12);
      const { completion } = await begin(search);
      const other = await vscode.workspace.openTextDocument({
        content: "SECOND TARGET",
        language: "plaintext",
      });
      await vscode.window.showTextDocument(other, {
        viewColumn: vscode.ViewColumn.Two,
        preserveFocus: true,
      });
      const returned = await vscode.window.showTextDocument(first.document, {
        viewColumn: vscode.ViewColumn.One,
        preserveFocus: false,
      });
      const activeBefore = {
        sameOriginal: vscode.window.activeTextEditor === first.editor,
        sameReturned: returned === first.editor,
        uri: vscode.window.activeTextEditor?.document.uri.toString(),
        selection: first.editor.selection,
      };
      await accept(completion);
      const observed = {
        ...observe(),
        activeBefore,
        first: first.document.getText(),
        second: other.getText(),
      };
      record(
        "return-original-editor-" + search,
        observed.first === "FIRST " + rendered &&
          observed.second === "SECOND TARGET" &&
          observed.usageCount === 1 &&
          observed.copies.length === 0,
        observed,
      );
    }
    await reset();
    const first = await open("SAME DOCUMENT");
    const { completion } = await begin();
    const split = await vscode.window.showTextDocument(first.document, {
      viewColumn: vscode.ViewColumn.Two,
      preserveFocus: false,
    });
    const activeSplit = vscode.window.activeTextEditor === split;
    const actuallyDifferent = split !== first.editor;
    await accept(completion);
    const splitObserved = {
      ...observe(),
      text: first.document.getText(),
      actuallyDifferent,
      activeSplit,
    };
    record(
      "same-document-different-pane",
      actuallyDifferent &&
        splitObserved.text === "SAME DOCUMENT" &&
        splitObserved.usageCount === 0 &&
        splitObserved.copies.length === 0,
      splitObserved,
    );
    await reset();
    const { completion: absent } = await begin();
    const appeared = await vscode.workspace.openTextDocument({
      content: "LATER DOCUMENT",
      language: "plaintext",
    });
    await vscode.window.showTextDocument(appeared, {
      viewColumn: vscode.ViewColumn.One,
      preserveFocus: true,
    });
    await accept(absent);
    const appearedObserved = { ...observe(), text: appeared.getText() };
    record(
      "initially-absent-editor-appears",
      appearedObserved.text === "LATER DOCUMENT" &&
        appearedObserved.copies.length === 1 &&
        appearedObserved.copies[0] === rendered &&
        appearedObserved.usageCount === 0,
      appearedObserved,
    );
    result.completed = true;
  } catch (error) {
    result.error = String(error.stack || error);
  }
  result.passed = result.cases.filter((entry) => entry.passed).length;
  result.total = result.cases.length;
  fs.writeFileSync(output, JSON.stringify(result, null, 2));
};
