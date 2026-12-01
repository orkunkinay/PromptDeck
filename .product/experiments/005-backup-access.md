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
