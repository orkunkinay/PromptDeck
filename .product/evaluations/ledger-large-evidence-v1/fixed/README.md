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

## Exact baseline and observer audit

Comparator `72dcbbd199e7764117d7c6a1a3f8b6d6654d7339` uses checker SHA `dfbe0716ebcb2c40c7fcb76057df083947585fb215ec893e854261b061899cbc`, equal to the discovery. The audited [baseline](baseline.json) passes **4/12 cases,105/120 predicates**. Under1MiB and exact1MiB succeed; absent-blob rejection and existing-lock ownership controls pass. Large valid binary/raw/path/group cases fail recovery. The over4MiB blob is rejected but its generic recovery message is not an actionable resource explanation. Wrong historical digest returns nonzero, but recovery fails before digest comparison; this result alone does not prove checksum validation.

The unchanged first runner reported5/12. Inspection found its resource-message regular expression matched the fixture name over-limit.bin in the generic error. [Initial runner](observer-history/initial-run.mjs) and [first raw](observer-history/initial-baseline.json) remain exact. Before candidate inspection, only that predicate was corrected to strip the known evidence path before testing resource words. The exact comparator was rerun with the corrected observer, yielding4/12 and the same data outcomes. No case, threshold or denominator changed. [Provenance](baseline-provenance.json) pins both versions and outputs. The corrected runner is the required paired candidate observer. Both disposable repositories were removed; no main ledger, checker or product changes occurred.

## First candidate comparison

Exact candidate `b182357115f77ba9bc57fded4e593aebf9c449ce`, checker SHA `741c438f3b12d70f16154ebc2c3e19980caad9e1762eaa9f4b08c7c37059d5ef`, passes **12/12 cases,120/120 predicates** against audited baseline4/12,105/120. [First candidate raw](candidate-first.json) and [provenance](candidate-first-provenance.json) retain every command receipt and predicate. The paired audited runner is byte-identical; no observer change or retry occurred.

All valid large exact/binary/unusual-path and mixed-group cases now record original revision/path/SHA and verify committed history despite working-tree drift. Wrong large historical hash now explicitly fails with Evidence checksum mismatch rather than failing before recovery. Above4MiB advance and check report the4MiB limit with smaller committed receipt guidance. Missing evidence, owned scratch/state preservation and existing writer-lock controls retain expected outcomes. The disposable repository was removed.

This is correctness evidence only. It does not measure fallback timeout enforcement, peak memory or healthy-ledger performance; separate frozen integrity/fault suites, independent review and registered performance criteria remain necessary for acceptance. No product, main ledger, checker source, native UI or clipboard action was performed by this evaluation.
