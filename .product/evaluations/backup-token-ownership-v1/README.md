# Backup command ownership

Build the tracked CLI with `npm run build:cli`, then run
`node .product/evaluations/backup-token-ownership-v1/run.mjs bin/promptdeck.mjs <source-revision>`.
The probe uses disposable file libraries and neither reads a personal library
nor writes to the clipboard. Each case checks preview, dry-run nonmutation, skip
count, persisted identities and the body printed for the contested token.

The original build passed five of twelve scenarios. Aliases and commands taken
from another prompt's local command namespace are the experimental boundary.
The control covers a normal primary command update and the existing authoring
collision check. [Baseline](baseline.json)

For the browser manager run
`node .product/evaluations/backup-token-ownership-v1/browser.mjs <extension-dist> <source-revision>`.
This imports a synthetic collision with a seed alias through the preview, chooses
each merge mode and reloads to check persisted token ownership. The browser
baseline created two owners in both modes.

[CLI candidate](candidate.json) · [Browser baseline](browser-baseline.json) · [Browser candidate](browser-candidate.json)

A separate descriptive planning probe alternates two warmups and seven recorded
samples per implementation. Bundle each revision's
`src/shared/backup/importPlan.ts` through the existing esbuild binary with
`--bundle --platform=node --format=esm`, then pass the output modules and
revision IDs to `planner-cost.mjs <baseline.mjs> <candidate.mjs> <baseline-revision> <candidate-revision>`.
The fixed mix is half unchanged records and half distinct additions. It
measures only planner work and excludes import preview rendering and persistence.
[Planner samples](planner-cost.json)

Run `node independent.mjs <built-source-root> <output-json>` from the repository,
using the script's full path. It compares raw planning with packaged CLI
application and exact resolution. Run `independent-browser.mjs <extension-dist> <output-json>`
likewise for the separate Chromium scenarios. [Independent baseline](independent-baseline.json) ·
[Independent candidate](independent-candidate.json) · [Independent browser](independent-browser.json)
