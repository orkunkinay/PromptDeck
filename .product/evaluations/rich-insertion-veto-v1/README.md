# Rich editor cancellation baseline

Run `node .product/evaluations/rich-insertion-veto-v1/run.mjs ./dist` with a built extension and Playwright Chromium. A localhost synthetic contenteditable fixture tests the generic editor route and a class-marked rich route. It observes allowed, canceled and host-applied edits without connecting to any third-party service.

Both adapters inserted the prompt in their respective cancellation-only cases. The observer recorded the event as prevented and the original trigger no longer remained. The normal and host-owned controls both still inserted. [Baseline](baseline.json)

## Controlled clipboard evaluation

Run the controlled counterpart against separate unpacked builds.

    node .product/evaluations/rich-insertion-veto-v1/controlled-clipboard.mjs /path/to/dist /tmp/rich-veto-result.json

It captures clipboard writes inside the extension's isolated execution context and intercepts native copy commands while retaining native insertText for the allowed controls. The eight fixed cases cover generic and class-marked rich routes, allowed edits, host-applied edits, vetoes and explicit copy. The observer records editor mutations, edit-event counts, command preservation and text selection before/after a rejected insertion. No system clipboard write is needed.

The controlled baseline passed 2/8, the first candidate passed 4/8 and the revision passed 8/8. The first candidate already preserved vetoed text and event boundaries but lost the selection when the legacy clipboard helper selected a temporary textarea. The revision restores the original active element and directional selection after cleanup.

Independent adapter probes separately exercised canceled nonexact host changes, structured and writeText-only clipboard paths, reversed selections, direct host-owned events, explicit copy, preserve-command mode and requests without a replacement range. Their raw first and final observations are retained in this directory. Counts belong to each probe's own scenarios and must not be combined into one product pass rate. Source and controlled-probe hashes are in provenance.json.

The final independent archive also checks reversed selection inside an open shadow root through writeText-only fallback. The initial failure and the final two passing outcomes are retained as independent-shadow-first.json and independent-shadow-final.json. The helper now restores the existing deep-focused editor rather than the outer shadow host.
