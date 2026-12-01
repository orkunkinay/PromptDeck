# Backup access v2

This synthetic Chromium probe exercises the manager's existing export/import workflow at 1,280, 901, 900 and 640 pixels wide, with an 800-pixel height. Build the selected source in an isolated checkout, then supply its unpacked extension directory.

```sh
node .product/evaluations/backup-access-v2/run.mjs /path/to/dist /tmp/backup-access-result.json
```

The runner creates and removes a fresh browser profile. It enables file chooser interception before navigation so keyboard activation cannot race Playwright's asynchronous event subscription. At narrow widths it activates the Workspace & backups disclosure using Enter. It then measures forward and reverse Tab focus, Enter and Space file chooser activation, invalid-file feedback, no data changes on error/cancel, the same filename after preview cancellation, safe merge, replace confirmation, overflow and editor visibility. Export supplies a synthetic backup that adds one synthetic prompt per width.

The earlier [v1 baseline](../backup-access-v1/baseline.json) records absent narrow controls and skipped keyboard import. V2 adds the new disclosure journey and import retry coverage. These results describe automation in isolated Chromium. Native picker presentation, human discovery and screen-reader announcements need separate evaluation. The preview dialog's own focus management is outside this access experiment.
