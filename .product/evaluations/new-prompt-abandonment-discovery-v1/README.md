# New-prompt abandonment discovery v1

Read-only synthetic actual manager/palette observation, not a product experiment or acceptance decision. [Raw discovery](discovery.json) freezes revision `ae4a8b3b8195cc9c529ddeb52cc61b80e94f3ed3`, Chromium/version and SHA256 hashes for manifest, content, background and options artifacts. Original measurement used `/tmp/promptdeck-032-integrated-girYgz/dist` in a disposable profile and localhost server; both closed/removed afterwards.

Reproduce with `node .product/evaluations/new-prompt-abandonment-discovery-v1/run.mjs <extension-dist> <revision> [/tmp/discovery.json]`. Each case uses actual New, switch/reload, manager exact-command search and palette Enter in a fake textarea. Persistent records are compared by exact newly created ID. The portable script is a formatted copy of the original probe, parameterized for artifact path/revision/output and extended to record provenance; syntax checked without rerunning Chromium. Original probe hash is retained in raw provenance. No shared library, user profile, clipboard action or browsing history is used.

| Distinct actual path | Reuse result | Usage |
| --- | --- | --- |
| New → switch away without Save → reload | Blank v1 persists and is searchable; Enter removes trigger and inserts nothing | 0→1 |
| New → type body → Save → switch/reload | v2 inserts exact `SAVED USEFUL TEXT` | 0→1 |
| New → explicitly Save empty → switch/reload | Empty v2 intentionally persists; Enter removes trigger and inserts nothing | 0→1 |

For both empty cases the host ends as `BEFORE\n\nAFTER`, caret[7,7]. Saved-body control yields `BEFORE\nSAVED USEFUL TEXT\nAFTER`, caret[24,24]. Prefix/suffix remain intact. Raw includes every keyboard-generated beforeinput/input event, palette text, exact body, persisted versions and usage before/after.

This confirms abandoned creation can become a reusable empty hit, but does not establish how often people encounter it or whether they are confused. Deliberate empty control shows why blanket empty filtering, deletion or corruption labels are unsupported. CLI023/028 empty-authoring/exact-output compatibility remains separate and unchanged. Product management will prioritize and preregister any lifecycle experiment; no proposed remedy is accepted here.

Bounds: three cases/one profile, direct textarea path and fixed200ms settling observations, no performance claim. Playwright delivers input in actual Chromium; this is not an OS-native keyboard trial. No clipboard fallback was selected or tested. Host submit counter remains0, but this textarea ordinarily does not submit on Enter, so it is not a positive test of host submission ownership. Imported-empty and older existing-empty parity belong in any subsequent controlled experiment. No real provider site or user data was tested.
