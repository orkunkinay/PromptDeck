# Product intelligence

## Product baseline

The original product was a Chrome command layer for recovering prompts scattered across notes, documents and chat histories. The tracked source now has four entry points.

| Surface | Tracked implementation | Boundary |
| --- | --- | --- |
| Browser | MV3 service worker, IndexedDB/Dexie repository, options manager, popup and content script | The browser profile owns its library. Generic editor insertion has a clipboard fallback. |
| Terminal | `src/cli/index.ts` and `src/cli/run.ts` bundle as `bin/promptdeck.mjs` | Supports authoring, lookup, variants, variables, file backups and clipboard operations. |
| VS Code | `extensions/vscode` bundles a host and manager webview | Native Quick Pick uses editor matching. The webview uses shared search. |
| Desktop clipboard | CLI copy/pick with native clipboard tools | No standalone desktop application. |

`src/core` implements the file library, path rules and resolution for the tracked terminal and editor integrations. `src/shared` provides models, backup planning and validation, search, rendering inputs and version/variant logic. Backup import/export bridges the browser and file stores. There is no implicit cross-store propagation.

Recent history prioritises dependable trigger behaviour across rich editors and correct command/alias authoring. The checkout at the start of this run also contains a separate untracked CLI/VS Code implementation and fixtures, including generated bundles. The tracked source and its documented build entry points are the comparison baseline. The untracked work belongs to the workspace owner.

## Evidence log

- **Repository observation, base `806d83d`.** An unrelated search can surface a favorite, frequently used prompt or host preference due to boosts applied before filtering. The tracked packaged CLI printed a synthetic favorite's body for `/qqzx-rsi-404` with exit 0. The same query returned no results before the library had that favorite.
- **Repository observation, base `806d83d`.** Search indexes title, command, aliases, tags and description. Prompt bodies and versions are not searchable. Terminal `print --strict` without any variable arguments returned exit 0 and emitted unresolved placeholder text in a synthetic library.
- **Competitor behavior, 2026-12-01.** Raycast adjusted search ranking so a more specific query can outrank a frequently used partial match. Its snippet search documents body search alongside names and keywords. [Raycast changelog](https://www.raycast.com/changelog/macos/2-14) · [Raycast snippets manual](https://manual.raycast.com/snippets)
- **Adjacent user feedback, individual reports.** An Espanso user described difficulty recalling long trigger names. Other users reported unintentional insertion during CJK composition and clipboard/focus failures. These reports show plausible failure modes and cannot establish PromptDeck frequency. [Espanso #1121](https://github.com/espanso/espanso/issues/1121) · [Espanso #2687](https://github.com/espanso/espanso/issues/2687) · [Espanso #2809](https://github.com/espanso/espanso/issues/2809) · [Espanso #2270](https://github.com/espanso/espanso/issues/2270)
- **Repository observation, 2026-12-01.** The public issue tracker showed zero open and one closed issue in a visual inspection. Public issue count gives no estimate of how often users encounter the observed failures. [PromptDeck issues](https://github.com/orkunkinay/PromptDeck/issues)

## Opportunities

Order is qualitative. Give reproduced user harm and cross-surface value more weight than implementation convenience. Use reversibility and regression risk to decide whether an experiment is small enough to run now.

| ID | Problem and evidence | Personas and frequency | Impact, confidence and fit | Effort and risk | Validation |
| --- | --- | --- | --- | --- | --- |
| O1 | History can turn an unrelated query into a successful lookup. Reproduced via actual CLI and shared search. | All retrieval users, conditional on search misses with boosted items. Population frequency unknown. | High impact, high confidence, directly affects faithful reuse. | Small, medium behavioural risk through shared consumers. | Fixed misses and matching scores, real browser and CLI checks, boost-free differential holdout. |
| O2 | An empty browser palette can consume Enter and Tab without completing an action. Reproduced during independent code review. | Browser keyboard users encountering a miss, frequency unknown. | High impact when a composer action is suppressed, high confidence in mechanism, actual behaviour still to measure. | Small, medium risk around host handlers and first-load state. | Measure native editing/focus on a local fixture and safeguarded prompt insertion, Escape and composition. |
| O3 | CLI strict template guard can silently emit an unresolved template. Reproduced via packaged CLI. | Template users and scripted pipes without variable arguments. Frequency unknown. | High task impact, high confidence in observed mismatch, preserves existing documented promise. | Small effort, medium compatibility risk for scripts relying on the bug. | Explicit no-argument, partial, complete and empty-template subprocess cases. Check stdout and exit status. |
| O4 | Users who remember a line from a prompt may not recover its title. Competitor documentation and adjacent feedback support exploration. | Large-library users, researchers and occasional users. Frequency unknown. | Potentially high retrieval value, medium confidence, strong fit if precision survives. | Medium effort and indexing/performance risk. | Use remembered phrases and distracting duplicates in a new versioned benchmark. Evaluate only after O1. |
| O5 | Rich-editor insertion recovery may be hard to find. Adjacent users reported wrong targets and stale clipboard data. | Power users and native-app users. Frequency unknown. | High consequence, low confidence in PromptDeck-specific prevalence. | Investigate before redesigning. High risk in editor adapters. | Test existing copy/fallback discoverability, destination integrity and actual recovery actions. |

Strategic research direction — test whether local, scriptable reuse across applications is a stronger reason to choose PromptDeck than expanding the prompt manager. Start by measuring the capture-to-reuse journey across browser backup and CLI/VS Code imports. Treat inferred demand for cross-surface automation as speculative until supported by observed workflows.

## Deferred proposals and process decisions

- Defer body search and semantic search until remembered-phrase evidence justifies the performance and precision cost. A new index or embedding dependency has little value before basic misses are trustworthy.
- Defer new copy modes until existing recovery paths are evaluated. The product already offers copy shortcuts and fallback.
- Defer direct Frugal integration. Its documented orchestration targets Claude Code hooks, and compatibility here is unverified. Test the smaller process idea of using deterministic probes and targeted independent review before paying for wider evaluations. [Frugal repository](https://github.com/ThomasLangbroek/frugal)
- Keep multilingual composition in regression coverage. The browser already guards composing key events. An adjacent report alone does not warrant a new feature.
