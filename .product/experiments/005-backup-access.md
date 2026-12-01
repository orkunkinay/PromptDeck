# 005. Reach backups with a keyboard and a narrow manager

## Preregistered hypothesis

A keyboard-operable import button and an explicit narrow-window disclosure for the existing workspace utilities let users reach backup export/import while preserving the compact prompt list and editor entry path.

## Baseline

At `1095ab5`, actual Chromium evaluation found Tab and Shift+Tab skipping Import backup at 1,280 and 901 pixels wide. The file input is hidden and its visible label is outside keyboard focus order. At 900 and 640 pixels the utilities area containing backups is hidden with no replacement entry point. Pointer import at wider widths reports invalid JSON and preserves all five seed prompts. [Backup access baseline](../evaluations/backup-access-v1/baseline.json)

## Challenge and smallest experiment

Exposing all workspace controls before the editor at narrow widths adds a long block to every editing visit. Add one narrow-window disclosure for the existing utilities and keep the content reachable after activation. Replace the visible import label with a regular button connected to the existing file input. Reset the input after a file selection so the same file can be retried after cancel or correction.

## Acceptance criteria

- At 1,280 and 901 pixels, forward and reverse Tab traversal reaches Import backup between adjacent export controls. Enter and Space open the file chooser.
- At 900 and 640 pixels, a keyboard-reachable Workspace & backups control exposes export/import. Its expanded state is announced through standard button attributes. The existing prompt list and editor remain reachable with normal scrolling.
- Invalid JSON produces visible feedback and changes no prompts. Selecting the same valid backup after cancel opens its preview again. A safe merge preserves current prompts and adds a new fixture prompt.
- Replace stays disabled until its existing confirmation text is entered. Export downloads a parseable backup. Cancelling a chooser or preview changes no data.
- No horizontal page overflow at 640 pixels. Desktop layout and normal authoring remain usable. Typecheck, focused manager checks and package/browser smoke gates pass.
- Independent review exercises actual browser focus, file chooser and import outcomes before acceptance.

Use isolated temporary Chromium profiles and libraries. Keep baseline and candidate builds distinct. Save measured observations and screenshots. Reverse the source commit if the bounded access change fails these criteria.

## Results and decision

**Accepted** after independent review. Source `8f6602d` makes Import backup a native button and resets the underlying file input after selection. A Workspace & backups disclosure exposes the existing utilities at widths of 900 pixels and below. Desktop utility controls remain exposed. The collapsed narrow window keeps the list and editor close together, and opening utilities makes the controls reachable by scrolling.

The independent baseline had no usable keyboard backup entry at five widths. The final candidate passed 49 deeper browser checks at 1,280, 901, 900, 640 and 375 pixels. These counts cover different branches and should not be treated as a direct pass-rate comparison. Candidate checks exercised both Tab directions, keyboard disclosure expand/collapse, Enter chooser activation, parseable export, invalid JSON, preview cancellation, same-file retry, safe merge, replacement guard and page overflow. Four own full workflows additionally exercised Space activation, an empty file selection and editor reachability. [Independent observations](../evaluations/backup-access-v2/independent.json) · [Candidate workflows](../evaluations/backup-access-v2/candidate.json)

Typecheck, six existing manager tests, production build, package policy and all 12 browser smoke tests passed in an isolated build. Screen-reader announcements and the native picker's visual presentation remain unmeasured. Import preview focus containment is a separate interaction boundary.

## Evaluation correction

An early probe missed its first chooser event intermittently. Instrumentation confirmed trusted Enter, trusted Button click and input click with active focus and user activation. Playwright asynchronously enables Chromium chooser interception when the first listener is added. A protocol trace showed interception setup and keyboard dispatch sent in the same millisecond. Registering a persistent chooser listener before navigation observed five of five immediate activations, and independent review confirmed the same correction across all final scenarios. The final runner prearms interception. The initial delay-based artifact is retained as `initial-candidate.json`, and the diagnostic observations are in [harness evidence](../evaluations/backup-access-v2/harness.json).

## Learning

Use a native activation control for a hidden picker, and clear its value after consuming the selected File so an identical filename can trigger another change. Evaluate responsive access through the disclosed journey, then check the contents and cancellation behavior. Confirm that automation is observing native UI before treating an absent event as an application failure.
