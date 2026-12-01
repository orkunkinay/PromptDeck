# Backup preview focus baseline

Run `node .product/evaluations/import-dialog-v1/run.mjs ./dist` with a built extension and Playwright Chromium. In a disposable browser profile, the probe exports the five seed prompts, opens the chooser with Enter, selects that backup, and observes real focus movement from the manager. It exits via Escape if supported or Cancel. It performs no import.

The baseline exposes no dialog role. Import backup keeps focus when preview opens, then Tab lands on the background Export selected Markdown control. Escape leaves the preview visible. Activating Cancel closes it and leaves focus without an actionable target. [Baseline](baseline.json)

The expected keyboard model is an announced, named dialog, focus inside on entry, no keyboard access to background controls, Escape to cancel and focus restoration to the initiating control. A fixture checks browser focus and semantics. Assistive technology and human discovery need separate verification. [W3C modal dialog pattern](https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/)
