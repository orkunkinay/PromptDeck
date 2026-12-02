# Discovery of trigger ownership across the first settings reply

Status — material discovery only. No product implementation or startup-policy change is included.

## Observed result

The exact accepted O57 production content bundle initially parsed `;;birch` while both runtime reads were pending. Delivering the matching prompt list alone left the palette at Loading prompts. After the controlled settings reply confirmed trigger `@@`, the open palette displayed Synthetic Birch and Enter insert. A subsequent synthetic Enter consumed the event, replaced the old-trigger command with the exact fixture body and emitted one usage message.

The same insertion occurred when Enter was already waiting before the settings reply. Same-trigger and newly typed alternate-trigger controls established successful execution. Disabled-host controls dismissed the palette and retained the exact host text with no usage. A freshly typed `;;birch` after the alternate settings were available also retained its text and emitted no usage. These comparisons isolate an already-open startup command surviving the settings transition. [Complete first receipts](discovery-first.json)

| Controlled settings | Enter timing or later input | Enter default prevented | Exact inserted fixture body | Usage messages |
| --- | --- | --- | --- | --- |
| Trigger `;;` | After settings | Yes | Yes | 1 |
| Trigger `@@` | After settings, original startup `;;birch` retained | Yes | Yes | 1 |
| Trigger `@@`, host disabled | After settings | No | No, original host text retained | 0 |
| Trigger `@@` | Deliberately type `@@birch` after settings | Yes | Yes | 1 |
| Trigger `@@` | Deliberately type `;;birch` after settings | No | No, original host text retained | 0 |
| Trigger `;;` | Enter pending before settings | Yes | Yes | 1 |
| Trigger `@@` | Enter pending before settings | Yes | Yes | 1 |
| Trigger `@@`, host disabled | Enter pending before settings | Yes | No, original host text retained | 0 |

The original host value is exactly `BEFORE\n;;birch\nAFTER`. Successful reuse produces exactly `BEFORE\nBIRCH-EXACT Ω\nUse the saved instructions.\nAFTER`. Every snapshot records the whole value, selection, owned DOM focus, palette visibility/text, pending replies, delivered settings, complete runtime messages and usage-message count. Each dispatched key receipt records `defaultPrevented` and `trusted: false`.

## Reproduction and provenance

```sh
node .product/evaluations/palette-trigger-readiness-discovery-v1/run.mjs SOURCE_DIST b5429fc2d64b3f5d121eac7e1270f9495e3ac1c9 OUTPUT.json
```

The named accepted archive is `/tmp/promptdeck-057-accepted-rkjrbJ`, with `SOURCE_DIST` pointing to its `dist` directory. Before launching Chromium, the runner requires content SHA-256 `afb4d0180b74028153fb587f825ce1e19ad1e1fc2515e69da7b5ef30ffa0fd18`. The first run completed all eight scenarios in Chromium `149.0.7827.55`, with no page errors, guard failures or clipboard-route attempts. No repetition was used to select a favorable run. Runner and scenario hashes are included in the result. [Portable discovery runner](run.mjs) · [Scenarios](scenarios.json)

Each case gets a fresh in-memory headless browser context with zero granted permissions. Only an owned loopback page can load. The production content executes unchanged. A controlled callback runtime independently holds `PROMPTS_LIST` and `SETTINGS_GET`; the settings response is a synthetic authoritative fixture, with no durable browser store or real extension service worker involved. The runner uses evaluate-dispatched DOM input/key events and focus inside the owned DOM. It uses no OS keyboard, mouse, focus control, native UI, user browser profile or real clipboard backend.

All four navigator clipboard methods reject in the owned fixture. Copy/cut through execCommand return false. A six-call preflight verifies both guards before production content runs, and every snapshot verifies their identity and zero subsequent calls. Any guard change, clipboard attempt or observer error stops the discovery and preserves the incomplete report. All contexts, browser processes and the loopback server close in finally blocks.

## Product relevance and limits

The affected persona is a browser prompt reuser with a customized trigger who begins typing before the initial settings response. Frequency is unknown. The observed effect is a replacement from an already-open command parsed with the transient factory trigger. The correctly applied disabled-host response and fresh alternate-trigger controls show that the returned settings do reach the controller.

A counter-hypothesis is that keeping a command begun under an earlier trigger is deliberate continuity. This case begins before the controller knows the saved trigger. The fixed trace establishes that the initial Loading prompts preview subsequently becomes a confirmed selection under different trigger settings. It does not establish actual user confusion, accidental submission, website-specific behavior or prevalence.

The source initializes settings from defaults and refreshes open search results from the existing parsed command. It checks disabled hosts at refresh. Execution retains that command across the pending data read. Those observations explain why the disabled-host controls differ from the trigger transition. [Controller](../../../src/content/index.ts) · [Command grammar](../../../src/content/commandDetection/commandParser.ts)

A narrowly scoped next hypothesis could invalidate an already-open command when the first confirmed trigger no longer owns its text. Same-trigger commands and deliberate new commands would remain executable, with exact host text and zero usage for invalidated commands. Such invalidation would leave any key already consumed during unknown settings consumed. The disabled-host pending-key control demonstrates that distinction. Full startup keyboard policy, automatic key replay, cached settings and broader first-load redesign require separate decisions and evidence.
