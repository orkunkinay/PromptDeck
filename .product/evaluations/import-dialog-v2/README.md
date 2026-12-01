# Import dialog v2

Run the fixed [v1 probe](../import-dialog-v1/run.mjs) against each built extension. For the additional focus and import boundaries, run this browser probe with a distinct unpacked build and a temporary output file.

    node .product/evaluations/import-dialog-v2/run.mjs /path/to/dist /tmp/dialog-result.json

The runner creates an isolated Chromium profile, exports its seed library, and enters the preview through the real keyboard-activated chooser. It prearms chooser interception before input. At 1,280, 900, 640 and 375 pixels wide, it checks the accessible dialog, initial heading, forward/reverse traversal, a programmatic background focus attempt, Escape and Cancel restoration, disabled Apply, a safe import and overflow.

A separate branch holds the actual replacement request in the page transport so the busy state remains observable. It checks immediate heading focus, first forward/reverse Tab, Escape refusal and disabled Cancel before releasing the request. That held transport is a test fixture. The normal import path still uses the runtime and IndexedDB.

The initial native candidate's first-candidate.json and independent-native-first.json retain its browser-chrome focus behavior. The independent-busy-counterexample.json records the next candidate's lost focus when Apply became disabled. The candidate.json and independent-final.json record the revision. The independent baseline and final checks reach different branches and have different totals. Count them within their defined scenarios.

Native dialog permits browser chrome focus as described by W3C H102. The local endpoint handler implements this experiment's stronger application-contained Tab criterion while native modality keeps the page inert. The opener is restored explicitly because React removes the dialog during state-driven cancellation. [W3C H102](https://www.w3.org/WAI/WCAG22/Techniques/html/H102)

All evidence is synthetic. The browser focus and role checks do not establish screen-reader announcements, native IME behavior or human discoverability. The stale-import-regression.json records the unchanged six-case imported-library guard journey. Source and probe hashes are in [provenance](provenance.json).
