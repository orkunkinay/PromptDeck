# Exact settings-only CLI restore comparison

Prepared against O106 preregistration `11b329b`; no runtime authorization is supplied by these files. Execute only after a separate committed release with exact Node, candidate archive/bundle, Git/source and method hashes. Only this CLI directory is authored here. No product build or execution occurred during preparation.

`observe.py RELEASE_JSON NEW_RAW_JSON` deterministically extracts the actual O105 populated and empty downloads from the pinned calibrated raw gzip. It reads the recorded UTF-8 `text`, never the historical external download paths. The empty file stays exactly 432 bytes, SHA256 `3fba50e6d12f9bd6e9c775cae514133cd9fc0ca0fc351f4f73d97f55f6f46cdf`; populated stays 12,324 bytes, SHA256 `325935c48cd176746c9be421a4fffd8d8bd2faef23486c60a8fda1e3dc816082`. The decompressed raw SHA is independently checked. The old complete O80 two-prompt fixture supplies distinct destination settings and full version histories, preserving its source bytes.

One first sequence uses fifteen fresh destination scopes:

1. Exact empty download, explicit merge-update dry-run: valid zero-prompt settings-bearing preview, changed-settings count positive, no bytes/mtime/tree changes.
2. Same exact download, explicit merge-update apply: zero stdout and exact truthful `Settings restored. Current prompts and history were kept.` stderr receipt, complete imported settings, all destination prompts/history and other fields exact; only top-level commit clock may change, within the actual child invocation.
3. Default merge-safe and explicit Replace, each on populated and absent first-use destinations: nonzero, no stdout or false success, merge-update guidance, exact bytes/mtime/tree or continued parent absence.
4. Seven separately labeled transformed negatives: missing/malformed prompt list; missing/null/incomplete settings; invalid remember toggle; legacy object with settings and missing list. Explicit merge-update apply must refuse without any filesystem change.
5. Exact populated download, ordinary explicit merge-update dry-run remains a successful, nonmutating settings-bearing preview.

Negative transformations are synthetic fixtures; they are not represented as browser exports. Applied settings are compared as a full object, not only Trigger. Full before/after data, binary base64/SHA, tree hashes/mtime, exact subprocess args/status/streams and each check remain in raw. Expected refusal and observer/setup failure are separate. First failure stops and retains the actual case. No automatic retry.

Every child uses absolute pinned Node/bundle, ignored stdin, private HOME/TMPDIR and explicit private library path. No editor, browser, native app, clipboard, real library or OS input is used. The reviewed O105 selector reader is copied with one additional shared overall deadline: five seconds per child, 64 KiB per stream, thirty seconds total and one MiB raw output. Timeout/overflow kills its owned new process group and reaps the direct child. Only the newly allocated private root is removed, after all child return codes exist. This is a bounded inspected direct CLI path, not a general detached-descendant supervisor. A raw-cap fault publishes an incomplete hash/size receipt; no favorable result is inferred from it.

Release shape: `runtimeAuthorized:true`, exact forty-character `revision`, `baseRevision` and `freezeRevision`, `node`, `nodeSha256`, `source`, `bundleSha256`, `sourceHashes`, `observerHashes`, `candidateVerificationPath`, `candidateVerificationSha256`. The candidate proof must be `.product/evaluations/settings-only-backup-restore-v1/candidate-verification.json`, committed in the same freeze with `verified:true` and matching revision/baseRevision/source/cliSha256/nodeExecutable/nodeSha256; base ancestry is required. Source hashes cover the actual CLI, core library/file store, backup validator/import plan and settings validator/defaults; archive bytes must equal Git. Method hashes must include `observe.py`, this README, `offline.py`, the O80 fixture and O105 raw gzip, all committed at the named freeze. The coordinator additionally verifies bundle build provenance before release.

`python3 .../offline.py` is a pure source/fixture preflight: no product subprocess, package import, build or network. Actual process/candidate semantics require the separately released first run. This comparison does not claim real-user incidence, browser restore behavior or arbitrary malformed-input coverage.

Required `sourceHashes` keys (each archive byte-equal to the named Git object):

- `src/cli/run.ts`
- `src/cli/args.ts`
- `src/core/library.ts`
- `src/core/fileStore.ts`
- `src/shared/backup/validateBackup.ts`
- `src/shared/backup/migrateBackup.ts`
- `src/shared/backup/importPlan.ts`
- `src/shared/backup/index.ts`
- `src/shared/backup/types.ts`
- `src/shared/settings/validateSettings.ts`
- `src/shared/settings/defaultSettings.ts`

The parent may additionally publish full source-evidence manifest/count hashes; this observer does not claim those larger proofs from this targeted eleven-file comparison.

Prospective pre-runtime oracle correction: generic `Imported` output does not establish settings-only completion. The apply gate requires the exact dedicated receipt, and pure controls reject generic import success and nonempty stdout. The original fourteen lanes and other predicates remain unchanged; one separately labeled legacy-raw apply control is appended.

Prospective raw-preservation control appended as lane fifteen: `legacy-raw-empty-apply` removes the optional top-level `body` from the first O80 prompt and adds an unused authored variable definition. Its full valid default/history remains unchanged. Tracked `src/core/fileStore.ts::normalizePrompt` reads missing body from the default version and runs `ensureVariableDefinitions(content, prompt.variables)`, so this is a readable legacy-compatible representation whose coercion can change authored raw fields. Settings-only apply must preserve its exact raw prompt objects, absent body, unused definition and histories; only complete settings and top-level in-window commit clock may change. No read normalization is used to construct the expected saved prompts. The original fourteen lanes keep the same order and inputs.
