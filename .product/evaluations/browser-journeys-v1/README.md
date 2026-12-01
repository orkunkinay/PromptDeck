# Browser journeys v1

These probes drive the installed PromptDeck extension in isolated Chromium profiles with synthetic data. They record task behavior and error recovery. They cannot measure unaided discovery or real-user outcomes.

Build the selected revision with its normal `npm run build` entry point. Use a separate checkout and build directory for the baseline. Run the same scripts with both build paths.

```sh
node .product/evaluations/browser-journeys-v1/draft-refresh.mjs ./dist
node .product/evaluations/browser-journeys-v1/draft-refresh-holdouts.mjs ./dist /tmp/promptdeck-holdouts
node .product/evaluations/browser-journeys-v1/popup-backup.mjs "$PWD"
```

The refresh scripts accept an optional final repository path for installed Playwright modules. Set `PROMPTDECK_CHROMIUM` to use an alternative Chromium executable for those scripts. The holdout runner writes results and a screenshot to its output directory. Inspect each result because the documented concurrent-authoring boundary is recorded alongside the acceptance cases. The original reproduction reports after-state as JSON lines.

The popup probe opens the extension's actual popup document, checks the trigger hint and enters the manager via its button. It uses the browser download and an isolated upload fixture to exercise export, invalid JSON feedback, safe merge and replace confirmation. The file input visibility check is a keyboard reachability proxy. Operating the native picker and screen-reader testing require further evaluation.

[Recorded results](results.json) preserve the nine draft trials, ten independent holdouts including a known boundary, and the popup and backup observations. The original refresh windows are deliberately fixed. New measurements should preserve them and add coverage in a separate version.
