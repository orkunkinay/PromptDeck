const fs = require("node:fs");
const vscode = require("vscode");

exports.run = async () => {
  const result = {
    kind: "synthetic-vscode-host-probe-v1",
    version: vscode.version,
  };
  try {
    if (
      !process.env.PROMPTDECK_LIBRARY ||
      !process.env.PROMPTDECK_PROBE_RESULT
    ) {
      throw new Error(
        "An isolated library and result destination are required.",
      );
    }
    const extension = vscode.extensions.getExtension(
      "promptdeck.promptdeck-vscode",
    );
    if (!extension) throw new Error("PromptDeck extension was not discovered.");
    await extension.activate();
    result.active = extension.isActive;
    result.commands = (await vscode.commands.getCommands(true)).filter(
      (command) => command.startsWith("promptdeck."),
    );
    const required = [
      "promptdeck.openManager",
      "promptdeck.newPrompt",
      "promptdeck.searchPrompt",
      "promptdeck.insertPrompt",
      "promptdeck.copyPrompt",
      "promptdeck.importBackup",
      "promptdeck.exportBackup",
    ];
    const missing = required.filter(
      (command) => !result.commands.includes(command),
    );
    if (missing.length)
      throw new Error(`Missing commands: ${missing.join(", ")}`);
    await vscode.commands.executeCommand("promptdeck.openManager");
    result.managerCommandCompleted = true;
    await vscode.commands.executeCommand("promptdeck.newPrompt");
    const editor = vscode.window.activeTextEditor;
    if (!editor || editor.document.uri.scheme !== "promptdeck")
      throw new Error("New Prompt did not open a prompt document.");
    result.documentScheme = editor.document.uri.scheme;
    const content =
      "---\ncommand: /host-evaluation\ntitle: Host evaluation\naliases: []\ntags: []\ndescription: Synthetic host probe\n---\nActual editor host save";
    await editor.edit((builder) =>
      builder.replace(
        new vscode.Range(
          editor.document.positionAt(0),
          editor.document.positionAt(editor.document.getText().length),
        ),
        content,
      ),
    );
    result.saved = await editor.document.save();
    const library = JSON.parse(
      fs.readFileSync(process.env.PROMPTDECK_LIBRARY, "utf8"),
    );
    const created = library.prompts.find(
      (prompt) => prompt.command === "/host-evaluation",
    );
    result.persisted = Boolean(
      created &&
        created.versions.some(
          (version) => version.content === "Actual editor host save",
        ),
    );
    result.passed = result.active && result.saved && result.persisted;
  } catch (error) {
    result.error = String(error);
    result.passed = false;
  }
  fs.writeFileSync(
    process.env.PROMPTDECK_PROBE_RESULT,
    JSON.stringify(result, null, 2),
  );
};
