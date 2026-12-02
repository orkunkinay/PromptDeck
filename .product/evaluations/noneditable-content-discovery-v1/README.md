# Dynamic noneditable content discovery v1

Synthetic actual production content at accepted`4fd8c59569265945deafdf6d7e9779b6b9cb5b89`, archive`/tmp/promptdeck-063-accepted-x67ZEm`, verified content SHA256`bec50d56771f8be7d5aae62ec46385840144ef7346cef41ce3ad43bef5113bab`. Seven bounded discovery probes, not a preregistered acceptance suite or real-user evidence. Explicit headless Chromium, owned loopback/profile, all clipboard APIs and legacy copy/cut/paste intercepted before loading bundle. Runtime list/settings fixed and usage acknowledgements mocked; outgoing usage is not persisted counters. No actual desktop/OS input/focus/clipboard, real data or external service.

```sh
node .product/evaluations/noneditable-content-discovery-v1/run.mjs SOURCE REVISION OUTPUT.json
```

Every action waits for actual settings request and visible-ready palette in the synthetic page, types a trigger via owned DOM events and then explicitly dispatches Enter. Existing contenteditable has tabindex0, remains actual active element and selection is captured by node/offset. Rich probes add ProseMirror class to select the production rich adapter; no actual ProseMirror editor framework is claimed. Writable and host-veto controls use the same observers. All results captured after200ms, which bounds observation rather than proving future absence. Nested contenteditable=false is deliberately omitted because meaningful owner/focus semantics need separate investigation.

## Direct observations

- Generic beforeinput handler sets contentEditable=false without modifying text or cancelling. Extension changes `;;alpha` to exact`BODY_alpha` while `isContentEditable` is false, changes selection, emits one host input and one outgoing Alpha usage request. No clipboard attempts. This is direct DOM mutation after the host becomes noneditable.
- Rich beforeinput handler makes the same change. Text stays exact and usage/input stay zero, but selection changes from collapsed end to selected text0..7, and three clipboard attempts occur, all blocked by owned guards.
- Generic/rich ready-then-noneditable leave exact text, selection and focus, but each attempts navigator.write, legacy copy and navigator.writeText. No usage/input. This is attempted implicit transfer, not demonstrated OS clipboard disclosure.
- Generic/rich writable controls both insert exact BODY_alpha, remain editable, record one outgoing usage and zero clipboard attempts. They emit two host input events (browser-native plus adapter event), which is recorded without assuming a new regression.
- Generic preventDefault veto preserves exact text/selection/focus and zero input/usage, with the existing three blocked clipboard fallback attempts. This established compatibility behavior is distinct from dynamic loss of editability.

Accepted source `src/content/insertion/insertionService.ts` captures contenteditable selection and dispatches beforeinput, then calls editor API or generic Range deletion/insertion without a renewed native contenteditable check. Generic fallback can therefore mutate a now-noneditable DOM. Adapter selection relies on current isContentEditable/nearest true ancestor, and unavailable adapters can reach existing clipboard fallback. These explain observed behavior; no implementation is included.

Potential opportunity: treat an observed editable→noneditable native DOM transition as stale ownership before both direct mutation and implicit fallback, preserving host selection, while retaining writable and established veto/explicit clipboard behavior. Frequency, actual framework behavior, natural state timing and nested islands remain unknown. Full first raw/readable receipts preserve before/after HTML/selection/events/guarded attempts and exact hashes. No reruns or observer repairs. Browser context/server closed and owned profile removal verified.
