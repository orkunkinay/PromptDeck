# Browser capture to portable CLI reuse discovery

One actual headless browser → downloaded backup → packaged CLI journey succeeded on accepted O70 source `7b163cdc9a0c1051faf1f2dd5bae13e2d1bab229`. The operator authored one synthetic prompt through the manager with a canonical command, alias, variable default and two ordinary Saves. The actual downloaded JSON preserved the saved records and settings. The default CLI import into an owned library succeeded, title and alias searches found the prompt, and strict prints resolved the default, an override and the older version exactly. [Raw journey](discovery.json) · [Source and observer provenance](provenance.json)

## What this adds to existing evidence

O31's saved-export suite already imports seeded browser backups through the CLI and checks file fidelity. The cross-surface retrieval discovery starts from identical fixtures to compare lookup. Repeating either contract alone would add little. This bounded journey instead starts with actual new authoring and follows the normal download artifact into destination help and real terminal commands. It observes the available handoff and its information, without claiming that a first-time person would discover the route.

## Actual path and interface information

The visible source action was **Export backup** under **Backup & migration**. Its surrounding text says to export the local library as a JSON backup and import it on another browser or device. It also says the file contains saved text and settings and should be stored safely. The source surface supplied the canonical `/portable-review-plan` and the browser cue `;;portable-review-plan`. It did not name a terminal import in the observed guidance. [Actual source screenshot](export-handoff.png)

The authoring path used New prompt, Prompt title, Command, Aliases, Prompt content, the accessible **Default value for subject** field, Version note/Changelog and Save. After the first Save, the actual stored v1 body was `Assess {{subject}} carefully.` followed by a local reasoning line. The second ordinary Save made v2 the default and retained v1, both notes, alias `/handoff-check` and the default value `the portable research plan`.

The actual download was named `promptdeck-backup-2026-12-02.json`, 13,909 bytes, SHA-256 `9119a97da0c834290fe472fdf044a34f5fec931b362f84165dababe8ce9ef530`. It contained the five product seed prompts and the one authored prompt. The exact [downloaded bytes](downloaded-backup.json) equal authoritative browser prompts/settings structurally, and exporting left the saved state exact. The runner saved the real browser download to an owned handoff path through Playwright's download API. It did not exercise an OS file chooser or assume a person's download location.

Destination `--help` exposed these actual lines.

```text
import <backup.json> | --stdin  Import a backup file or a complete backup from stdin.
search <query>                Search prompts by command, alias, title, tags, description.
print <token>                 Print resolved prompt content to stdout (pipe-friendly).
--strict                      Fail if required placeholders are left unfilled (copy/print).
--exact                       Print content without appending a newline (print).
--library <path>              Use a specific library file.
--mode <merge-safe|merge-update|replace>   Import strategy (default: merge-safe).
```

The operator supplied the downloaded path and an explicit owned destination path. The actual default merge-safe import reported one added prompt, zero merged/replaced/skipped records and retained six total records including the seeds. The built CLI was supplied by the accepted source archive. Global installation, shell command lookup and unaided interpretation of this help were outside this run.

## Content and metadata outcomes

Both title search and alias search returned **Portable review plan**, canonical `/portable-review-plan`, alias `/handoff-check`, v2 default and two versions. Showing the alias resolved the exact latest raw template. Strict/exact prints returned the following actual outputs without an appended newline.

| Destination action | Actual output bytes | Outcome |
| --- | ---: | --- |
| `print /handoff-check --strict --exact` | 79 | Uses the stored default value and exact current body. |
| Same alias with `--var subject=a new context` | 66 | Uses the supplied value and exact current body. |
| `print /portable-review-plan:v1 --strict --exact` | 71 | Resolves the retained old version using the stored default. |

The original discovery check records **14/15** predicates. The sole failed exact-object equality is an optional usage-field normalization, with browser `useCount` absent and imported `useCount` equal to zero. Every other prompt field is deeply exact, including IDs, title, alias, variable definitions, timestamps, both versions, notes and default version. The existing backup validator explicitly fills both usage-count representations from their counterpart or zero. The [separate fidelity audit](fidelity-audit.json) retains the original failed predicate and verifies the precise one-field difference. This is no demonstrated authored-data loss.

## Strategic interpretation and limits

The existing backup is a working local bridge for reusable authored knowledge, including its history and default metadata. This observation supplies successful execution evidence for that capability. It does not establish that transfer is a frequent job or that people need continuous synchronization.

The handoff still requires an informed choice of export format, downloaded path, destination import and library path. Source wording mentions another browser/device, while destination help supplies the terminal path. That is an observed division of guidance. Whether a concise cross-surface hint would improve first-use completion remains a research hypothesis, with no human failure or comparative UX result in this run. Browser-versus-file library freshness after later edits was not tested.

The browser used explicit headless Chromium with an owned profile and unmodified runtime replies. All manager clipboard APIs, legacy commands and clipboard events were blocked and recorded before product code; zero attempts occurred. CLI commands were help/import/search/show/print only, with an owned empty executable search path that prevents host clipboard-helper discovery. No native app/window, physical device input/focus, authenticated profile, user library, real clipboard or external service was used. All browser/profile/destination-library resources were closed and removed. The synthetic backup and screenshot remain as evidence.

This was one bounded run, without observer repairs, retry, model calls or performance measurements. It provides no population frequency, human effort, time, screen-reader speech, satisfaction or adoption result. No implementation or feature recommendation is included.

```sh
node .product/evaluations/capture-portability-discovery-v1/run.mjs SOURCE FULL_REVISION OUTPUT.json
```

The runner creates `OUTPUT.json.artifacts/` for its actual download and screenshot, and uses a separate disposable profile and destination library. The source must contain built browser `dist` and tracked `bin/promptdeck.mjs`.
