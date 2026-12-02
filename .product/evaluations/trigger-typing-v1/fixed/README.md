# Trigger typing fixed suite v1

Frozen preparation for O71. [Five natural-runtime cases](scenarios.json) compare trusted sequential `::`, its matching single-fill `::`, compatible single `!`, sequential `@!`, and the existing empty-input default. No fixed baseline or candidate browser has been launched during preparation.

Each case resets the actual visible and saved trigger to confirmed `;;`, then performs the declared field action. Sequential cases click the real Trigger control, select all with the platform shortcut and use trusted headless browser typing with zero added key delay. Fill controls deliver their complete value through one real input. The observer records per-input value, caret, focus and trust before the React handler, later timer/frame samples and actual `chrome.storage.onChanged` confirmations. Each event also carries the latest previously observed durable trigger. The initial durable value is taken from the independently confirmed reset. Runtime sendMessage and background replies are unmodified.

Actual settings are read after 350 ms and a further 150 ms, matching the original bounded discovery cadence. These waits bound observation and make no performance claim. Each nonempty case requires the declared native input sequence, exact final desired field and saved trigger, stable confirmation, collapsed end caret, preserved other preferences and zero clipboard. The empty case retains the established `;;` normalization and records its resulting valid collapsed caret without imposing a new empty-field caret policy.

The final saved browser cue is located as one exact visible code string. That actual string is lifted unchanged into a separate owned composer. Its expected string uses the actual confirmed saved trigger, even if the user's desired typing was lost. Cue coherence and content reuse therefore remain independent from the typing-intent checks. Exact body, surrounding text, composer focus/caret, canonical saved command, one additional real saved use and unchanged saved authoring are required. A wrong final preference can fail the typing group while its correctly advertised cue still succeeds.

The manager uses a disposable MV3 profile and real storage with product seed records. Actual main- and isolated-world clipboard guards block and record navigator reads/writes, legacy copy/cut/paste commands and DOM clipboard events before product code. The content prefix adds only this barrier. No physical OS input/focus, native application, user profile/library, authenticated browser or OS clipboard is used. All browser/profile/server resources close in `finally`.

```sh
node .product/evaluations/trigger-typing-v1/fixed/run.mjs SOURCE FULL_REVISION OUTPUT.json
```

The selected exact archive must contain production `dist`. Runner, scenario, source options/content and clipboard observer hashes are recorded. A natural race may fail or pass depending on scheduling; one run must be retained either way. The fixed result cannot establish frequency, human typing cadence, time, satisfaction or adoption. The separately frozen independent delayed-reply comparator makes the confirmation boundary reproducible. It is not silently substituted for these unmodified natural replies.

Preparation includes syntax checks and JSON parsing only. Baseline awaits explicit release of the accepted post-O70 archive.
