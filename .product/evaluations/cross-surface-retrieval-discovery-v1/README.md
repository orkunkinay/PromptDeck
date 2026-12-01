# Known-address reuse across surfaces

Read-only synthetic actual-host discovery at audited036source `5d6245396c4fe697e62b84cc874c857b3ea243fb`. [Provenance](provenance.json) records exact CLI/browser/native extension module/source hashes. No product changes, accounts, model calls, user settings/library, clipboard or external publication. One small fixture: canonical `/review-patch`, alias `/gatecheck`, default v2 `KNOWN-V2`, older v1 `KNOWN-V1`, plus an unrelated prompt. Aliases are unique; this is not a duplicate-token or stale-library test.

| Cue | Actual CLI `print --exact` | Browser manager/palette | Native VS Code picker |
| --- | --- | --- | --- |
| `/review-patch` | `KNOWN-V2`, status0 | One prompt hit; inserts exact v2 | Two matching rows (default/v1); default selected and exact v2 inserted |
| `/gatecheck` | `KNOWN-V2`, status0 | One prompt hit; inserts exact v2 | Live query verified;0Results; Enter remains open; Escape leaves document unchanged |
| `/zzqqnope` | No output, status2 | No manager/palette hit; Enter preserves typed trigger | Live query verified;0Results; no insertion |

[CLI/browser raw](parity-result.json), [native host raw](native-result.json), [verified live renderer query/results](renderer-result.json). Browser exact surrounding text is `BEFORE\nKNOWN-V2\nAFTER`; native canonical result matches. Choosing the native historical row would insert `KNOWN-V1`, so exact v2 output establishes the default canonical row was selected, not merely that two rows existed. The adapter's selected token remains canonical `/review-patch`; this tests picker filtering, not an alias resolver failure. Shared CLI/browser exact alias resolution already works.

## Observation method and invalid attempts

[Initial unverified query result](initial-unverified-query.json) falsely appeared to show all cues succeeding. The command-based `executeCommand('type')` driver did not establish that QuickPick received the cue; even absent input could accept the first item. Do not treat this as alias success or compare it as a product improvement. That is why the final probe requires a deliberately absent-cue positive control FIRST, actual input value, visible widget count/rows and unchanged document.

Native CUA binding by installed app path returned the user's unrelated VS Code window, not the distinctive extension test host. No native input was sent to that window. [Blocked launcher](cua-binding-blocker.json) records timeout; its exact temporary-user-data-dir process was terminated by verified PID, and cleanup verified no residual test process. This is an infrastructure limitation, not a product failure.

Safe fallback used a separately launched actual VS Code Electron process with unique temporary user-data/extensions dirs and `--remote-debugging-port` on a fresh loopback port. `/json/list` was verified to contain exact `[Extension Development Host] PD-ALIAS-ISOLATED-n.txt` and the native workbench `vscode-file://.../electron-browser/workbench/workbench.html` URL. Only that renderer was selected. Playwright connected to its localhost endpoint, filled the ACTUAL QuickPick input, read its value and0/2row states, pressed Enter/Escape and acknowledged the extension test harness. This is a native installed VS Code renderer, not a browser mock or OS-native keyboard trial. VS Code1.147.0; renderer target/URL/port recorded raw. Default app/user window was never focused or typed into.

Only the temporary generated extension bundle replaced three clipboard call boundaries with throwing guards; no clipboard path was invoked. Original bundle hash and source/adapter hashes are in native result/provenance. Selection/insertion and QuickPick were real tracked product entry points. Final extension host exited0, test profile/library removed and loopback endpoint closed. Browser parity used actual import UI of the same backup in a separate disposable Chromium149.0.7827.55 profile; browser/server/file library closed/removed. No timing claims.

## Replay

From repository root, in a coordinated native VS Code slot:

1. Start `node .product/evaluations/cross-surface-retrieval-discovery-v1/launch.mjs SOURCE REVISION /tmp/native-result.json` in one process. It writes `/tmp/pd-alias-debug-port` and starts the isolated installed VS Code test host. It is bounded at180seconds.
2. Run `node .product/evaluations/cross-surface-retrieval-discovery-v1/renderer.mjs` in another process. It refuses any endpoint/window without the exact synthetic stage title and native workbench URL; never attach to a default user instance. Shared `/tmp/pd-alias-*` coordination files require an exclusive discovery slot. The renderer records actual query and rows, then lets each test stage finish. Read final native/renderer JSON. If an endpoint cannot be identity-verified, stop without input. On timeout verify/terminate ONLY the process whose exact temporary user-data-dir belongs to this run; never use a broad Code kill.
3. `node .product/evaluations/cross-surface-retrieval-discovery-v1/parity.mjs SOURCE REVISION /tmp/parity.json` runs tracked packaged CLI and small actual browser import/search/palette controls. `SOURCE/bin/promptdeck.mjs` and built extension dist are required. No paid/model/provider website is involved.

Scripts are formatted/parameterized copies of the successful probes, syntax checked without additional app reruns during preservation. Original probe hashes are retained separately from portable script content.

## Competing hypotheses and dated context

H1 (supported for this fixture): known alias is absent from VS Code QuickPick searchable item metadata. Source `buildPromptPicks` exposes command/title/description but not aliases/tags; `pickPrompt` enables description/detail matching. A narrow future experiment could add searchable aliases without duplicating variant/version rows or changing canonical selected tokens. It is NOT accepted here. [Official API](https://code.visualstudio.com/api/references/vscode-api) documents QuickPick matching options; [Quick Pick guidance](https://code.visualstudio.com/api/ux-guidelines/quick-picks) favors concise item metadata.

H2 (unresolved strategic alternative): browser/file-library freshness and path identity may be a larger cross-surface obstacle. Identical fixtures deliberately remove that confound here; no version divergence or sync experiment was performed. Do not infer demand for automatic synchronization or new skill formats.

Primary dated adjacent evidence, accessed2026-12-01: [VS Code1.100, May8,2025](https://code.visualstudio.com/updates/v1_100) documents reusable prompt files; [VS Code1.106, November12,2025](https://code.visualstudio.com/updates/v1_106) adds conversation-to-prompt capture; [Anthropic engineering, October16,2025 with December18 portability update](https://www.anthropic.com/research/equipping-agents-for-the-real-world-with-agent-skills) packages procedural knowledge in portable local resources. These establish adjacent workflows, not PromptDeck adoption, user complaints or satisfaction. No source supports prevalence estimates.

Limits: one alias, two prompts, one native application version, literal body without placeholders. Native Search Prompt and manager-webview search were not separately exercised; actual Insert Prompt QuickPick was. Tags, variant aliases and duplicate ownership are not tested. Product management owns next prioritization and any controlled change.
