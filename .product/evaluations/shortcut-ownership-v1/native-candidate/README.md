# Native shortcut candidate snapshots

Run the sibling `native-candidate.mjs <extension-dist> <revision> <output-prefix>`
from the repository. It opens an isolated headful Chromium and writes a status
snapshot every second. Verify the exact Chromium application, distinctive
window title and synthetic localhost URL before pressing any native key. Save
copies of the status after each phase. Write the prefix followed by `-stop`
when finished so the runner closes Chromium and removes its disposable profile.

Press the default native key on the synthetic host, then verify a single
`open-promptdeck` event and one visible manager. Close that manager and clear
the PromptDeck binding on the test profile's Chrome shortcut settings.
Return to the host and press the old chord. Its search control should take
focus with the draft retained and the manager closed. Assign Shift+Cmd+Y
using the native settings, then verify the old key remains host-owned. Press
the reassigned native chord once to open one manager and record one additional
native event. Reacquire control identity after each native action.

The observed source was `164ccc663d2425de585993e6f383ee6f7f805d0c`.
SHA-256 for its manifest, content script and worker, respectively

- `2f0f61be5bb9f53e54cfd443cbfceb3a88c5b7c37774466e981e4829d6c37ad9`
- `761cb781947052a2bb970465b936b4ec542cd2688b457ec86097d2af7c3b5d63`
- `117a96ad16ae82e5e8b31c33e36a04cafd927e27f20ae9ec501172e1fa4f847d`
