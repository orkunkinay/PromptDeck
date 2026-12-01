# Rich editor cancellation baseline

Run `node .product/evaluations/rich-insertion-veto-v1/run.mjs ./dist` with a built extension and Playwright Chromium. A localhost synthetic contenteditable fixture tests the generic editor route and a class-marked rich route. It observes allowed, canceled and host-applied edits without connecting to any third-party service.

Both adapters inserted the prompt in their respective cancellation-only cases. The observer recorded the event as prevented and the original trigger no longer remained. The normal and host-owned controls both still inserted. [Baseline](baseline.json)
