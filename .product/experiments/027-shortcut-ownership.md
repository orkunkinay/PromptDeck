# 027. Honor browser-managed shortcut choice

The native shortcut and host baselines preceded this experiment.

## Hypothesis and evidence

When PromptDeck's palette is closed, hardcoded document-capture Cmd/Ctrl+K prevents host search even if Chrome's named shortcut is reassigned. Removing that redundant closed-palette interception, while preserving the manifest/default/native handler, should restore the user's shortcut choice without losing access to settings.

[Versioned evidence and replay](../evaluations/shortcut-ownership-v1/README.md) freezes original source `17b999a12f532c427292125dc98c71478aa0460a`. Actual synthetic host search succeeds 4/4 extension-free and 0/4 with the extension. Actual native Chrome settings clear/reassign changes commands.getAll, but the old chord remains prevented by content code. Purpose-built native CUA in the exact disposable Chromium window fires open-promptdeck once and visibly opens manager. This resolves the earlier protocol-key limitation for default native invocation. The candidate must also demonstrate the reassigned native command. Source shortcut modules are compared against the final candidate before extrapolating the older baseline.

The shortcut is documented and therefore cannot simply disappear or be replaced with a new mandatory chord. Preserve manifest suggested Ctrl+K/Command+K, command name, description and native onCommand handler. Popup manager, options page, palette gear and Ctrl/Cmd+E remain discoverable access paths. Do not add a second preference, migrate storage or take ownership of more host keys.

## Fixed acceptance matrix

1. In an actual disposable Chrome profile, initial commands.getAll retains the baseline default. Native CUA default key on an identity-verified synthetic localhost window opens manager exactly once with exactly one independent onCommand event. Do not count content OPEN_OPTIONS or protocol key injection as native proof.
2. Actual Chrome shortcut settings UI Clear results in an empty binding. With palette CLOSED, both former Cmd/Ctrl+K chords reach the normal host action unprevented in editable and noneditable focus, preserve surrounding draft text and do not open manager. Do not merely alter a temporary manifest as the acceptance oracle.
3. Actual UI assigns another valid chord, verified by commands.getAll. The reassigned REAL native key opens manager once and recorder sees one command. The old chord remains host-owned. Clearing/reassigning must touch only the disposable profile. If native automation identity is ambiguous, defer that gate rather than interact with user Chrome or request OS permissions.
4. Popup Open manager, active-palette gear and active-palette Ctrl/Cmd+E continue to open settings. Normal prompt insertion, Escape and non-owned host keys still work. The baseline already observes popup and Ctrl+E; gear is a required new positive control, not a claimed baseline result. Keep current palette-open K behavior unless separately justified; avoid broad event propagation changes.
5. Preserve 015 observable password/OTP protections EXACTLY: no renderer value reads, input tracking, library loads, usage/clipboard writes or renderer OPEN_OPTIONS calls in old event-level holdouts. Keep all original raw results, fixtures and critical thresholds untouched. Add the separately versioned native-settings-control observation defined in suite README: native assigned settings command may open manager, but still performs zero credential reads/writes. With native cleared, former chord is host-owned in credentials too. Unmarked closed-shadow limitations remain disclosed.
6. Preserve README's default shortcut documentation while explaining browser shortcut configuration through a discoverable native settings path. Do not state defaults always override OS/browser reserved keys. Independent reviewer must verify user choice and access discoverability, including a real reassigned native key.
7. Targeted keyboard/protected-field tests, build/typecheck/package policy, existing smoke and untouched fixed v1 pass. Compare changed source against fixed baseline; no data format, dependencies, clipboard changes, telemetry or backend. All core acceptance rows pass before accepting; no trade of credential safety for convenience.

## Measurement and decision

Metrics are successful host action, defaultPrevented, unchanged synthetic draft, exact native event/open counts, explicit command registration state, settings entry completion and zero protected-field side effects. No latency or usage/adoption claim. Fixed test fixture has ordinary host document handler respecting defaultPrevented; a host capture handler that runs first is not evidence interception is harmless. Avoid manager-count timing races: await recorder/event and visible manager readiness instead of fixed150ms counts.

Reject/revise on native default/custom access loss, host interception after real unassignment, duplicate native opens, undetectable settings paths or changed 015 protections. Revert scoped product change on failure; preserve baseline and failures. One narrow keyboard-owner edit plus documentation is sufficient; do not introduce a shortcut configuration subsystem. Expected effort small, mechanism confidence high, frequency unknown, compatibility risk moderate due documented habit and native-platform variance.

## Primary contextual sources

Accessed 2026-12-01: [Chrome commands](https://developer.chrome.com/docs/extensions/reference/api/commands) documents named shortcuts, shortcut settings and reserved OS/browser precedence; [GitHub command palette](https://docs.github.com/en/get-started/accessibility/github-command-palette) documents Cmd/Ctrl+K and customizable host shortcuts. These official product facts establish overlap and platform mechanisms, not observed GitHub failure, popularity or user demand. No proprietary application is tested or characterized beyond its official docs.

## Results and decision

**Accepted** at `164ccc6`. The page-level shortcut remains available while
the palette is open. With the palette closed, Chrome's native registration
controls whether the shortcut opens the manager. Users can clear or reassign
it through Chrome's extension keyboard settings.

In real macOS Chromium input, the default Cmd+K opened one manager with one
native event. After actual unassignment, the old chord activated the host's
search. Reassigning to Shift+Cmd+Y kept the old chord available to the host and
the new chord again opened one manager with one new event. The local draft was
unchanged. Independent actual Chromium passed **12/12** checks across both
modifiers, editable and noneditable focus, popup, gear, Ctrl/Cmd+E, palette-open
K, insertion and dismissal. [Native record](../evaluations/shortcut-ownership-v1/native-candidate/) ·
[Host results](../evaluations/shortcut-ownership-v1/independent-host.json)

The separate versioned renderer credential evaluation passed **12/12**. Native
Cmd+K while a synthetic password or one-time-code field was focused opened one
manager per input, with zero incremental renderer value reads, library loads,
usage reports, clipboard calls or options requests. The fake values and host
draft remained intact. The initial instrumented run is retained because it
counted a startup request before the interaction. [Credential renderer results](../evaluations/shortcut-ownership-v1/independent-credential.json) ·
[Native credential record](../evaluations/shortcut-ownership-v1/native-credential/)

The integrated archive passed 224 unit tests, 12 Chromium smoke tests, root
and VS Code typechecks, CLI and native builds, production browser and package
policy checks. Six optional IndexedDB tests were skipped. The fixed v1 scores
remained search 9/10, CLI 4/4 and browser 6/6. The measured native browser was
macOS Chromium. Browser and OS reserved shortcuts retain their own precedence.

## Learning

A page keyboard event and a browser-managed command travel through different
paths. Use a passive worker event recorder and actual native input for the
latter. In a side-effect probe, finish and observe initial background work
before measuring the burst of actions caused by a credential interaction.
