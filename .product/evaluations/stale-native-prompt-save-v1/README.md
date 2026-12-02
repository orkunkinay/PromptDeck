# Native stale prompt Save v1

Nine fixed synthetic journeys for [043](../../experiments/043-stale-native-prompt-save.md), frozen before product implementation. A built tracked archive must include the packaged CLI and native extension. The first baseline waits for accepted 042.

```sh
node .product/evaluations/stale-native-prompt-save-v1/run.mjs SOURCE FULL_REVISION OUTPUT_JSON [VSCODE_EXECUTABLE]
```

The driver starts a separate native VS Code host with a short temporary user-data path, isolated extension and two synthetic local libraries for each scenario. It waits for actual native editor text, dirty state and selection before running the external operation. Actual packaged CLI operations exit successfully before native Save begins. The native Save uses `workbench.action.files.save`. Native feedback, exact document state and both complete saved files are observed before and after. No concurrent writer, timing estimate or real-user frequency is inferred.

The three stale edit journeys cover a later versioned CLI edit, a later minor CLI edit followed by an incidental `workspace.fs.readFile`, and a stale attempt followed by explicit revert/close/reopen and a fresh native edit. Each stale attempt must preserve both files byte for byte, leave the exact dirty document and selection intact, explain the conflict, invoke the provider once and commit zero library replacements. The incidental read must show latest CLI text while the native editor remains dirty with its older draft. Recovery must explicitly close the old document, display the latest saved body on reopen and permit a fresh native Save against the latest default version.

Positive controls exercise two ordinary native minor Saves, real native New followed by its second Save, and an authoring Save after usage-only and unrelated-record changes. The usage setup invokes the actual public `PromptLibrary.recordUsage` method through a small exact-source child-process bundle. The unrelated edit uses the packaged CLI. It avoids clipboard side effects while testing the normal usage representation. The second library must stay exact throughout.

The deletion journey removes the same record through the actual CLI before old-document Save. The path-change journey updates `promptdeck.libraryPath` through the native configuration API in the isolated host to a second real library that has the same command and distinct text. Both stale attempts must preserve exact files and keep the old draft dirty. A separately named direct filesystem control calls `workspace.fs.readFile` and `workspace.fs.writeFile` without opening a native text document. That explicit caller retains existing minor-write semantics and saves the exact authored metadata/body.

Source, fixture and script hashes, full native/CLI receipts, active URI, selection direction via anchor/active positions, versions, complete saved data and actual feedback are retained. Generated-bundle observation wraps feedback without changing it, counts entry into the real provider `writeFile`, and records successful native renames to the two known library files. The observer forwards each rename and records only after success. Lock-file and isolated settings writes are excluded. Clipboard calls are captured and blocked before the OS boundary. Every case requires zero clipboard calls. A scenario passes only when every named predicate passes.

The new-document first Save and repeated ordinary Save controls retain current minor version behavior. Whole file equality is required only when an operation should reject. Usage preservation compares the actual prior usage fields, and unrelated-record preservation compares that complete record. A Save command resolving is recorded separately from a dirty document becoming clean and a real saved replacement.

Native open/read/reload events depend on actual document lifecycle. The incidental read and explicit close/reopen are distinct operations. A baseline that wrongly overwrites a newer record may reopen its own stale text during recovery; the runner retains that failure and still exercises a new authored Save rather than assuming the correct CLI text remained. Any observer failure writes an incomplete diagnostic with completed scenarios. It cannot produce a complete score.

All profiles, native processes and temporary libraries close in `finally`. No user settings/profile, OS clipboard, backend or source migration is involved. This version measures correctness on the installed native editor version. Touch input, screen readers, other clients, human recovery choices and performance remain unmeasured. Independent same-timestamp/equal-length challenges and original 020/022/040 controls remain separate regression evidence.

## Baseline and supplemental recovery audit

The first actual native run on accepted 042 source `9bc0312e0128566a2319d87b78941deec9817587` completed **4/9** journeys. [Full baseline](baseline.json) preserves all exact data and predicates. Ordinary repeated Save, usage with an unrelated edit, native New with its second Save, and the direct filesystem caller pass. The stale versioned/minor/incidental-read, explicit recovery, deletion and library-path protections fail. Each CLI operation completed before native Save. All nine hosts exited 0 and all profiles were removed. There was no observer repair or retry.

