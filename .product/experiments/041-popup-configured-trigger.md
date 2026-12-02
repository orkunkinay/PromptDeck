# 041. Show the saved trigger in the browser popup

Status: prepared. Fixed baseline and product trial are unstarted.

## Evidence and hypothesis

The default popup and a real host editor both used `;;` on an isolated Chromium build. After the manager saved `@@`, a freshly opened popup still told the user to type `;;`. The same host editor opened the palette for `@@` and stayed closed for `;;`. The popup's static instruction therefore sends someone who checks it after customization to an inactive trigger. The probe rendered the manifest's actual popup resource in an extension tab. It did not measure toolbar invocation or how often people consult the popup. [Discovery](../evaluations/popup-trigger-discovery-v1/)

Read the saved trigger using the existing browser settings service when the popup opens. Show its exact characters once available. While the read is pending, give a neutral instruction. If it fails, direct the user to the existing manager action for the saved workspace settings. Use wording that describes the editor action without promising that every text field supports it. Keep the existing popup layout and controls, local-only read, manager storage and content-script trigger behavior.

## Criteria to freeze before implementation

1. With default settings, the actual popup shows `;;`. In a normal editor, that trigger opens the actual palette; the alternate cue does not. Opening the popup changes neither settings nor saved prompts. The existing manager action still opens the manager.
2. Set an alternate trigger through the actual manager, verify saved settings and reopen the manifest popup. Its guidance shows the exact new cue. In the same host editor, the new cue opens the palette and the old cue stays inactive. Revert to the default and verify a newly opened popup reflects that change. Outcome includes exact saved state and unchanged host text.
3. Hold a real settings reply on popup startup. The pending instruction must not show an assumed trigger. Release shows the exact stored cue. In a separately injected read failure, the popup gives a useful manager route, preserves existing library content and sends no settings or prompt writes. Preserve observer preflight and positive controls. 
4. Use independent punctuation and a protected-field control. Render a valid nondefault trigger literally. Check actual normal and protected editor behavior through the existing content script. Keep 027's browser shortcut ownership and the existing popup manager action. No dependency or permission change.

Use exact builds, disposable browser profiles and the actual popup resource and host editor. Compare advice, live behavior and saved settings separately. Report first-use and failure observations without estimates of human adoption, screen-reader behavior or tool latency. Accept only after fixed and independent checks and relevant package, unit and browser smoke tests.
