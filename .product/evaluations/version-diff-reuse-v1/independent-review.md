# Independent correctness review

Recommendation: **accept correctness scope** for `ae4a8b3b8195cc9c529ddeb52cc61b80e94f3ed3`, conditional on product management's separate timing and integrated gates. This review measures no CPU or user-path duration and supplies no efficacy claim.

Exact native-extension archives: baseline 72b6759 at `/tmp/promptdeck-031-final-4LPqih/dist`, candidate ae4a8b3 at `/tmp/promptdeck-032-integrated-girYgz/dist`. Both pass 12/12 checks in fresh disposable profiles. Every complete row hash matches across builds. [Provenance](independent-provenance.json), [baseline](independent-baseline.json), [candidate](independent-candidate.json).

The fixtures and hand-specified type/text/order expectations preceded candidate evaluation. Repeated-line replacement and tie cases use explicit expected rows, not the candidate algorithm as an oracle. Checks exercise both selector directions, switching prompt/reset, same-ID left content mutation through the runtime, actual second-tab right minor Save without new version IDs, unchanged dirty editor fields across label/usage refresh, and local default/restore/delete/nondefault/current-default history operations. Intentional content changes retain unrelated title/note. These are small correctness fixtures, not the 3000-line timing fixture or evidence for large-library speed.

Source inspection confirms a single useMemo keyed by both actual content strings. Version IDs, label, timestamp and prompt object identity are not cache keys. No diff algorithm change occurs. The separate activity observer wraps the existing function from its real versionService source, delegates to that function and records its returned full DOM rows; it does not substitute a fake diff. Its count evidence is supporting mechanism, not native performance measurement.

## Observation correction

The first run reports 10/12 for both builds. All settled comparison rows already matched expected values, but default/restore draft details were read before React effects completed. That mixed two observation moments. The corrected runner adds the same two-animation-frame settling boundary before reading those details, preserving every fixture and expected outcome. Both builds then pass 12/12. Original script and first raw results remain in `independent-first-run.mjs`, `independent-baseline-first.json` and `independent-candidate-first.json`. This was an observer error, not a candidate-only regression or a relaxed product criterion. No timing outcome was repeated or selected by this reviewer.

## Reproduction and limits

From repository root:

```sh
node .product/evaluations/version-diff-reuse-v1/independent-run.mjs DIST /tmp/independent-result.json REVISION
```

Uses existing playwright-core and installed Chromium; no dependency or OS clipboard changes. Each browser/profile closes in finally. No launches occurred during the reserved timing slot. All independent workloads finished before this evidence commit. This synthetic evidence does not establish user frequency, satisfaction, screen-reader behavior or task speed. The full old comparison guards and timing acceptance remain the coordinator's separate responsibility.