The fixed and independent lanes briefly ran separate isolated native correctness hosts at the same time after a coordinator-message timing overlap. They used separate profiles, files and feedback logs. Neither has a timing or resource claim, and the fixed run recorded no observer error. Both lanes reported closure before a candidate slot could begin.

The fixed recovery predicate already requires reopened latest text and successful fresh Save with the correct default version. A source audit additionally identified that the raw metadata/history were captured without separate booleans for preserving them on that fresh Save. The [supplemental audit](recovery-audit.mjs) was frozen after baseline and before candidate inspection. It compares reopened/final metadata to the actual acknowledged CLI state and checks exact history with only the default body changed. Its [baseline result](baseline-recovery-audit.json) is kept separately. It changes no original predicate, scenario or score.

```sh
node .product/evaluations/stale-native-prompt-save-v1/recovery-audit.mjs RAW_JSON OUTPUT_JSON
```

## Explicit reload observer v2

The original candidate run is retained as [8/9, 82/83](candidate-first.json). Its only failed predicate requires `originalClosed === true`. The actual native revert/close action instead retained the document object while loading the complete latest CLI text cleanly, advancing its version from 2 to 3. The fresh edit then saved exactly against v2 with only one committed mutation, and the separate recovery audit passed 4/4. A native working copy can reload without its object becoming closed.

The registered experiment permits a successful explicit reload **or** close and reopen. The versioned targeted observer retains the actual revert/close action and records its start/completion, while checking exact loaded document URI, clean state and the complete latest representation from the real serializer. It records `originalClosed` separately. All original saved-data, dirty-state, selection, feedback, attempt and mutation predicates remain. Both exact baseline and candidate must run this one recovery scenario. Original full-suite results are immutable, and the targeted result is reported separately.

```sh
node .product/evaluations/stale-native-prompt-save-v1/run-reload-aware.mjs SOURCE FULL_REVISION OUTPUT_JSON
```

The serializer is bundled from the selected exact source solely to compare the observed native document text. The targeted replay neither modifies provider behavior nor manufactures native lifecycle events. It is a correction to document-object observation, with a stricter complete-text comparison in place of the original body substring.

## Revised candidate

Exact revised source `f6a6640507e70257f2bd026d1a870adaddafac3c` completed the unchanged [full suite](candidate-revised.json) at **8/9, 82/83 checks**. Its only failed original predicate remains `originalClosed`. All stale data, dirty draft, selection, feedback, deletion, path and positive compatibility checks pass. The separately frozen [explicit reload replay](candidate-revised-reload-aware.json) passes **1/1 and 12/12 checks**, compared with baseline **0/1**. It verifies the actual completed reload action, full latest native text and correct fresh Save. The [two](candidate-revised-recovery-audit.json) [metadata audits](candidate-revised-reload-metadata.json) each pass **4/4**.

The [provenance](candidate-revised-provenance.json) retains both denominators and exact native/CLI artifacts. All ten hosts exited 0 and all profiles were removed. These runs were sequential within one exclusive native slot and completed without observer repair or retry. The earlier candidate and baseline remain immutable. The direct filesystem compatibility control still passes with no open native text document.

## Final compatibility revision

Exact final source `aaf4d80df0ec900bd4b2a53672232c9faf43d5d6` restores the existing virtual-read fallback and removes unused tracking fields. The unchanged [original fixed run](final-fixed.json) remains **8/9, 82/83 checks**, with only the previously recorded object-closure predicate failing. The [frozen explicit reload replay](final-reload-aware.json) passes **1/1, 12/12**, and [both](final-fixed-metadata.json) [metadata audits](final-reload-metadata.json) pass **4/4**. All stale-save and positive compatibility behavior is preserved on this exact final bundle.

[Final provenance](final-provenance.json) records source, actual native and packaged CLI hashes, scripts and raw data. The provided audited native SHA-256 matched exactly. All ten hosts exited 0 and profiles were removed. The native sequence completed in its exclusive slot with no observer changes or retries. The original and prior revised candidate data remain available.
