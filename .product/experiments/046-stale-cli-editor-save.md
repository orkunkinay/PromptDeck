# 046. Preserve concurrent CLI edits and the external-editor draft

Accepted. The tested change is integrated in `460f44e209971a8c54a8681366569df8e85ebd35`.

## Evidence and hypothesis

The packaged CLI opened a prompt in its configured external editor. A second packaged CLI completed a newer edit while the first editor stayed open. When the first editor saved and exited, the CLI reported success, reset the newer title and alias, and replaced the newer default version's body. The newer body was absent from all saved versions. The CLI also removed the first editor's temporary draft. Normal Save and cancellation controls behaved as expected. [Discovery](../evaluations/cli-editor-staleness-discovery-v1/)

Compare the editor's original saved authoring state with the latest record inside the same write transaction. If a conflicting edit, removal or replacement prevents the write, leave the saved library exact and tell the user where to recover their exact local draft. This matters to people who edit local prompts from more than one process or interface. The test used an explicitly assigned non-graphical editor process, and user frequency remains unknown.

## Challenge

Serializing each write alone does not protect an editor that opens its input before another write. A check outside the commit lock leaves a new race. Compare the expected record identity and authoring data, while allowing unrelated edits and usage-only changes. Retain the actual local document on stale rejection and avoid emitting its content into logs. Avoid holding a file lock for the duration of editing. Reuse the behavior established by the preserved native Save trial where it helps, and keep the production scope to the CLI and file core. [Native trial](043-stale-native-prompt-save.md)

Git's explicit expected-value update provides a relevant precedent for binding a later write to the state the caller actually saw. PromptDeck can carry the saved prompt already loaded by the editor and keep the original temporary document until the save outcome is known. Reusing that document avoids depending on a second filesystem write during recovery. [Git push documentation](https://git-scm.com/docs/git-push)

## Criteria to freeze before implementation

1. The packaged CLI opens an exact saved document in an explicitly assigned non-graphical editor, a second real CLI edit completes, and the editor saves once. A stale attempt must exit nonzero with a conflict explanation and one usable recovery path. The current library, version IDs, full histories, settings and other records remain exact. The retained private draft contains the exact external editor output, and the CLI makes no automatic retry. Hold out both a later version and a minor edit. Cover removal and same-command replacement independently.
2. Ordinary Save, cancellation, unchanged input, New through the external editor and explicit new-version behavior remain compatible. A saved or deliberately discarded draft is cleaned up. The user can start an explicit fresh edit after a conflict. A successful usage-only update or edit to an unrelated prompt remains intact alongside the ordinary Save.
3. A stale editor must not initialize a missing whole library. Test ordinary first-use behavior separately. Keep ordinary direct CLI writes, CLI exports and local file ownership working. Use fixed and independent receipts, real subprocesses and disposable isolated filesystem paths. Verify package, unit, types and headless regression checks. No graphical editor, input-device interaction, clipboard use, dependency, change to the native extension or migration is involved.

## Decision and learning

The fixed CLI suite improved from **8/13 to 13/13**, and **87/109 to 109/109** checks. Independent results improved from **1/4 to 4/4**, and **23/35 to 35/35**. All conflicted edits kept the incoming state exact and reported a private path containing the exact local draft. The missing library remained absent. The explicit fresh-edit control succeeded against the current prompt, while the old recovery document stayed exact. Ordinary add, edit, new-version, cancellation and usage controls passed. [Fixed provenance](../evaluations/cli-editor-ownership-v1/trial-provenance.json) [Independent review](../evaluations/stale-cli-editor-save-v1/independent/independent-review.md)

The default CLI now keeps ownership of its original private temporary document through Save. Ordinary completion and cancellation clean it up. A changed document rejected by the Save path stays available at its original location. A focused test blocked subsequent file writes and still recovered that exact original. A guarded update compares the captured identity and authored fields inside the file transaction. Usage-only differences do not block ordinary Save. Existing injected text responses remain supported.

The integrated production tree and rebuilt packaged CLI matched the evaluated product. **248** unit tests, **12** headless Chromium smoke tests, **17/17** file-ownership checks and **11/11 plus 2/2** CLI export checks passed. Eight optional IndexedDB tests were skipped. The established body-memory search miss remains. VS Code typecheck and bundle build passed without opening the editor. Native host, human recovery behavior and long-term retention under operating-system temporary-file cleanup remain outside this evidence. [Integrated verification](../evaluations/cli-editor-ownership-v1/integrated-verification.json)
