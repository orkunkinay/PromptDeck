# Listener-order calibration

The first accepted baseline attempt ended with missing key receipt TypeError before checks completed. Its document capture listener was registered after production content; stopImmediatePropagation could block that later observer. Preserve baseline-initial.raw.json.gz and exact initial-observer.mjs.gz. All owned resources closed in finally. This incomplete attempt supplies no supplement pass/fail score.

The corrected listener setup moves key/input listeners into page.addInitScript before the document-idle production content script. It still samples final defaultPrevented on a timer and observes bubble host delivery separately. No host-key, palette, mutation or usage predicate changes; defensive optional access reports missing receipts as failure instead of aborting checks. This correction is frozen before product revision/candidate execution. Repeat the exact accepted baseline, then first candidate under this identical observer.
