# Independent readonly native text-control holdouts v1

Frozen before O59 candidate inspection and before the exact accepted O57 baseline. Four actual packaged MV3 scenarios use isolated headless Chromium, disposable extension/profile/state and owned loopback pages. No physical/global keyboard/mouse, OS focus, native/visible application, user data/profile or clipboard is allowed. All keyboard/input events and focus changes are synthetic DOM operations within headless pages.

The discovery observer is adapted in this separately versioned suite. The content-world prefix forwards actual runtime requests, holds the actual initial PROMPTS_LIST callback and denies all clipboard read/write plus execCommand copy/cut/paste before production content execution. These are test-only boundary changes in a disposable bundle copy. Real background/repository records are seeded/read through the isolated extension options page. A host-owned beforeinput listener can set readonly without preventing default or altering text. It fires before the adapter's later value setter. Every case records exact text, caret, focus, readonly state, beforeinput count, actual extension input count, runtime requests/replies and independently reread persisted counters. Full authored records must remain unchanged.

Cases: a queued textarea Enter becomes readonly during first load; a ready native text input becomes readonly before Enter; a host flips textarea readonly during beforeinput; a blocked action is followed by an explicit writable re-open and fresh Enter. Three blocked cases preserve exact text/caret/focus with zero input/usage/clipboard and no false success. The beforeinput case permits exactly one host boundary notification, never an actual input or usage. Recovery additionally requires an unchanged, no-event/no-usage/no-clipboard blocked checkpoint before re-enabling, then exactly one insertion and one persisted usageCount/useCount increment. This positive reaches the same event and data observers. The loopback hostname and target IDs are asserted for usage and events.

All listed per-case expectations and common runner predicates must pass. Beforeinput and actual input are deliberately separate constructs: calling the former is not counted as a successful mutation. Any clipboard attempt fails these direct-mode cases even if safely trapped. The no-false-success text check detects explicit success wording and complements the exact events/counters; it is not a usability metric. Explicit clipboard/opaque behavior is separately owned in fixed and regression gates, not inferred from this suite. Disabled and arbitrary rich editors are outside these holdouts.

Run only on an approved exact baseline or candidate:

```sh
node .product/evaluations/readonly-browser-insertion-v1/independent/run.mjs SOURCE FULL_REVISION /tmp/readonly-independent.json
```

The 150ms bounded settlement/checkpoint interval is an observation window, not a performance measure. Retain initial observer failures and freeze any correction separately before candidate execution. Natural latency, frequency, actual user intent and satisfaction are unmeasured. No real product state or source is modified.
