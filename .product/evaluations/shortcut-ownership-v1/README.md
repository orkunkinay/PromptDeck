# Shortcut ownership v1

Frozen synthetic actual Chromium evidence from tracked `17b999a12f532c427292125dc98c71478aa0460a`, isolated extension build. No real-user adoption or prevalence claims. Original raw results are unchanged; portable copies of the original probes accept an extension dist argument. Scripts use disposable profiles only and no clipboard.

- `node .product/evaluations/shortcut-ownership-v1/host.mjs <dist> <revision>` writes `/tmp/pd-shortcut-research.json`. Actual host search is a bubble listener respecting defaultPrevented, with focus outside/inside textarea and Ctrl/Meta+K. Extension-free search 4/4; default extension 0/4; temporary copied manifest without native commands 0/4. Popup Open manager and palette Ctrl+E pass 4/4. The manifest-only control is diagnostic, not the final user-preference oracle. Manager-tab counts in default trials used a short wait and are not opening-reliability evidence.
- `node .product/evaluations/shortcut-ownership-v1/native-settings.mjs <dist> <revision>` writes `/tmp/pd-native-shortcut-followup.json`. Actual headful Chrome shortcuts UI clears the command and assigns Shift+Cmd+Y, verified through commands.getAll and input value. Old Cmd+K still reaches host prevented after reassignment. Browser-protocol reassigned shortcut produces zero native onCommand events; this is not evidence that native keys fail.
- Native CUA replay is described below. [Native invocation](native-invocation-baseline.json) recorded exactly one open-promptdeck event and visible manager after an actual native key. [Host](host-baseline.json) and [native settings](native-settings-baseline.json) are frozen raw evidence.

## Native CUA replay

1. Obtain an exclusive browser correctness slot. Start `node .product/evaluations/shortcut-ownership-v1/native-live.mjs <dist>`; process prints readiness, executable path, disposable profile and localhost URL. It records every second in `/tmp/pd-native-027-live.json`, stops after 180 seconds or presence of `/tmp/pd-native-027-stop`, and closes/deletes its own profile. No user browser profile is loaded. A clean stop marker is established by the harness before launch.
2. CUA first call must follow its first-use instructions (`await cua.getState()` or documented entry point). Select the exact reported app path, not user Google Chrome. Bundle ID alone is ambiguous across testing browser installations.
3. Read AX state. Require unique title `PD-NATIVE-027-ISOLATED-LOCAL-TEST`, matching localhost port and synthetic target button. If any identity or permission is uncertain, stop without sending a key. Never accept OS permission prompts or use paste/clipboard.
4. In that verified app use `await app.pressKey('super+k'); await app.getAXState();`. Require visible manager AND independent worker recorder event `open-promptdeck` exactly once. A content-script OPEN_OPTIONS message or manager page alone is insufficient proof.
5. Preserve the raw live JSON, then create the harness stop marker and wait for process exit. Verify all disposable contexts close. For reassigned native invocation, use actual shortcuts UI on the same disposable profile, verify commands.getAll and repeat with the configured chord on the uniquely identified localhost window.

The original CUA run used full app path `/Users/orkunkinay/Library/Caches/ms-playwright/chromium-1228/chrome-mac-arm64/Google Chrome for Testing.app`; derive the path from each replay rather than assuming that installation. Source17b999a default native key is verified; reassigned native invocation is a candidate independent holdout.

## Protected-field oracle v2

Leave all 015 fixtures, raw holdouts and thresholds untouched. Rerun the original renderer-event holdouts: observable password/OTP fields must produce zero extension value reads, snapshot/opaque tracking, library loads, usage records, clipboard calls and renderer OPEN_OPTIONS messages. Event-level host default behavior remains available; the unmarked closed-shadow limitation remains explicit.

Add a separately versioned settings-control observation for REAL NATIVE keys while credential focus is active. A deliberately assigned Chrome command may open the manager independently of the renderer. Identify it through commands.onCommand, and still require zero credential reads/writes and no renderer message. Never lower the original zero-read/no-write protection or treat native manager opening as permission to access the field. With the native binding cleared, old chord must remain entirely host-owned, including observable credential fields.

[Native candidate replay](native-candidate/README.md) records actual default,
clear and reassigned shortcuts. [Native credential replay](native-credential/README.md)
separates assigned browser commands from renderer activity while a synthetic
credential input is focused. `independent-host.mjs` and
`independent-credential.mjs` take the extension dist and output JSON path.
They preserve the previous credential suite and add the versioned renderer
shortcut expectation. [Host results](independent-host.json) ·
[Credential results](independent-credential.json)
