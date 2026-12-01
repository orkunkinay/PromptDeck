# Guarded editor Save v1

Synthetic actual Chromium extension baseline at `29efd16f40b51f52bdd03ce8665842d398f24444`. Uses a fresh temporary profile and synthetic library; no user profile or data. A callback-aware page-local runtime shim holds the first manager's Save before delivery. The second manager saves normally through its UI. The first request is then released. This is controlled transport delay, not observed network latency.

`baseline-delayed-save.json` preserves the successful research run unchanged. Its `passed: false` marks the unsafe baseline observation, not an infrastructure failure. Remote v2 contained `Remote latest body {{subject}}`; after delayed Save, the same v2 ID contained `Delayed local body {{subject}}`. The original remote v2 was absent.

Run the fixed outcome probe against an isolated tracked-source production build:

```sh
node .product/evaluations/guarded-editor-save-v1/delayed-save.mjs /absolute/isolated/dist /tmp/guarded-save-results /absolute/repository
```

Requires the repository's existing playwright-core and installed Chromium. The probe removes its temporary profile on exit. It observes exact persisted record equality and visible stale feedback after release. It does not mutate OS clipboard. Automation timing is not human task time. The baseline artifact's `/tmp` build location is historical provenance, not a required path.

The preregistration fixes additional atomic, same-timestamp, usage, ordinary-save, rail and uncertain-transport criteria. The delayed browser probe alone is insufficient for acceptance. Draft preservation on genuine external refresh remains a separate experiment. No adoption, satisfaction, screen-reader or native-paste claim is supported.

## Accepted results

Final source `17b999a12f532c427292125dc98c71478aa0460a`; first implementation `96531fb`. `first-delayed-save.json` retains the first candidate's successful data guard. Its misleading green error styling was found in review and corrected before acceptance.

- `final-delayed-save.json`: fixed stale write 1/1, exact remote record equality.
- `final-manager-positive.json`: actual normal/acknowledged Save and four rail operations, 6/6. Reproduce with `manager-positive.mjs <dist> <output> [repo]`.
- `final-passive-controls.json`: unchanged existing passive suite, 10/10 observations including the known genuine-edit draft replacement boundary. Run the existing `browser-journeys-v1/draft-refresh-holdouts.mjs` for reproduction.
- `independent-baseline.json` and `independent-atomic-final.json`: independent 3/8 to 8/8, plus zero invalidation events for three rejected requests.
- `independent-extra-final.json`: four additional manager/transport controls, including one durable commit with a lost reply and one request, and red styling for stale/uncertain outcomes.
- `independent-delayed-final.json`: unchanged fixed delayed scenario 1/1.

Independent scripts run from repository root with `<isolated-dist> <output-json>`. `independent-atomic.mjs` and `independent-extra.mjs` create and clean fresh profiles. They use only synthetic extension state; no OS clipboard or user profile. Raw JSON retains historical temporary paths for provenance.

`verification.json` records exact integrated gates supplied by the coordinating verification run. Those gates cover 217 passing unit tests, six optional skips, 12 Chromium smoke tests, browser and CLI build/package/typecheck, and frozen search 9/10, CLI 4/4, browser 6/6. No benchmark threshold changed.
