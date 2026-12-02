# 063. Preserve host keyboard actions until settings are known

Discovery is complete. The fixed comparison and product trial are unstarted.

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
