# Independent locked-editor island holdouts

Six frozen actual-MV3 cases isolate two risks from root-level editing loss. One prospective command range has writable endpoints with a false island strictly inside. Another real Ask→Insert request reaches beforeinput, where the host locks only the selected descendant and deliberately places a newer backward selection elsewhere while the root stays editable. These tests require exact node ownership and persisted usage, rather than relying only on the returned insertion result.

A host Enter handler prevents its own default after receiving a rejected static command. This preserves an exact editor snapshot while separately proving ordinary key delivery. It does not claim a native newline or compare a replayed key. The dynamic case records the exact state immediately after the host hook so an earlier selection cannot overwrite the newer one on rejection.

Adjacent inherited and plaintext writable commands, an explicitly re-enabled child under a false ancestor, and the same Ask/beforeinput path without locking are positive controls. Exact body/caret, locked-neighbor identity and persisted counters prevent an apparent fix by blanket suppression. Re-enabled allowed descendants intentionally change within a false ancestor; immutable sibling markers and ancestor identity/attributes are checked instead of incorrectly freezing that ancestor’s entire text.

The profile contains only synthetic local prompt fixtures installed through the actual manager/background. No runtime reply or usage acknowledgment is mocked. Clipboard APIs are denied in both fixture main world and actual content-script isolated world, with identity and rejection preflights before interactions. No OS input/window/focus, native app, user browser profile or real clipboard backend is used.

The static command is deliberately seeded across owned DOM nodes and recognized through a prepared selection/input. This probes mutation authority, not natural entry into locked text. The beforeinput host lock is an adversarial but valid synthetic host change. Browser observations do not establish natural frequency, user satisfaction, real rich-framework compatibility or assistive-technology speech.

The exact accepted post-O65 artifact and slot release are pending. No browser, baseline, candidate or product experiment has launched at freeze. The eventual runner must require exact bundle hashes, retain first errors/raw snapshots and close profile/server resources in finally. This independent scope does not replace fixed locked-focus/trusted-click discovery cases or unchanged root-lock O65 regressions.

Runner and complete runtime-valid fixture frozen in d053374. Main-world clipboard barriers reuse the existing manager observer helper. The actual content isolated realm has its own runtime-ID-verified barrier and seven-call preflight, with identity/counters sampled after every observation. An actual owned readiness query establishes prompt/settings availability and is dismissed before scored markup; it does not mock transport or usage.

After explicit slot release, run:

```
node .product/evaluations/editable-island-v1/independent/run.mjs /tmp/promptdeck-065-accepted-6P5dt2 72dcbbd199e7764117d7c6a1a3f8b6d6654d7339 bddd0e78e3a8bf5865853cb180a6b39850e2959ec17504f3e987d3b0e6eb4509 OUTPUT.json
```
