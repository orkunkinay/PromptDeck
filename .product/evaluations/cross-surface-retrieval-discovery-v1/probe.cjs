const fs = require("node:fs");
const vscode = require("vscode");
const delay = (ms) => new Promise((r) => setTimeout(r, ms));
exports.run = async () => {
  const report = { evidenceType: "synthetic-actual-VSCode-native-CUA-QuickPick", vscode: vscode.version, cases: [] };
  try {
    const ext = vscode.extensions.getExtension("promptdeck.promptdeck-vscode");
    await ext.activate();
    for (const [index, cue] of ["/zzqqnope", "/review-patch", "/gatecheck"].entries()) {
      const ack = "/tmp/pd-alias-native-ack-" + index;
      fs.rmSync(ack, { force: true });
      const doc = await vscode.workspace.openTextDocument(vscode.Uri.parse("untitled:PD-ALIAS-ISOLATED-" + index + ".txt"));
      const editor = await vscode.window.showTextDocument(doc);
      await editor.edit((e) => e.insert(new vscode.Position(0, 0), "BEFORE\n\nAFTER"));
      editor.selection = new vscode.Selection(1, 0, 1, 0);
      let settled = false;
      const insertion = vscode.commands.executeCommand("promptdeck.insertPrompt").then(() => {
        settled = true;
      });
      await delay(250);
      fs.writeFileSync("/tmp/pd-alias-native-stage.json", JSON.stringify({ index, cue, documentUri: doc.uri.toString(), ready: true }));
      for (let n = 0; n < 120 && !fs.existsSync(ack); n++) await delay(1e3);
      if (!fs.existsSync(ack)) throw Error("Native CUA stage timed out");
      const afterNative = { settled, text: doc.getText() };
      if (!settled) await vscode.commands.executeCommand("workbench.action.closeQuickOpen");
      await Promise.race([insertion, delay(3e3).then(() => {
        throw Error("Command remained pending after cancel");
      })]);
      report.cases.push({ cue, afterNative, finalText: doc.getText(), library: JSON.parse(fs.readFileSync(process.env.PROMPTDECK_LIBRARY, "utf8")).prompts.map((p) => ({ id: p.id, aliases: p.aliases, usageCount: p.usageCount })) });
      await vscode.commands.executeCommand("workbench.action.closeActiveEditor");
    }
    report.completed = true;
  } catch (error) {
    report.error = String(error.stack || error);
  } finally {
    fs.writeFileSync(process.env.PROMPTDECK_PROBE_RESULT, JSON.stringify(report, null, 2));
  }
};
