# Product evaluation v1

This suite uses deterministic synthetic libraries and scripted tasks. Results describe these fixtures and this machine. They provide no evidence of real-user adoption, satisfaction, retention, or unaided discoverability.

Run from the repository after installing its existing dependencies and Playwright Chromium.

```sh
node .product/evaluations/v1/run.mjs "$PWD" /tmp/promptdeck-evaluation.json
```

The runner builds the supplied source's extension into its `dist` directory, bundles its tracked CLI entry point into a temporary directory, launches a fresh isolated Chromium profile, and removes temporary data after evaluation. It uses the supplied source's `node_modules` directory. It never reads the user's saved library. Supply an isolated checkout to evaluate historical source or avoid replacing an existing build. Set `PROMPTDECK_EVAL_COMMIT` to the archive's exact commit when evaluating a source archive. Source hashes also identify the implementation measured. Working-tree runs record the base commit and whether tracked changes were present. The candidate snapshot includes its implementation as a working-tree change.

`baseline.json` measures the tracked source at b87e8c0. The product code at that commit matches the initial application revision 806d83d. The archive excludes pre-existing untracked CLI and VS Code work. `scenarios.json` and its SHA-256 in each result define fixed v1 expectations. Keep failures visible. Add changed scenarios under a new benchmark version after the first experiment is decided.

## Measurements

The ten search cases cover command, alias, title, tag, description, subsequence retrieval, remembered body text, a query with no textual match, ambiguous titles with duplicated content, and slash normalization. Every declared expectation must pass. Body-memory search is an opportunity probe with a known baseline failure. It does not become an acceptance requirement for unrelated experiments.

Libraries contain 100, 1,000 and 5,000 prompts. A popular unrelated prompt has favorite, usage and host usage boosts. Generated entries have repeated descriptions and grouped tags. Data and timestamps remain fixed. The suite warms search five times and samples thirty queries per size, reporting median, p95, CPU time and heap change. Garbage collection can make heap change negative. Timings are descriptive and require repeated independent runs before asserting performance gains.

CLI tasks exercise actual subprocesses for creation with a variable, rendering, backup export/import, missing-token errors, and boosted-library zero-match search. The file library path is always explicit and temporary. The suite avoids the system clipboard.

Browser tasks load the built extension through its native Chromium extension mechanism. Scripted typing verifies textarea and contenteditable insertion on the repository's local fixture. Manager tasks seed IndexedDB as test setup, then use the rendered search textbox and visible results at each library size. Search-to-result timing includes locator and automation overhead. Character counts describe the fixed command sequence. Automated elapsed time includes tool overhead and should never be reported as human task completion time.

## Persona coverage and gaps

| Persona | Representative task | Current coverage |
| --- | --- | --- |
| First-time user | Find and insert a seed prompt | Scripted insertion, unaided discovery unmeasured |
| Casual AI user | Find a prompt by remembered description | Search holdout |
| Software engineer | Create and render a variable through CLI | CLI subprocess |
| Prompt engineer | Recall a command or alias | Search holdouts, live variable dialog unmeasured |
| Researcher | Find text remembered from a prompt body | Search opportunity probe |
| Power user | Search thousands of prompts | Core performance and manager interface |
| Privacy-conscious user | Export and restore an owned library | CLI round trip, permission review separate |
| Non-technical user | Create, organise and recover using manager | Requires observed human study |

Other gaps in the main runner include third-party website editors, browser popup, import error recovery in manager, version/variant interactions, keyboard-only navigation, accessibility technology, visual-quality judgment, browser CPU/memory and concurrent access. Existing technical tests supplement this suite. Inspect the recorded `gaps` and per-task failures before making a product claim.

## Interpreting a run

Exit status reports runner completion and infrastructure errors. Per-scenario `passed` values report benchmark outcomes, including known baseline failures. Compare identical scenario hashes and source hashes before attributing changes. Accept a product experiment only against its preregistered relevant criteria and independent regression review. Preserve unrelated failures as opportunities.

## VS Code host evaluation

Build the existing VS Code extension with its documented commands first.

```sh
npm ci --prefix extensions/vscode --ignore-scripts
npm run typecheck --prefix extensions/vscode
npm run build --prefix extensions/vscode
node .product/evaluations/v1/run-vscode-host.mjs "$PWD"
```

Pass a VS Code CLI executable as the second positional argument and a result path as the third when needed. The default executable on macOS is the installed Visual Studio Code application. The launcher creates a temporary profile, extensions directory and prompt library. It verifies activation and required commands, executes Open Manager, creates a prompt document, edits it through the actual editor, saves through the extension filesystem provider and verifies persisted content. Temporary profile data is removed after the host exits. The result defaults to `vscode-latest.json` next to the runner.

`vscode-host.json` records the initial successful synthetic host check. Opening Manager proves the command completed. Visual rendering, keyboard navigation, Quick Pick selection, insertion into an existing document and real-user usability require further evaluation. This separate probe supplies VS Code integration evidence beyond the main runner's recorded gaps.

## Integrated RSI validation

When an iteration calls for the full product suite and technical gates, run
these commands from the PromptDeck checkout with `source` set to an isolated
tracked-source archive, `revision` set to that archive's commit and
`report` set to the desired JSON path. Link the existing root and VS Code
dependency directories into the archive before the run.

```sh
npm --prefix "$source" run typecheck
npm --prefix "$source" test
npm --prefix "$source" run build:cli
npm --prefix "$source/extensions/vscode" run typecheck
npm --prefix "$source/extensions/vscode" run build
PROMPTDECK_EVAL_COMMIT="$revision" node .product/evaluations/v1/run.mjs "$source" "$report"
npm --prefix "$source" run validate:package
npm --prefix "$source" run test:e2e
```

The v1 runner produces the production browser files that package validation
and Chromium smoke consume. This sequence saves the duplicate browser build
while retaining the explicit TypeScript gate. Choose native host and targeted
behavior probes independently for the product change. [Workflow equivalence experiment](../../experiments/026-validation-workflow-reuse.md)

## Owned Chromium interface checks

Run `python3 .product/evaluations/v1/run-owned-chromium.py EXACT_RELEASE NEW_OUTPUT_DIRECTORY` for a released headless observer. The release pins the supervisor and runner bytes and supplies the outer deadline. The runner receives the release, a new raw output path and a fresh owned profile parent. Publish the profile path before launch in `ownedProfile` or `cases[].profilePath`.

Require the external containment receipt alongside the runner's product score. The supervisor matches each exact profile to a browser process and start time, checks the launcher and browser groups after execution, inspects its own profile parent for residue, and verifies final removal before accepting containment. A failed product prediction can remain a valid observation when the observer and external containment complete. [First containment calibration](../restore-history-with-absent-annotations-v1/independent/containment-calibration.md)
