# Independent review

Recommendation: **accept independent correctness scope** at exact source `3d5526643852529ab5f46df80e0e8ae342bf0c8e`, isolated archive `/tmp/promptdeck-034-integrated-UVnyVy/dist`. All eight high-value groups pass. [Raw result](independent-candidate.json), [artifact and runner hashes](independent-provenance.json).

The independent runner and eight groups were prepared before the candidate archive was supplied. No browser launched before its release. This reviewer changes no product source or frozen seven-case criteria. Each native download is read as bytes; parsing a string and comparing objects would not establish whitespace preservation.

1. A large existing slot starts with size queries and zero payload-bearing storage reads, including broad/default-object reads. Startup does not parse or transfer the backup via a storage get.
2. A valid string containing noncanonical indentation, surrounding whitespace, Unicode and trailing characters downloads byte-for-byte. Its distinct filename identifies pre-import content. The slot, saved records/settings and observed runtime write count remain unchanged.
3. A supported schema-0 envelope downloads as the exact legacy bytes rather than a migrated/reserialized envelope.
4. Both stale initial-presence races pass: a late absent answer cannot override newer creation, and a late positive answer cannot override newer removal. No payload read occurs during those availability checks.
5. Removal after activation but before the held native read produces no download and an actionable role alert. No cached copy or current-library fallback is substituted.
6. Malformed JSON, non-string storage and unsupported schema each perform exactly one fresh activation read, produce no file, leave storage/data unchanged and show actionable alert feedback.
7. The actual downloaded A bytes enter the existing preview. Replace remains disabled before confirmation; Cancel changes no saved state. Explicit REPLACE restores exact saved A/settings and the single safety slot then contains B/settings.
8. At 390 pixels, keyboard disclosure followed by Tab navigation and Enter activates the action and downloads exact bytes. A subsequent invalid activation produces no file; the actual role alert and action fit the viewport.

The held presence/read controls are explicitly synthetic storage races. Ordinary byte downloads and recovery use native browser APIs and the actual extension interfaces. Storage instrumentation preserves callback and Promise calling shapes, records broad reads and exposes native aliases only for fixture setup/observation. Product source inspection independently confirms availability uses a size-only query, storage events update presence without parsing, and activation reads/validates the latest string before downloading it unchanged.

## Reproduction and limits

From repository root:

```sh
node .product/evaluations/pre-import-backup-access-v1/independent-run.mjs DIST /tmp/independent-pre-import.json REVISION
```

Uses existing playwright-core/Chromium and a fresh disposable profile; no user data, OS clipboard, dependency or publication changes. Native profiles close in finally. No corrections or reruns were needed for the eight-group result, and all workloads finished before evidence was committed. This is synthetic correctness evidence, not speed, real-user discoverability, satisfaction or screen-reader validation. The original suite's current-library export, actual A→B import and stale-import guards remain separate acceptance gates owned by product management.
