# Independent holdout protocol

The development samples in scenarios.json and fixtures.mjs are public and fixed. They establish a mechanism and regression contract. They cannot establish general retrieval quality by themselves.

Before inspecting a candidate implementation, a separate reviewer should create and hash a new synthetic library and query file outside the development fixture. Use different titles, IDs, prose, phrase lengths, whitespace and punctuation. Record the effective default version and expected relevant IDs before running a candidate. Keep the original development fixtures unchanged.

Include at least twelve checks spanning remembered content, a genuine metadata match that must remain first, absent phrases, separated terms, stale body, historical content, variant content and a repaired missing default ID. Include two records sharing a phrase so the evaluator checks a relevant set rather than an invented unique winner. Add a popular irrelevant prompt. Include a fresh library mutation followed by another query to test that any normalised content cache is invalidated.

The reviewer should check the rendered manager plus the shared-search and CLI/palette boundaries. Test a multiword content-only phrase through CLI search and a supported single-word palette token as controls. The manager experiment must not silently expand those scopes. Compare metadata IDs, scores, reasons and ordering with the frozen baseline.

Report the independent fixture hash, implementation revision, expected outcomes, raw results, source of any failure and a decision. Keep latency observations separate from retrieval assertions. Native screen-reader behavior and human discoverability remain outside this synthetic holdout.
