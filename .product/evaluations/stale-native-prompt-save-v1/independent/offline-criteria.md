# Offline provider bridge after native testing stopped

The user stopped native/UI testing after Candidate2's independent native sequence. This bridge launches only Node, uses the exact selected provider/core source with real local file storage, and mocks VS Code's workspace events and error endpoint. It does not launch an app, renderer, browser or clipboard command.

The previously frozen direct filesystem control runs unchanged semantic predicates against accepted baseline and final source. Canonical and partial URI reads must match and preserve file bytes, and an explicit no-session partial-URI write must retain its canonical record/version/settings contract.

Three modeled authoring lifecycles use exact synthetic records and observed texts from the verified Candidate2 native Undo receipts. They deliver the old loaded document, dirty draft, incidental same text from a changed origin, an Undo event with the native API's Undo reason, a clean dirty-state transition, a fresh edit and a provider Save. The provider must reject the changed origin and preserve saved files. The event reason and ordering are explicitly simulated inputs; the earlier native observations verify end states, not every internal event payload.

A changed-text reload bridge uses the saved payloads and visible text from the already completed final fixed native reload result. It models delivery of that newly read representation followed by a normal content event and a clean transition, then a fresh edit/Save. The saved result and version must equal that final native receipt. This is an API/event model, not an additional native recovery test.

Run the same bridge on accepted baseline, Candidate2 and final source. Report native and offline scores separately. Actual independent native results remain associated with their original binary hashes. A passing offline result cannot be presented as a new native/UI observation.
