# First-use import preview v1

Frozen CLI-only procedure for [047](../../experiments/047-read-only-import-preview.md). Seven groups cover missing text preview and repeat, a configured first-use JSON path, an existing exact library, corrupt existing data, malformed incoming backup, deliberate first-use apply and the public core's explicit seedless policy. Preparation performs syntax checks only. Baseline launch waits for coordinator confirmation of accepted 046.

```sh
node .product/evaluations/cli-import-preview-v1/run.mjs SOURCE FULL_REVISION /tmp/import-preview.json
```

The synthetic valid backup contains one identical seed, one compatible seed with an extra v2, one metadata-conflicting seed with an explicitly older update time, and one new authored prompt. Against normal seeded first use, the expected categories are one new, one unchanged, one version merge and one conflict, with five incoming versions. A separate deliberate merge-safe import must acknowledge those categories, keep all five seed identities plus the new row, retain unchanged/conflicting seed authoring, preserve the merged original version, and print both new and merged bodies exactly. Generated seed timestamps are compared as valid initialization details outside stable authoring equality.

The configured JSON case uses a missing `PROMPTDECK_HOME` and selected replace strategy, verifying that mode and category output remain truthful. Preview repeats must preserve the original filesystem tree and equivalent text output. Existing good data is compared by exact file hash and directory entries. Corrupt saved JSON and a malformed backup must return an error without writing or falling back to seeded state. Every missing-path observation includes absence of parents, file and ownership namespace through exact recursive tree comparison.

`seed:false` is exercised through a separately compiled controlled driver importing the selected tracked core. It calls real `planImport` twice and then deliberate `importBackup`, recording exact existence and categories. All four incoming prompts are new in that mode; the preview must remain observational, then intentional apply must save them. This is not a CLI flag or native host test. The established held-writer/read-only gate remains the unchanged 040 evaluation and need not be duplicated here.

The runner invokes actual packaged CLI commands and real disposable files. Existing esbuild is only used for the explicit seedless core driver. It records package, source, observer, scenario and fixture hashes, exact stdout/status, directory trees and stored prompt payloads. All subprocesses and temporary assets close in `finally`. Partial observer errors are retained. No browser, UI, keyboard, mouse, window focus, clipboard, product code, ledger update or push occurs. Native editor behavior, readonly filesystem permissions, user frequency and performance remain outside this fixed contract.
