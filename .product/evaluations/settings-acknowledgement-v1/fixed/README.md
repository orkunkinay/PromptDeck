# Fixed uncertain settings acknowledgement v1

Prepared before O74 candidate inspection under preregistration1e3fd09. Four acceptance cases reuse the two existing discovery observers unchanged; no additional browser trial or copied runner was needed to freeze the scoring.

| Observer | SHA-256 | Cases |
| --- | --- | --- |
| ../../settings-acknowledgement-discovery-v1/run.mjs | `dbaa56a03853bc3613d473a395d45a5eb67b2dc5616b54c0f637641d2c84e82d` | Lost real-write reply, no-dispatch rejection, ordinary success |
| ../../settings-acknowledgement-discovery-v1/external-theme.mjs | `32f6a0e0045a05045a73f7f8b81bea4105a6c1c5cb48419e6a28c63d86bbc531` | Lost reply followed by actual external trigger and local Theme-only save |

From repository root:

```sh
node .product/evaluations/settings-acknowledgement-discovery-v1/run.mjs EXACT_SOURCE_ROOT EXACT_REVISION NEW_MAIN_RAW
node .product/evaluations/settings-acknowledgement-discovery-v1/external-theme.mjs EXACT_SOURCE_ROOT EXACT_REVISION NEW_FOLLOWUP_RAW
node .product/evaluations/settings-acknowledgement-v1/fixed/score.mjs NEW_MAIN_RAW NEW_FOLLOWUP_RAW NEW_SCORE
```

Lost acknowledgements are synthesized only after actual successful background replies and durable writes. Held genuine storage notifications are restored for normal source refresh; no settings read is fabricated. No-dispatch failure explicitly has no real write or notification. Ordinary success remains distinct. Scoring requires exact saved/durable values, correct visible authored trigger and confirmed cue, retirement of false alerts after confirmation, no automatically resumed SETTINGS_SAVE, and unchanged guard/error controls. The follow-up requires that actual external:: remains visible/durable through a user edit only to Theme, and that its real subsequent save retains:: rather than replaying!?. Each user action's one SETTINGS_SAVE is counted, but no SETTINGS_GET count, read mechanism, error copy or response-latency target is prescribed.

[Baseline score](baseline-score.json) reuses original accepted O72 observations, source90155f353d631751aa53f57d2d2a38c32c5fee1d/options SHA `a6fefbd3a191a289203b307283c0dd6ed32ac8b9d1230b34e9de5260fe66a0be`. Baseline2/4 cases,30/37 predicates: no-dispatch and ordinary controls pass; the lost-write alert and external-update replay cases fail. Raw byte hashes are recorded in the score and originals remain in the discovery directory. Exact accepted O73 browser bytes must be confirmed before reusing this baseline for an O74 comparison; otherwise run the unchanged observers on that exact comparator. No candidate has been inspected or run in preparing this suite.

The inherited observers include ordinary two-frame/150ms settling but measure no latency. If a candidate exposes pending work at capture, preserve its first raw and diagnose observer completion before claiming a behavioral failure; do not select a favorable retry. The purpose is settled value/intent correctness, not a required response deadline. Independent pending-confirmation, newer deliberate edit and failed-read cases remain separate, as do O71 regressions. Source interfaces and a real owned MV3 store are exercised; the local response-delivery fault is synthetic. No real clipboard, OS input/focus, visible app, private profile or external service is involved. All original headless resources were closed; this freeze ran only offline scoring/syntax checks.

## Exact O73 first baseline

The unchanged observers ran once on accepted O73 `03ca924a97a0ea241b849c0868029685fc21cf33`, options SHA `14eb1adce8dea195170c7abbbfc94cd67eeb498eb64b77adda3d407d4370f14b`. [Main raw](baseline-073-first-main.json), [follow-up raw](baseline-073-first-followup.json) and [first score](baseline-073-first-score.json) preserve the first attempt:2/4 cases,29/37 predicates.

No-dispatch and ordinary cases pass. Lost-write storage is durably!? and the false alert persists. The real external:: edit and subsequent Theme-only stale!? overwrite recur. However, the inherited150ms after-notification snapshots in both observers still show the old;; cue, unlike the older O72 discovery. Later real:: refresh does arrive in the follow-up. No page errors, clipboard calls, guard faults or observer exceptions occur, and both owned profiles/browser contexts are closed/removed.

The one extra failed confirmedCue predicate is therefore an unsettled observation, not a registered latency regression or evidence that normal confirmation never works. This first result must remain intact. A completion-aware observer correction, separately recorded and paired against the same comparator before candidate execution, is necessary before treating that point as settled recovery. No correction or rerun is included in this first-baseline record. The original O72 raw and2/4,30/37 score remain unchanged.

## Frozen completion calibration before candidate

The first exact O73 raw remains unchanged. Calibrated copies run-calibrated.mjs and external-theme-calibrated.mjs add a pass-through observer for genuine manager SETTINGS_GET replies. After restoring real queued notifications, they wait for at least one subsequently delivered manager read, regardless of its success/value, then take two animation frames. No-dispatch with zero queued callbacks waits no invented refresh. This replaces the inherited150ms sleep; requests/responses and delivered-read receipts are retained. No read is fabricated, no exact GET count imposed, no success value awaited and no response latency scored. The existing5-second browser-operation bound remains an observer timeout only. The scorer,37 predicates and all cases stay unchanged. The original discovery runners remain exact. These calibrated copies must be used on both exact O73 baseline and O74 candidate; preserve first raw on any fault before repair.

Calibrated exact O73 baseline ran once after commit4a3b095 and passes2/4,30/37, restoring the expected settled!? cue while retaining false alerts and stale replay failures. Both raw files and score are preserved as baseline-073-calibrated-*.json. Genuine post-release SETTINGS_GET delivery is visible in the raw; no value-dependent observer wait or scorer change occurred. Both profiles closed/removed with no page errors or clipboard calls. This is the paired comparator for the first O74 candidate; the earlier first raw29/37 remains untouched.

## First O74 candidate comparison

Candidate `a53bd177991e2cc769b9700b8a611600b524eeec`, options SHA `8ddbc7b94f435843a08b1bfc585eb5834104a798fbf0135cf7d11f5613c7a197`, passes4/4 cases and37/37 predicates against exact calibrated O73 baseline2/4,30/37. First main/follow-up raw, score and provenance are stored as candidate-first-*.json. Calibrated observers and scorer match the paired baseline byte-for-byte; no repair, favorable retry or criterion change occurred after candidate execution.

Actual successful but failed-response!? is confirmed, its false alert removed, and its draft retired; confirmed cue/input/store agree. No-dispatch rejection preserves authored!? and confirmed;; with actionable uncertainty feedback. Ordinary save remains correct. After actual external:: editing, the original manager now displays:: and Theme-only dark saves preserve durable:: rather than replaying!?. Local save receipts remain one per deliberate edit, with no automatic resumed write. All page-error arrays are empty, guard identities intact and measured clipboard calls zero. Both owned headless profiles closed/removed. Fixed synthetic contract passes; independent newer-generation/read-failure cases and O71 regressions remain separate acceptance requirements.
