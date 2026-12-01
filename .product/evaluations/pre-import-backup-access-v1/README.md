# Pre-import backup access v1

Seven fixed synthetic actual-manager journeys; preregistered before implementation. Browser baseline awaits the exact coordinated 033 build. No browser was launched while preparing this suite, and no result is claimed yet. Existing discovery and 007 baseline remain unchanged.

```sh
node .product/evaluations/pre-import-backup-access-v1/run.mjs /absolute/isolated/dist FULL_REVISION /tmp/pre-import-access.json
```

The runner uses a disposable extension profile, synthetic A/B records with history, metadata and different settings, actual file upload/preview/Replace confirmation, and Chromium download events. It captures downloaded bytes/filenames/hashes and saved data. Storage setup and observation use captured original API functions; the product's own reads are counted separately. Startup presence checks must not fetch the backup payload, including through wildcard storage gets. Availability may use the standard `getBytesInUse(key)` or an equivalent payload-free query. Payload validation happens only at explicit download activation.

The removed-key control holds one actual action's storage get before dispatch, removes the key through the captured native API, then releases the read. This is a labeled injected race, not a claim about native storage failure. A separate preflight validates held callback and Promise storage reads against native responses. Malformed variants include invalid JSON, non-string and a JSON object with an invalid backup envelope. They must not be repaired, deleted or downloaded. The valid noncanonical control prepends 256 KiB of whitespace and appends CRLF to the original valid string; a fresh manager startup must avoid fetching it, and explicit activation must preserve its exact bytes. This is an API-transfer observation, not a wall-time or memory benchmark.

Recovery uses only the ordinary import route: cancel first, then explicitly choose Replace and enter REPLACE. Current B remains intact until acknowledgement; recovery retains B as the next one-slot copy. The cross-tab/stale case confirms availability updates and the existing semantics where an attempted stale import may replace the snapshot before rejecting replacement. This suite does not redefine that policy or promise that a safety copy always precedes a successful import.

All cases are correctness observations, not benchmarks of speed, discoverability, satisfaction, screen-reader behavior or real-user adoption. No clipboard, user profile, external data, direct restoration or new storage writes belong to the proposed product action. Product management owns design, acceptance and the ledger.

## Feedback-location observer correction

[First candidate observation](candidate-first-observation.json), exact `3d5526643852529ab5f46df80e0e8ae342bf0c8e`, reports **5/7**. Malformed/removed copies create no file and do not mutate data, but the driver looks only inside `.pd-sidebar` for feedback. The existing 031 export-feedback pattern and this candidate render the actual viewport alert in the manager's main pane. Missing sidebar text is not evidence that an alert was absent.

The corrected observer reads the visible `role=alert` describing the pre-import copy, records its exact text/bounds/viewport and requires those bounds to remain within the viewport. It does not change import, storage, download or application behavior. Seven scenarios and their goals remain fixed, and the original preregistration/scenario bytes and 5/7 raw result remain unchanged. Both exact old `606b68d` and new `3d55266` builds must be replayed with this same corrected driver before concluding whether the errors are merely an observer mismatch or a product regression.

## Exact paired replay

[Corrected baseline](baseline-alert-observer.json), `606b68d74ec535b1ae6c16fc2f86ea55bbb2dcc1`: **1/7**, with every check identical to the original baseline. [Corrected candidate](candidate-alert-observer.json), `3d5526643852529ab5f46df80e0e8ae342bf0c8e`: **7/7** using the same runner and unchanged scenarios. The previous two failures were feedback-location observer errors; no actual regression was observed in these seven journeys.

All three malformed variants and the removed-during-read case show the actual visible pre-import alert within the recorded 1280×900 viewport, create no file and preserve saved data. The copy itself remains unchanged for malformed values and absent for a removed value. Native download, original-byte preservation including the valid 256 KiB whitespace control, ordinary current B export, explicit recovery confirmation, 390px keyboard route, cross-tab presence and existing stale-attempt/one-slot behavior all pass. Storage hold callback/Promise preflight passes both forms. No startup payload read is recorded for absent or existing-copy startup, or for cross-tab availability updates.

Runner SHA-256 `a34506abd82a934c5e93d4e0c14bd8238d4acd2a157712b2a8fa56096ace20e8`; unchanged scenarios `db94233225b2f19c510e6248ecc83e8f4d75b78ab0c3cf3bbef92841c2e7ebb1`. Exact raw/artifact hashes and bounds accompany results. These follow-up paired runs used two disposable profiles, both closed and removed. No product edits, heavy gates, system clipboard or user data were involved. Independent review and final acceptance remain separate.
