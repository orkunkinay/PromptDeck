# Rejected Add removes its changed editor draft

Actual packaged CLI at accepted `4ad875edf9d52a44751921d3720f4a78295685b9` deletes the temporary editor draft after a rejected `add --edit`. The saved command owner is correctly preserved, but no recovery path is disclosed for the changed local Add text. Two ordinary ownership-collision cases and a successful Add control were observed. [Full payloads, process receipts and hashes](discovery.json)

| Synthetic probe | Saved library and receipt | Managed editor draft after CLI exit |
| --- | --- | --- |
| Ordinary changed Add | Status 0 and Added acknowledgement. Exact authored title/body is saved as v1. | Removed after successful persistence. |
| A second packaged CLI adds the same command while the changed draft's script waits | Competing command returns status 0 before release. Original Add returns status 1 with existing-ID error. Library bytes stay exactly equal to the completed competing owner's saved state. | Changed draft and its directory are removed. No retained path or recovery message. |
| Command already exists before Add opens the script | Add returns status 1 with existing-ID error and preserves exact library bytes. | Changed draft and its directory are removed. No retained path or recovery message. |

The explicitly selected non-GUI script receives the normal prompt template, writes a valid title, alias, tags, description and body, then waits. Its body includes Unicode, CRLF and no final newline. The successful control saves that same authored body exactly, establishing validity without substituting a synthetic parser result. Each managed draft exists before script exit with mode 0600. The concurrent case starts its second real CLI only after the script has written the changed file. The observer records the complete edited text for its own oracle; that record is outside the product's managed recovery path.

The source's Add editor branch invokes `releaseEditorDraft` in `finally`, covering both successful persistence and exceptions. The existing edit branch already has a retained-draft helper, so a bounded next experiment can evaluate reuse of that recovery behavior for a failed changed Add. This discovery does not establish a design or implementation, and does not assume that every user's external editor has discarded its own buffer. It shows removal of the product-managed file and absence of actionable recovery feedback.

```sh
node .product/evaluations/cli-add-editor-recovery-discovery-v1/run.mjs SOURCE FULL_REVISION /tmp/add-editor-recovery.json
```

`SOURCE` requires its normal bundled `bin/promptdeck.mjs`. `EDITOR` is explicitly assigned to the committed Node script, `VISUAL` is cleared, and an owned temporary directory is supplied as `TMPDIR`. No actual user editor or editor configuration is used. The runner records script initial/changed bytes, readiness, original/competing CLI receipts, file hashes, exact saved owner records, subsequent print output, mode and post-exit draft/directory presence. The existing Node shell-argument deprecation message appeared before normal CLI feedback in all three editor receipts; no operation depended on suppressing it.

First run completed all three cases without an observer repair or retry. Every owned editor temporary directory was empty after its CLI operation. All subprocesses and synthetic libraries/control files were closed and removed afterward. No UI, browser, desktop host, keyboard, mouse, focus, clipboard, product source, ledger or push occurred. Actual failure frequency, human recoverability from an external editor buffer, parse-error recovery, first-use write failures and cancellation are open controls for a later fixed experiment.
