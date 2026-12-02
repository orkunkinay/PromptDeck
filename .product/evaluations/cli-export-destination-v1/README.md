# CLI export destination ownership v1

Frozen packaged-CLI procedure following the [export self-target discovery](../cli-export-destination-discovery-v1/). Eleven cases cover supported local path identities and positive export compatibility. Preparation runs syntax checks only. Baseline and candidate launches require coordinator clearance against the chosen exact tracked archives.

```sh
node .product/evaluations/cli-export-destination-v1/run.mjs SOURCE FULL_REVISION /tmp/export-destination.json
```

`SOURCE` must contain its normally built `bin/promptdeck.mjs`. The runner uses only Node built-ins and actual subprocesses. It creates a synthetic active library through normal CLI add/edit with an alias and two versions, then copies those initial bytes into each isolated case. It never opens a user library or uses UI, keyboard, mouse, focus, clipboard, browser or native editor tools.

Rejected cases cover the exact active filename, ordinary `./library.json`, configuration through both `PROMPTDECK_LIBRARY` and `PROMPTDECK_HOME`, a symlink whose target is the active library, and a hardlink with the same underlying device/inode. Each must return nonzero with an actionable destination/library message, omit export success feedback, preserve full source bytes and relevant identity/link metadata, then allow exact alias print and list. The first-use identical destination begins absent and must remain absent without seed or ownership artifacts. The check does not rely on a particular implementation class or message string.

Positive controls export to a different directory with the same basename, overwrite an ordinary existing backup, and use dash/default stdout. Successful output must be a valid backup with exact saved prompts/settings, leave active source bytes intact, import into a fresh file and reproduce the exact default body through its alias. Default/dash stdout must retain one LF and create no output file. Import's established fallback normalizes an absent `useCount` using the previous usage count; that explicit normalization is accounted for while authored fields and two-version history stay exact.

The platform's actual symlink and hardlink setup is verified before the export operation. Unsupported creation errors are reported separately with platform/code and excluded from the supported denominator. Unexpected setup or observer errors retain a partial result. Link snapshots record lstat identity, mode, link count, size and symlink destination plus the resolved device/inode. Access timestamps are excluded because successful read controls can update them. No final-symlink behavior is inferred from path spelling alone.

All directly spawned children and synthetic files are closed and removed in `finally`. Source, package, observer, scenario and initial-library hashes identify the comparison. The exact `9bc0312` accepted source is the planned baseline, with its normal packaged CLI. Broader filesystems, network paths, concurrent exports, native save dialogs and external writers remain separate evidence boundaries. No product implementation, ledger update or push is part of preparing this suite.
