# Popup trigger guidance discovery

A fresh popup continues to instruct `Type ;; in any textbox.` after the actual manager changes the saved trigger to `@@`. The host palette correctly uses the saved trigger. This mismatch reproduced on the first isolated Chromium run against accepted 039 source `b861424c78e0149b0533fbb3fefc30297c0a49b7`, production build `/tmp/promptdeck-039-integrated-SYXftE/dist`. [Complete record](discovery.json)

| Saved trigger | Fresh popup guidance | `;;` in real host textarea | `@@` in real host textarea |
| --- | --- | --- | --- |
| `;;` default | `Type ;; in any textbox.` | Expected prompt palette opens | Palette stays closed |
| `@@` via manager | `Type ;; in any textbox.` | Palette stays closed | Expected prompt palette opens |

The trigger change uses the actual manager field and waits until a native `SETTINGS_GET` returns `@@`. Each popup is a newly opened extension page using the exact `action.default_popup` path from the built manifest, rendered at 320 px in an isolated extension tab. It loads its real prompt cards and guidance. The actual toolbar opening/closing surface is unmeasured. [Default popup](default-popup.png), [custom-trigger popup](custom-popup.png)

Each host attempt uses a fresh localhost textarea page with the production content script. After native initialization, actual keyboard typing enters the tested trigger followed by the same saved prompt command. Both positive controls wait for the expected prompt title. The negative attempts observe the palette remaining closed after typing settles. No prompt insertion or clipboard command is invoked. The complete host string remains exactly as typed, and the entire saved library remains deeply identical. [Configured-trigger host palette](custom-host.png)

This is one evidence type, controlled synthetic actual-interface observation. It supplies no human misunderstanding, usage frequency, screen-reader or touch-device evidence. Source inspection explains the observed mismatch through the hardcoded `;;` sentence in `src/popup/main.tsx`. Settings validation/default behavior and live updates of an already-open popup remain separate potential controls for a future fixed experiment. The discovery does not establish whether popup consumers should observe storage events or simply load the trigger on each open.

```sh
node .product/evaluations/popup-trigger-discovery-v1/run.mjs DIST REVISION OUTPUT_JSON IMAGE_DIR
```

The runner records source revision, manifest/popup/background/content artifact hashes, exact settings, typed strings, caret and actual palette text. It uses only synthetic seeded data in a disposable profile, closes every popup and host page, then closes Chromium, localhost server and removes the profile in `finally`. There were no observer failures or repairs. No user profile, clipboard, product source, ledger or external write changed.
