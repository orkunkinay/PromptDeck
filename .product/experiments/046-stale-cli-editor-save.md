# 046. Preserve concurrent CLI edits and the external-editor draft

The discovery is complete. Fixed validation and implementation are unstarted.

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
