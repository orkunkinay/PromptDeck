# Saved export discovery

Actual Chromium downloads at source `10cc103d66902d94965ef51d0ce76d9d22e9d6b5`.
The probe uses an isolated extension profile, a synthetic two-version prompt
and download events from the manager. It compares the downloaded prompt to
the worker's saved record. It never writes to the user's library or clipboard.

```sh
node .product/evaluations/saved-export-discovery-v1/run.mjs /absolute/isolated/dist FULL_REVISION /tmp/saved-export.json
```

The clean export preserves saved `v1` and `v2`, with `v2` default in JSON and
Markdown. Changing a draft title, version label and default leaves the worker
record intact. The next JSON export nevertheless includes the draft version
label and default, and Markdown uses the `v1` body. After deleting `v2` from
the pending rail draft, the worker still lists both saved versions. The JSON
download has only `v1`. A backup of that local state would omit a saved version.

The manager describes backups as saved text and settings. Reading a local
editor overlay for export does not satisfy that contract. These are synthetic
file content observations. User frequency and import outcomes are unmeasured.
