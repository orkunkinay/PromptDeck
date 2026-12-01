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
