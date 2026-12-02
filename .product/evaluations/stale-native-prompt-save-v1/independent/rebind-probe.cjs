const fs = require('node:fs');
const path = require('node:path');
const vscode = require('vscode');
const directory = process.env.PD043_DIRECTORY;
const library = process.env.PROMPTDECK_LIBRARY;
const scenario = JSON.parse(process.env.PD043_SCENARIO);
const delay = ms => new Promise(done => setTimeout(done, ms));
const lines = name => {
    const file = path.join(directory, name);
    return fs.existsSync(file) ? fs.readFileSync(file, 'utf8').trim().split('\n').filter(Boolean).map(JSON.parse) : [];
};
async function waitFor(name) {
    const file = path.join(directory, name), deadline = Date.now() + 30000;
    while (!fs.existsSync(file)) {
        if (Date.now() > deadline)
            throw Error('Native observer coordination timeout ' + name);
        await delay(20);
    }
    return JSON.parse(fs.readFileSync(file, 'utf8'));
}
exports.run = async () => {
    const result = { evidenceType: 'synthetic independent native stale Save', version: vscode.version, attempts: [] };
    try {
        await vscode.extensions.getExtension('promptdeck.promptdeck-vscode').activate();
        const uri = vscode.Uri.parse('promptdeck:/independent-save.prompt.md');
        const document = await vscode.workspace.openTextDocument(uri);
        const editor = await vscode.window.showTextDocument(document);
        const initial = document.getText();
        if (!initial.includes('BASE-BODY'))
            throw Error('Independent fixture body missing');
        const draft = initial.replace('BASE-BODY', 'LOCAL-DRAFT-BODY');
        const edited = await editor.edit(builder => builder.replace(new vscode.Range(document.positionAt(0), document.positionAt(initial.length)), draft));
        editor.selection = new vscode.Selection(document.positionAt(draft.length - 1), document.positionAt(draft.length - 7));
        if (!edited || !document.isDirty || document.getText() !== draft)
            throw Error('Independent dirty draft not established');
        const observe = () => ({ text: document.getText(), dirty: document.isDirty, version: document.version,
            selections: editor.selections.map(selection => ({ anchor: selection.anchor, active: selection.active })),
            feedback: lines('feedback.jsonl'), copies: lines('copies.jsonl'), providerWrites: lines('provider-writes.jsonl'),
            library: JSON.parse(fs.readFileSync(library, 'utf8')) });
        result.initial = initial;
        result.ready = observe();
        fs.writeFileSync(path.join(directory, 'native-ready.json'), JSON.stringify(result.ready));
        result.external = await waitFor('external-complete.json');
        if (scenario.external === 'switch-library') {
            await vscode.workspace.getConfiguration('promptdeck').update('libraryPath', result.external.secondLibrary, vscode.ConfigurationTarget.Global);
            await delay(200);
            result.configuration = vscode.workspace.getConfiguration('promptdeck').get('libraryPath');
        }
        result.incidentalRead = new TextDecoder().decode(await vscode.workspace.fs.readFile(uri));
        result.afterIncidentalRead = observe();
        await vscode.commands.executeCommand('undo');
        await delay(200);
        result.afterUndo = observe();
        if (document.getText() !== initial || document.isDirty) throw Error('Actual Undo did not return original clean text');
        const fresh = initial.replace('BASE-BODY', 'FRESH-DRAFT-BODY');
        await editor.edit(builder => builder.replace(new vscode.Range(document.positionAt(0), document.positionAt(document.getText().length)), fresh));
        editor.selection = new vscode.Selection(document.positionAt(fresh.length - 1), document.positionAt(fresh.length - 7));
        result.freshReady = observe();
        const save = async () => {
            const before = observe();
            let receipt;
            try {
                await vscode.commands.executeCommand('workbench.action.files.save');
                receipt = { resolved: true };
            }
            catch (error) {
                receipt = { resolved: false, error: String(error) };
            }
            await delay(150);
            const after = observe();
            result.attempts.push({ before, receipt, after });
        };
        await save();
        if (!scenario.conflict) {
            const old = document.getText(), next = old.replace('LOCAL-DRAFT-BODY', 'SECOND-DRAFT-BODY');
            await editor.edit(builder => builder.replace(new vscode.Range(document.positionAt(0), document.positionAt(old.length)), next));
            await save();
        }
        result.final = observe();
        if (result.external.secondLibrary)
            result.secondFinal = JSON.parse(fs.readFileSync(result.external.secondLibrary, 'utf8'));
        result.completed = true;
    }
    catch (error) {
        result.error = String(error.stack || error);
    }
    finally {
        fs.writeFileSync(path.join(directory, 'native-result.json'), JSON.stringify(result, null, 2));
    }
};
