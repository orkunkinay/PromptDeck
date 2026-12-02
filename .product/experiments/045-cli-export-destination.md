# 045. Preserve the active file library during CLI export

Accepted. The tested guard is integrated in `ee101f6689e606880dc56b4ca360210324e99e23`.

## Evidence and hypothesis

The packaged CLI wrote a backup to the active library path, exited successfully and acknowledged export. The active file then had the backup envelope, so normal print and list failed. Ordinary replace import from a separate safe backup also failed against that path. The exported envelope still held the original prompt text and version history. A separate capture, export, fresh import and reuse control preserved exact authored text, two versions, settings and effective alias reuse. [Discovery](../evaluations/cli-export-destination-discovery-v1/)

Reject a filesystem destination that is the active library or resolves to the same file before export reads or writes either path. Give the caller a clear next action and leave the library immediately reusable. Preserve output to a regular separate backup path and stdout. People maintaining or moving local file libraries are affected. The observed consequence is loss of access through the usual workflow, and frequency is unknown.

## Challenge

Comparing raw argument strings misses relative spellings, symlinked paths and hard links. Comparing only bytes could reject an ordinary distinct backup. Resolve the configured library once using the current precedence, then compare filesystem identity when both paths exist and compare the effective destination before first-use initialization. Avoid requiring confirmation or an empty destination for every regular export. SQLite's backup documentation separates the source from the output and its VACUUM INTO mode protects the original file with stricter rules for an existing output. PromptDeck's existing overwrite behavior for a separate backup is part of the comparison. [SQLite backup API](https://www.sqlite.org/c3ref/backup_finish.html) [SQLite VACUUM INTO](https://www.sqlite.org/lang_vacuum.html#vacuum_with_an_into_clause)

## Criteria to freeze before implementation

1. With the built packaged CLI, export to the active library returns a nonzero status with an actionable message and no success acknowledgement. The complete source bytes and directory entries are preserved, and immediate print and list still work. Exercise exact absolute, relative, configured environment, symlink and hard-link routes using real local paths. The independent suite covers distinct resolution and configuration cases.
2. Reject an exact active destination before first-use initialization. The requested file remains absent. Rejection does not remove or rewrite a path alias.
3. Ordinary file export still produces importable backup bytes. An unrelated location with the same file name and an existing distinct backup remain valid destinations. Test the implicit and explicit stdout routes and exact captured reuse after importing a valid backup into a fresh library.
4. Run unit/type, CLI packaging and headless regression checks on exact tracked builds. Compare independent and fixed outcomes with their committed baselines. This experiment covers the packaged CLI's explicit file destination on an ordinary local filesystem. VS Code has a similar source path and its evaluation can use a separate experiment. Shell redirection and overlapping external path retargeting are beyond these fixtures. No testing uses native windows, input devices, a user library or the system clipboard.

## Revision after independent testing

The first candidate passed all fixed cases and the eight original independent comparisons. It rejected a legitimate raw destination when `..` followed a directory symlink. The accepted baseline completes that export at a genuinely different location. A separate local primitive check confirmed that Node's JavaScript `realpathSync` normalized the spelling before traversing the symlink. Use the native operation for filesystem resolution and rerun the original and supplemental checks unchanged. Keep the earlier failure in the record. [Node filesystem API](https://nodejs.org/api/fs.html#fsrealpathsyncnativepath-options)

## Decision and learning

The revised CLI went from **4/11 to 11/11** in the fixed suite and from **2/8 to 8/8** in the original independent suite. The physical-path supplement went from **1/2 to 2/2**. The active file remains readable with exact bytes across all tested rejected destinations. Ordinary overwrites, stdout and reuse after importing a separate backup pass. No observer changed during either revised run. [Fixed final](../evaluations/cli-export-destination-v1/final.json) [Independent review](../evaluations/cli-export-destination-v1/independent-review.md)

The integrated source matches the evaluated product tree and an independent build matched the packaged CLI byte for byte. Typecheck, **246** unit tests, **12** headless Chromium smoke tests, package validation and **17/17** file-ownership cases passed. Eight optional IndexedDB tests were skipped. The established versioned retrieval suite still misses its body-memory case. Tests used disposable data and did not open desktop windows or use input devices. [Integrated verification](../evaluations/cli-export-destination-v1/integrated-verification.json)

The registered policy rejects output aliases of the configured active file and preserves the existing overwrite behavior for separate backups. Filesystem behavior beyond the tested local setup, a shell that opens the output before invoking PromptDeck, and external path retargeting remain outside this result. A file-path test needs both aliases of one file and similar spellings that reach separate files. Keep the native export path as a separate opportunity with its own verification.
