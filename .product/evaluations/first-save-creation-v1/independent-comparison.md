# Independent first-save boundary verification

| Exact source | Storage/contract assertions | Actual UI race scenarios |
| --- | --- | --- |
| `5511284719b299f926b11d9b4de3174496368531` | 6/6 | Observer stopped before the first Save; no product score. |
| `606b68d74ec535b1ae6c16fc2f86ea55bbb2dcc1` | 6/6 | 4/4, with four callback/Promise observer controls passing. |

[First storage results](independent-storage-first.json),
[revised storage results](independent-storage-revised.json), and
[revised UI observations](independent-ui-revised.json) preserve the original
result arrays and original driver hashes. Full source revisions, source hashes,
browser versions and complete audited production artifact manifests identify the
measured inputs. Artifact manifests and portable-driver hashes were added during
packaging; observations were not normalized or replaced. These raw counts do not
represent real-user task success, adoption or performance.

## Frozen outcomes and observer correction

The [eight-case protocol](independent-protocol.json) was frozen before candidate
review. Its SHA-256 is
`4ed5428645e2fe20368100439f8c6a992189bdfc1f2366e641aa5598ca849d15`.
It distinguishes a known native database commit from a renderer that lost its
reply. The six storage assertions include a real positive create and an ordinary
second-save continuation around the protocol's transaction cases.

The [stopped first UI observer](independent-ui-observer-error.json) assumed that
a new stage offers the saved editor's Minor edit without version checkbox. The
candidate intentionally offers that control only after first Save. The observer
stopped before submitting anything and recorded zero completed product cases.
It is not evidence of a product regression. The
[observer addendum](independent-observer-addendum.json) preserves this distinction.
The original frozen protocol remains unchanged.

The corrected observer captures an unavailable minor choice as null. When first
Save succeeds, the ordinary editor may introduce its normal false value. All
available title/body/default/variant/note/command values remain exact; no offered
choice is ignored. The explicit next major Save still must produce the correct
v2 and preserve v1. An earlier storage invocation also used a short revision and
stopped at metadata validation; the full-revision replay is the recorded 6/6
result, not a fabricated result for that stopped invocation.

The root's separate ordered-refresh failure and revised replay are not reproduced
or scored by these files. The passing independent UI cases do not imply that the
first candidate's ordering defect was absent.

## What the probes establish

`independent-storage-run.mjs` uses actual extension runtime calls and IndexedDB.
It first proves that explicit null creation works. Existing-ID, mixed-case
command and mixed-case/no-slash alias conflicts must reject without altering any
record or producing a state invalidation. Counters are reset once after fixture
setup settles, before each tested action.

The postcommit case injects a one-shot rejection at the worker's
`chrome.storage.local.set` state-signal boundary, forwarding the actual database
write unchanged. It verifies one durable v1, a successful known-commit response
with refresh-needed information, no notification and a subsequent ordinary v2
on that same ID. This is an injected postcommit notification fault, not evidence
that Chrome spontaneously rejected native storage.

`independent-ui-run.mjs` holds responses **after** real commits and native
invalidation. It checks later draft fields and v2 extension; an old
acknowledgement arriving after New has opened and edited a different stage;
a lost reply followed by a remotely edited exact-ID row and explicit
sidebar/discard choice; and a different ID owning the original command.
That last case remains blocked before verification, does not silently adopt the
other row, and rejects an explicit retry on current token ownership after the
original identity is verified absent. The lost-reply path records no automatic
creation replay or authoring overwrite.

Both production callback shape and Promise observer paths are positively
checked on real reads. Lost replies and held responses are synthetic transport
boundaries. Peer authoring uses an actual second manager; the adversarial
wrong-ID replacement is synthetic runtime fixture setup. No system clipboard,
personal library or external site is used. Profiles close and are removed in
`finally`.

## Reproduce

Use normally built, audited production artifacts at the indicated revisions and
existing repository dependencies. Run from the repository root:

```sh
PROMPTDECK_EVAL_COMMIT=5511284719b299f926b11d9b4de3174496368531 node .product/evaluations/first-save-creation-v1/independent-storage-run.mjs /path/to/first/dist /tmp/first-storage.json
PROMPTDECK_EVAL_COMMIT=606b68d74ec535b1ae6c16fc2f86ea55bbb2dcc1 node .product/evaluations/first-save-creation-v1/independent-storage-run.mjs /path/to/revised/dist /tmp/revised-storage.json
PROMPTDECK_EVAL_COMMIT=606b68d74ec535b1ae6c16fc2f86ea55bbb2dcc1 node .product/evaluations/first-save-creation-v1/independent-ui-run.mjs /path/to/revised/dist /tmp/revised-ui.json
```

Read `passed`, `total`, `transport` and individual records. Setup/observer errors
are distinct from failed product assertions. The UI driver writes checkpoints
and preserves errors if a later observer action stops the run. Its portable copy
changes only the protocol lookup to a relative URL; assertions are unchanged.
Both drivers passed static syntax checks during packaging. No additional browser
replay was performed during packaging, as requested.

Acceptance remains conditional on the separately run fixed journeys,
ordered-refresh checks and existing saved-record/exports/CLI regressions. These
focused probes do not replace those suites or promise persistent staged recovery
through browser close/reload.
