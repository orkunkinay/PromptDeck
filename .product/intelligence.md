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
- **Product listing, retrieved 2026-12-01.** The Chrome Web Store listing declares the browser extension's local-first reuse workflow and showed no ratings in the retrieved snapshot. We found no direct feedback suitable for evaluating these experiments. [Chrome Web Store](https://chromewebstore.google.com/detail/promptdeck/ibhheacppbbekiihiabfmplinfopcind)
- **Personal information retrieval research.** Dumais et al. observed that time and people were useful cues for re-finding previously seen information in their system. One PromptDeck hypothesis is that users can recognise recently used prompts more quickly when browsing, while a typed query needs textual relevance first. The study measured a different product and does not validate PromptDeck ranking. [Stuff I've Seen, SIGIR 2003](https://www.microsoft.com/en-us/research/wp-content/uploads/2016/02/gavinj-siscore-sigir2003-final.pdf)
- **Synthetic UX observation.** In the actual Chromium extension, nine unsaved drafts were lost across create, settings and usage refreshes. The main content and some placeholder controls lack accessible names. At 800 px width the manager library occupies roughly the first 360 px and pushes the editor down, with no horizontal overflow observed. Variant-only edits did not update the save indicator. These observations prioritise deliberate error recovery and accessibility checks over visual redesign.
- **Actual interface verification.** Packaged CLI authoring, search, variant/variable rendering and backup round trips ran in isolated file libraries. VS Code 1.147 activated the extension, opened a manager command and saved a virtual prompt document to disk. Visual Quick Pick and webview usability remain to measure. [VS Code host result](evaluations/v1/vscode-host.json)

## Opportunities

Order is qualitative. Give reproduced user harm and cross-surface value more weight than implementation convenience. Use reversibility and regression risk to decide whether an experiment is small enough to run now.

| ID | Problem and evidence | Personas and frequency | Impact, confidence and fit | Effort and risk | Validation |
| --- | --- | --- | --- | --- | --- |
| O6 | Passive manager refresh can discard unsaved work. Reproduced 9/9 in Chromium. | Browser authors, conditional on refresh while editing. Population frequency unknown. | High impact, high confidence, directly affects reliability. | Small for unchanged authoring snapshots, with substantial risk in concurrent-edit handling. | Real browser title/body, variant, placeholder, save, usage and two-tab cases. [Experiment](experiments/002-passive-editor-refresh.md) |
| O1 | History can turn an unrelated query into a successful lookup. Reproduced via actual CLI and shared search. | All retrieval users, conditional on search misses with boosted items. Population frequency unknown. | High impact, high confidence, directly affects faithful reuse. | Small, medium behavioural risk through shared consumers. | Accepted after independent review. [Experiment](experiments/001-search-eligibility.md) |
| O2 | An empty browser palette can consume Enter and Tab without completing an action. Reproduced during independent code review. | Browser keyboard users encountering a miss, frequency unknown. | High impact when a composer action is suppressed, high confidence in mechanism, actual behaviour still to measure. | Small, medium risk around host handlers and first-load state. | Measure native editing/focus on a local fixture and safeguarded prompt insertion, Escape and composition. |
| O3 | CLI strict template guard can silently emit an unresolved template. Reproduced via packaged CLI. | Template users and scripted pipes without variable arguments. Frequency unknown. | High task impact, high confidence in observed mismatch, preserves existing documented promise. | Small effort, medium compatibility risk for scripts relying on the bug. | Explicit no-argument, partial, complete and empty-template subprocess cases. Check stdout and exit status. |
| O4 | Users who remember a line from a prompt may not recover its title. Competitor documentation and adjacent feedback support exploration. | Large-library users, researchers and occasional users. Frequency unknown. | Potentially high retrieval value, medium confidence, strong fit if precision survives. | Medium effort and indexing/performance risk. | Use remembered phrases and distracting duplicates in a new versioned benchmark. Evaluate only after O1. |
| O5 | Rich-editor insertion recovery may be hard to find. Adjacent users reported wrong targets and stale clipboard data. | Power users and native-app users. Frequency unknown. | High consequence, low confidence in PromptDeck-specific prevalence. | Investigate before redesigning. High risk in editor adapters. | Test existing copy/fallback discoverability, destination integrity and actual recovery actions. |
| O7 | The editor gives incomplete feedback for metadata-only changes and lacks accessible names on some inputs. Observed in rendered Chromium manager. | Authoring and assistive technology users. Frequency unknown. | Medium to high task impact, high confidence in observed controls. | Small for naming, medium for change-state semantics. | Keyboard and screen-reader journeys, compare announced names and variant-only save-state. |

Strategic research direction — test whether local, scriptable reuse across applications is a stronger reason to choose PromptDeck than expanding the prompt manager. Start by measuring the capture-to-reuse journey across browser backup and CLI/VS Code imports. Treat inferred demand for cross-surface automation as speculative until supported by observed workflows.

## Deferred proposals and process decisions

- Defer body search and semantic search until remembered-phrase evidence justifies the performance and precision cost. A new index or embedding dependency has little value before basic misses are trustworthy.
- Defer new copy modes until existing recovery paths are evaluated. The product already offers copy shortcuts and fallback.
- Defer direct Frugal integration. Its documented orchestration targets Claude Code hooks, and compatibility here is unverified. Test the smaller process idea of using deterministic probes and targeted independent review before paying for wider evaluations. [Frugal repository](https://github.com/ThomasLangbroek/frugal)
- Keep multilingual composition in regression coverage. The browser already guards composing key events. An adjacent report alone does not warrant a new feature.
- Investigate concurrent CLI and VS Code file edits with the owner's existing integration work before proposing a second locking mechanism. Tracked atomic rename protects file integrity and does not coordinate competing read-modify-write transactions.
