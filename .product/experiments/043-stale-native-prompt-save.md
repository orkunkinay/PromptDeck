# 043. Preserve a saved prompt when the native editor is stale

Status: prepared. Fixed baseline and product trial are unstarted.

## Evidence and hypothesis

A native VS Code prompt document contained uncommitted edits while the packaged CLI completed an edit to the same record. The subsequent native Save marked the document clean and replaced the CLI title, aliases, tags, description and body. A separately tested CLI minor edit also disappeared. In the versioned case the new v2 ID stayed in the file while its acknowledged body disappeared from every version. These operations were sequential, so the local write guard correctly gave each operation ownership and could not tell that the editor started from an older record. The uncontended native Save control passed. [Discovery](../evaluations/stale-native-document-discovery-v1/)

Capture the saved authoring state delivered to the actual editable document. At a later native Save, compare that state with the current record inside the existing local write transaction. If the current prompt, effective version or library identity changed, retain the dirty document and explain why Save stopped. Ordinary Save may update its expected base from the exact committed result. An explicit reload of the latest saved text allows a subsequent informed edit.

## Challenge and boundaries

Checking the latest record in the provider before an unguarded mutation leaves another timing window. Checking timestamp or text length alone can miss equal-length or same-timestamp edits. An incidental provider read can view the current saved prompt while the dirty editor still shows an older one. Associate the base with the real document and its loaded content. Native open and change events can also occur for language or dirty-state changes, so validate document ownership and the actual content they represent. Treat usage-only fields as observational. Keep native minor-save behavior, current virtual file format and explicit New creation behavior. Do not restore a removed record on behalf of a stale open editor. Preserve direct file-system writes whose caller has no native editing session under their existing explicit semantics. [VS Code document events](https://code.visualstudio.com/api/references/vscode-api#workspace)

## Criteria to freeze before implementation

1. Preserve the exact saved library across sequential stale native Save attempts after both actual CLI versioned and minor edits. The native draft, dirty state and selection remain exact. The user sees a conflict explanation and can retain their edits before opening the latest saved version. Count native attempts and saved mutations independently. There is no implicit retry.
2. An incidental virtual file read while the native editor is dirty returns the latest saved representation without reauthorizing the old editor. Cover a same-timestamp or equal-length content edit in the independent fixture. The saved file is unchanged by the stale attempt. A successful explicit reload or close and reopen shows the latest saved data. A fresh local edit then saves and retains the correct version behavior.
3. Repeated ordinary native Saves advance the accepted base. Usage-only changes and successful edits to unrelated records leave native Save available and preserve those fields. Initial New creates one intended prompt and a subsequent Save follows the existing minor edit behavior. Keep ordinary command ownership and history behavior.
4. A deleted record or a change of the active library path must not let an old native document create or modify an unrelated saved record. Use actual distinct isolated libraries and capture both exact files. Clearly identify any synthetic timestamp or data setup.
5. Run separate fixed and independent native probes on exact tracked archives with the real provider and packaged CLI. Verify exact document and saved payloads, selection, feedback, operation counts and version identity. Retain the earlier mixed 040 cases and original 020/022 controls. Relevant units, types, builds and package validation pass before acceptance. No format migration, backend, dependency, real user data or system clipboard.

These checks cover native prompt documents on the tested editor version. Whole-record replacement in other interfaces, older participating clients and human recovery frequency remain separate topics.

## Candidate revision after independent challenge

The [first candidate](../evaluations/stale-native-prompt-save-v1/independent/first-candidate-review.md) passed the original independent cases. In three additional native cases an incidental read returned identical visible text from a changed library, record or default version. Undo made the old document clean and the next Save used that incidental read as its base. The three writes then replaced the current saved state. A matched text buffer and clean state are insufficient evidence of a reload. Keep the loaded base across Undo and Redo, discard pending reload evidence when further edits change the document, and require actual loaded content before rebasing. A real reload that changes the document and the existing explicit reopen path still need to work.

A separate [exact core probe](../evaluations/stale-native-prompt-save-v1/missing-library-first.json) removed the synthetic library file after capturing the edit base. The guarded call rejected but initialized a new seed library as a side effect of loading. Guarded updates against a previously saved prompt must read without first-use initialization. Rerun the same probe with the original fixed and independent controls. Keep ordinary first-use seeding and direct writes intact.

The second candidate preserved the fixed stale drafts and passed the separate exact-text reload check. Source review found that its virtual file reader would also stop resolving a partial command that previously found a saved prompt. Restore the existing read resolution and bind the actual returned prompt to the editor. The write transaction still verifies the exact loaded record ID and authored state. Keep direct filesystem access and native editor safety under separate checks.
