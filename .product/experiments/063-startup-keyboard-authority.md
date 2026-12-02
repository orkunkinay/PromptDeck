# 063. Preserve host keyboard actions until settings are known

Accepted after preserving cold-start command discovery.

## Evidence and hypothesis

In the exact accepted headless browser build, Enter added a newline and Tab moved focus in the host-only controls. With a list response available and the initial settings response held, a provisional default palette consumed the same keys. The newline was absent and Tab stayed in the draft, including when the later settings confirmed an alternate trigger or disabled the host. No extension insertion followed those actions after confirmation. A separate known-default, pending-library control inserted once. [Startup discovery](../evaluations/startup-keyboard-authority-discovery-v1/findings.md)

Require confirmed initial settings before opening a palette that owns host keyboard events. Establish that authority independently from prompt-list availability. The host keeps normal keyboard actions while preferences are unknown. Once usable settings arrive, an enabled and correctly configured trigger can still request an insertion while its library is pending.

## Challenge

The controller currently applies the first settings only when both reads succeed, yet evaluates typed text using temporary defaults while awaiting them. Separate these two readiness conditions for startup. Do not replay an earlier host action. Preserve the current settings and prompts during later refresh failures. If the first settings read fails, leave host interaction available and verify recovery through an existing local refresh path. Keep initial library-failure feedback for a known enabled host.

## Criteria to freeze before implementation

1. Hold saved alternate and disabled settings while actual browser Enter and Tab reach a synthetic host editor. Require the exact native newline or focus navigation, zero extension insertion, clipboard or usage and no provisional palette ownership. The late reply preserves the draft and focus resulting from those actions.
2. Deliver valid default or configured settings while the library remains held. Type the known trigger and take a deliberate action. Keep its single exact insertion after the matching list arrives. With confirmed disabled settings, keep host input available even while the library waits.
3. Exercise failed first settings with a later successful refresh, later failed refresh retaining a known setting, exact draft/selection, and readiness feedback when settings are known but the library fails. Regress pending-action, equivalent-trigger, readonly and clipboard cases.
4. Preserve the original O61 receipts and criteria. Its intentional provisional-opening and key-consumption observations can change in this experiment. Record those changed assertions separately and keep after-confirmation guard checks and unaffected controls visible. Run fixed and independent comparisons in explicit headless isolation with local synthetic data and blocked clipboard routes.

## Frozen before-state

The fixed exact-build comparison passes 4/12 cases. Host-only Enter and Tab, a pending insert under the default settings and later failed refresh preserving known settings provide positive controls. Held alternate and disabled preferences still allow the provisional palette to own keys. Confirming a custom or disabled setting alone leaves that setting unapplied while the list is pending.

The independent actual MV3 comparison passes 1/5 groups and 42/61 checks after an event-observer calibration. The original sampling observed the event during the capture turn and missed later default prevention in three receipts. The timer-after-dispatch version was frozen before implementation and preserves the exact host and saved-state comparisons. Actual storage refresh recovery inserts once after a fresh configured action. The original observer and results remain available.

[Fixed baseline](../evaluations/startup-keyboard-authority-v1/) · [Independent baseline](../evaluations/startup-keyboard-authority-v1/independent/baseline.md)

## Late response holdout

If the list fails first, an unsuperseded valid settings reply can still establish initial command authority. A later deliberate command can recover through a list retry. If a newer refresh has already started, the older settings reply cannot make its trigger active. Preserve real Tab navigation during that wait. Require exact one-time insertion under the subsequently confirmed new settings.

[Late settings holdout](../evaluations/startup-keyboard-authority-v1/late-settings-holdout.mjs)

## Cold-start compatibility revision

The first candidate preserved the host's keys but failed four of ten existing headless smoke cases. The clipboard observer also stopped before attempting an action. Typing could finish before settings arrived, leaving a valid draft with no palette after confirmation. Preserve those receipts.

Freeze a separate refinement before the next candidate. A trusted text edit in the same still-focused observable field can receive a passive command offer after settings confirm the actual trigger. A prior Enter, Tab, dismissal or focus change ends that opportunity. Neither settings arrival nor list arrival may execute an action. Exact draft and focus remain until a deliberate later insertion. Unknown settings continue to provide no palette ownership.

[Early typing holdout](../evaluations/startup-keyboard-authority-v1/typed-before-settings.mjs)

## Results and decision

The calibrated fixed comparison improved from 4/12 cases to 12/12. Independent actual MV3 groups improved from 1/5 and 42/61 checks to 5/5 and 61/61. Enter retains its native newline and Tab moves focus while settings are unknown. Confirmed default or custom preferences can authorize a deliberate action while the library is still pending. Once disabled settings are confirmed, the host keeps the keys. The scoped out-of-order comparison improved from 1/2 to 2/2, preserving a usable late reply and rejecting authority from a superseded one.

The first fixed candidate scored 11/12 because the observer opened its command after failing the list, which immediately requested another load. The corrected paired observer opens the command before the held list failure and then observes actual error, retry and deliberate insertion. The original outcome remains available. The first candidate also scored 6/10 in browser smoke and timed out before the controlled clipboard action because valid early typing could remain hidden after confirmation.

The accepted revision retains only an eligible trusted text event's target identity before settings are known. It reads the current draft after confirmation only if focus and eligibility persist. Host Enter, Tab, dismissal or focus departure clears the opportunity. The trusted early-typing holdout improved from 0/5 on the before-state and 3/5 on the first candidate to 5/5. The wider smoke result returns to 10/10, and controlled clipboard returns to 6/6. No observed settings reply itself inserts or copies.

The unchanged O61 trigger benchmark scored 4/12 on the final build, with all four previously confirmed-setting groups passing. The failures match the prerecorded differences for provisional opening, old key ownership and commands typed with an untrusted fixture before settings. The original equivalence observer stopped at its required premature opening. Both equivalent ready-refresh transitions pass the separate retained comparison. Those outputs and the unmodified original observers remain available.

Commit `4fd8c59` matches the independently tested production content. These are synthetic headless outcomes. The independent suite measured actual saved usage, and the early-typing supplement covers the trusted input branch. Natural startup timing and user prevalence remain unmeasured.

[Integration and earlier receipts](../evaluations/startup-keyboard-authority-v1/integrated-verification.json) · [Independent final review](../evaluations/startup-keyboard-authority-v1/independent/independent-review.md)
