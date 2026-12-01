# Guarded editor Save v1

Synthetic actual Chromium extension baseline at `29efd16f40b51f52bdd03ce8665842d398f24444`. Uses a fresh temporary profile and synthetic library; no user profile or data. A callback-aware page-local runtime shim holds the first manager's Save before delivery. The second manager saves normally through its UI. The first request is then released. This is controlled transport delay, not observed network latency.

`baseline-delayed-save.json` preserves the successful research run unchanged. Its `passed: false` marks the unsafe baseline observation, not an infrastructure failure. Remote v2 contained `Remote latest body {{subject}}`; after delayed Save, the same v2 ID contained `Delayed local body {{subject}}`. The original remote v2 was absent.

Run the fixed outcome probe against an isolated tracked-source production build:

```sh
node .product/evaluations/guarded-editor-save-v1/delayed-save.mjs /absolute/isolated/dist /tmp/guarded-save-results /absolute/repository
```

Requires the repository's existing playwright-core and installed Chromium. The probe removes its temporary profile on exit. It observes exact persisted record equality and visible stale feedback after release. It does not mutate OS clipboard. Automation timing is not human task time. The baseline artifact's `/tmp` build location is historical provenance, not a required path.

The preregistration fixes additional atomic, same-timestamp, usage, ordinary-save, rail and uncertain-transport criteria. The delayed browser probe alone is insufficient for acceptance. Draft preservation on genuine external refresh remains a separate experiment. No adoption, satisfaction, screen-reader or native-paste claim is supported.
