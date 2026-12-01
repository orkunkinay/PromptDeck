# Backup access v1

This is a synthetic Chromium probe for reaching the backup controls and opening the local file chooser. Run it with a built PromptDeck extension and Playwright Chromium installed.

```sh
node .product/evaluations/backup-access-v1/backup-keyboard.mjs ./dist
```

The probe opens the options manager in a temporary profile with five seed prompts. It observes backup control visibility at 1,280, 901, 900 and 640 pixels, each at 800 pixels high. Where the controls are visible, real Tab and Shift+Tab presses check whether focus reaches Import backup from the adjacent controls. It opens the file chooser with Enter when keyboard access succeeds and uses the pointer as a control otherwise. A malformed synthetic file exercises error feedback and verifies the library count.

The baseline shows focus skipping Import backup at 1,280 and 901 pixels. The controls are hidden at 900 and 640 pixels. Pointer import at the two wider widths opens the file chooser, reports the malformed JSON and preserves all five prompts. These results measure reachability in a local fixture. Screen-reader announcements, human discoverability and valid import from a keyboard-only path need separate verification. [Baseline](baseline.json)
