# Fixed large-evidence correctness v1

Frozen development suite for [066](../../../experiments/066-ledger-evidence-size.md), prepared before baseline or candidate execution. Syntax validation only has run. This is synthetic CLI correctness; performance measurement and the earlier integrity suites remain separate requirements.

```sh
node .product/evaluations/ledger-large-evidence-v1/fixed/run.mjs EXACT_SOURCE_ROOT EXACT_REVISION NEW_OUTPUT_JSON
```

The runner reads the exact committed checker from the supplied source revision and the original retained raw receipt from dded753 in the current repository. It verifies the latter's known1,440,698-byte length and SHA before proceeding. An owned temporary Git repository receives the unmodified checker and committed synthetic evidence. Existing configured Git identity is used with command-local options; no identity configuration is changed. Actual subprocesses run advance and check. Each case receives fresh ledger state; the complete repository is removed in finally. No main ledger, checker, UI, clipboard or user profile changes occur.

Twelve cases are fixed: binary evidence at1MiB−1,1MiB,1MiB+1 and4MiB; original raw receipt; paths with spaces and an actual newline; small+large mixed checkpoint group; wrong historical hash; absent historical blob;4MiB+1 resource rejection; and an existing writer lock. All binary fixtures contain repeated0–255 bytes, including NUL and newline. The mixed group advances observe after a small committed remember checkpoint, then verifies both historical references.

Successful advance must record the original committed revision, exact evidence path and SHA. Historical check receives deliberately changed uncommitted bytes and must still verify the committed original. Wrong-hash advance legitimately succeeds on correct current evidence, then a separately seeded wrong historical digest must fail check. Missing evidence is present only in the working tree, so advance and check must both reject its absent committed blob. Above-support evidence must fail with an actionable size/resource reason. The existing writer lock must remain exact after rejected advance; read-only check does not require owning it.

Failed advances preserve exact ledger bytes and refs, remove their owned lock, and leave no new scratch entry. Existing writer locks are preserved. Historical checks preserve ledger bytes, status, refs and scratch list. Every case retains stdout/stderr, exit status and individual predicates; no receipt contents are printed. Child calls have a15-second harness deadline to detect a broken5-second product fallback without hanging the suite. This outer test deadline is not the checker's resource policy.

The suite does not inject malformed Git output, nonzero child exits or fallback timeout; reuse the existing050 integrity suites and independent fault holdouts for those criteria. Nor does it claim to measure peak memory, healthy-ledger cost or fallback wall-time compliance. Those need separate fixed evaluations. No expectation is relaxed after inspecting baseline or candidate results. First failures must remain available; any observer defect requires a documented paired correction.
