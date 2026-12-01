# Independent saved-export verification

| Exact source | Independent export holdouts | Result |
| --- | --- | --- |
| `da4fd043d63e500b324885ea39b074a67d937b99` | 1/8 | Old draft-aware exports; authoritative-read guardrails are not reached. |
| `3fbd3a59702ba03919bd261d0ee38cdfa839a0a7` | 5/8 | Data and identity controls pass; three failed-read messages are outside the viewport. |
| `72b6759686dc6d9ec6373357985b2fefbca7a6fb` | 8/8 | Saved data, race controls, retries and visible warning feedback pass. |

The final source also passes **2/2** focused feedback lifecycle controls at
1280×900 and 390×844. The final narrow screenshot was inspected:
[390px export failure with keyboard focus retained](independent-feedback-390.png).

The baseline, first and final JSON files preserve full original observations,
including actual downloaded file text. They record complete source revisions,
relevant source/dist SHA-256 hashes, packaged CLI hash, driver hash and tool
versions. Temporary checkout paths are omitted. The revision is supplied by the
caller; content hashes identify the exact evaluated files.

## Findings and observer history

The first candidate produced no file on failed reads, retained the editor,
provided a red retry message and succeeded on explicit retry. That message was
still unusable without scrolling: in the failed backup cases the sidebar message
was at y=1116 and the editor message at y=−742 in a 900px viewport. The Markdown
case had corresponding positions y=1028 and y=−790. These observations remain in
[independent-first.json](independent-first.json).

`independent-initial-run.mjs` preserves the original observer. It checks the old
editor status class and actual message visibility. The final
`independent-run.mjs` locates the error text wherever the product renders it and
checks its computed red warning color plus the same viewport/hit-test predicate.
This location-independent style observer supports the new dedicated feedback
surface; it does not relax the visibility criterion. The eight scenarios and
saved-data, no-write, retry and identity expectations remain unchanged.

The first compact feedback attempt stopped at an observer selector mismatch:
its guessed export-qualified Dismiss name did not match the actual accessible
name, `Dismiss`. That correction is recorded separately in
[independent-observer-correction.json](independent-observer-correction.json),
not counted as a product failure. The completed
[independent-feedback.json](independent-feedback.json) preserves the final
observations after selecting the actual unique button. No product criterion was
changed.

## Coverage and limits

The eight holdouts use actual downloads and disposable saved records. They
combine six edited form fields with pending rail label/default/deletion proposals;
compare JSON against all saved records/settings and Markdown against the clicked
saved record's exact formatter; preserve editor/rail proposals; capture A at
activation while selecting and editing B during a held read; delete A before
held read dispatch; fault prompt and settings reads with explicit retry; change
saved settings before held dispatch; and reach Export backup through the 390px
Workspace disclosure, Tab and Enter. Actual JSON files from the mixed-draft and
narrow controls are imported and reexported by the normally built tracked CLI.

The compact controls check that a failed read creates no file, leaves the
activated Export backup button focused, keeps all edited fields and saved data,
remains visibly actionable beyond two seconds, supports keyboard dismissal and
then exports exact saved JSON on explicit keyboard retry. Export success leaves
the editor's Unsaved changes indication intact.

Faults and request delays wrap only the page's callback/Promise-aware runtime
transport. They are synthetic boundary tests, not claims of native read failures.
In particular, the old synchronous exporter never reaches these new read
boundaries; its baseline failures must not be described as observed read errors.
No native download API, clipboard method, product source or personal library is
modified by these drivers. This evidence does not establish an atomic snapshot
across separate prompt/settings reads, user satisfaction or a speed improvement.

## Reproduce

Use existing repository dependencies and normally built CLI/browser artifacts in
isolated tracked sources. From the repository root:

```sh
PROMPTDECK_EVAL_COMMIT=da4fd043d63e500b324885ea39b074a67d937b99 node .product/evaluations/saved-export-v1/independent-initial-run.mjs /path/to/baseline/dist /path/to/baseline/bin/promptdeck.mjs /tmp/export-baseline.json
PROMPTDECK_EVAL_COMMIT=3fbd3a59702ba03919bd261d0ee38cdfa839a0a7 node .product/evaluations/saved-export-v1/independent-initial-run.mjs /path/to/first/dist /path/to/first/bin/promptdeck.mjs /tmp/export-first.json
PROMPTDECK_EVAL_COMMIT=72b6759686dc6d9ec6373357985b2fefbca7a6fb node .product/evaluations/saved-export-v1/independent-run.mjs /path/to/final/dist /path/to/final/bin/promptdeck.mjs /tmp/export-final.json
PROMPTDECK_EVAL_COMMIT=72b6759686dc6d9ec6373357985b2fefbca7a6fb node .product/evaluations/saved-export-v1/independent-feedback.mjs /path/to/final/dist /path/to/final/bin/promptdeck.mjs /tmp/export-feedback.json
```

Drivers remove their synthetic profiles, downloads and libraries in `finally`.
Read JSON `passed`/`total` and the individual results: expected first/baseline
failures are recorded without making the driver process exit nonzero. The saved
portable scripts are byte-identical to those run for their corresponding reports;
no browser replay was performed during the later exclusive timing slot.
