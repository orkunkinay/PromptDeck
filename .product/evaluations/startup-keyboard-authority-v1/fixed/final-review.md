# O63 final fixed replay

Exact final7b6ad7d805b870a27125d93c921710c84e3e07b8, content SHAbec50d56771f8be7d5aae62ec46385840144ef7346cef41ce3ad43bef5113bab, retains12/12 fixed cases. The calibrated observer and unchanged scenarios hashes match baseline-v2 and the earlier candidate-v2. Baseline remains4/12. No observer exceptions, page errors or post-preflight clipboard calls occur.

Actual host Enter/Tab effects while settings are unknown, configured pending-library exact insertion, confirmed disabled host behavior, first-settings failure followed by storage recovery, known-library failure with reload-only retry, and later settings-failure continuity all retain their measured correctness. Original first baseline, first11/12 candidate observation, approved sequencing-only calibration and earlier12/12 candidate remain preserved separately.

## Revision scope and coverage limitation

The source revision adds a passive startup offer for a still-focused field actually edited by a trusted InputEvent before settings are known. It records the current editable only for such input and clears the remembered target on Enter/Tab/Escape, focus loss, protected/readonly contexts and a successful initial settings adoption. It requires the same connected current editable and current settings before updating the palette from the caret. This path opens a current offer and does not call insertion or replay a host key.

This fixed suite uses untrusted evaluate-dispatched InputEvents for deterministic command setup and actual browser-protocol keys for native Enter/Tab behavior. Consequently the new trusted-input passive-offer branch is not executed by this suite. Its source audit supports the intended scope, but its execution must be established by separately labelled coordinator/independent trusted-input coverage. This12/12 result must not be represented as such coverage.

The runtime callback fixture still supplies Settings/List replies without actual MV3 service-worker transport or durable stores. Usage is outgoing requests, not persistence proof. Browser key defaults are genuine in-page outcomes from headless protocol events, not OS keyboard or desktop focus activity. No real-user frequency, human timing, adoption or actual AT speech is measured.

All12 in-memory contexts, the headless browser and loopback server closed in awaited finally cleanup. All child resources are closed. No observer, criteria or original receipt was modified for this replay.
