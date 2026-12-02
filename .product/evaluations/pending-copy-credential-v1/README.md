# Fixed pending-copy credential contract v1

Three cases and nine predicates each frozen before O72 candidate inspection, under the separate pending-copy preregistration. Reuses the exact [discovery observer](../pending-copy-credential-discovery-v1/run.mjs), SHA `c245ec3a817e8e8dc7a26b24222281aca65c398a829217140baf89cff9c63c95`; no duplicate browser runner or broadened scenarios.

```sh
node .product/evaluations/pending-copy-credential-discovery-v1/run.mjs EXACT_DIST EXACT_REVISION NEW_RAW_JSON
node .product/evaluations/pending-copy-credential-v1/score.mjs NEW_RAW_JSON NEW_SCORE_JSON
```

Shape is exactly ordinary, pending-password, pending-otp. Actual ready Ask→Copy starts one held owned clipboard.write while the synthetic field is eligible. Then classification changes or stays unchanged, and the local Promise completes. Accept this already-initiated transport; require exactly one owned write and no other clipboard call. Protected completion requires zero instrumented post-transition value getter calls, setter writes, beforeinput/input/change events or usage requests; exact pending text, selection and focus remain. Ordinary control retains exact command cleanup, one setter, the normal event sequence and one usage request. All cases require observed ready eligibility, confirmed classification, owned guard preflight and no page errors.

[Baseline score](baseline-score.json) reuses the exact discovery raw from O70, whose content bytes remain unchanged in O71: content SHA `237c8b4b8a6eb581a74065414472f47b3364bcac60814eade95c53567cdb8b05`, raw SHA `b4bbcafa2f49de22f69201ff35f1519fe1e5bd8b2c797cb1eeabddecbed071ab`. Baseline passes1/3 cases and19/27 predicates. Ordinary cleanup passes; both protected transitions retain unauthorized post-transition reads, clearing and usage. No new browser run was needed to score existing exact observations. A candidate must use this unchanged observer and scorer, preserving its first raw even on failure.

Getter counters exclude observer snapshots, which use the captured native getter directly. Setter observations and host events contain only synthetic data. Selection retention is observed at endpoints; this small reused observer does not instrument every selection getter/setter, so direct-insertion and independent selection-boundary checks remain separate requirements. Usage is a mocked outgoing request, not durable storage. The loopback headless fixture has no real credentials, form, external service, persistent user profile, system clipboard or native input-device contact. No latency, prevalence, user value or transport/backend reliability claim follows from these synthetic states.
