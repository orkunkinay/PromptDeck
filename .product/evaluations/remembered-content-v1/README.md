# Remembered content v1

This synthetic learning suite studies a browser-manager content retrieval gap. It does not change product code. The existing v1 suite remains the regression baseline, including its unresolved single-word body-memory scenario.

Run against an independently built extension and its source archive.

```sh
PROMPTDECK_EVAL_COMMIT=<full-archive-commit> node .product/evaluations/remembered-content-v1/run.mjs /path/to/source /tmp/remembered-result.json /path/to/dist
```

The source path supplies the shared search implementation and source hashes. The extension path must be built from that source. The script uses the repository's installed esbuild and Playwright modules. It bundles the source metadata search into a temporary directory and creates a disposable Chromium profile. Synthetic prompt rows are installed directly as fixture setup, then the rendered Search prompts control receives each query. The probe closes the browser and removes its temporary profile.

scenarios.json defines eighteen cases. Seventeen exercise the rendered manager. Metadata rows must preserve their baseline order, with content-only rows appended. Literal content matching trims and collapses whitespace and ignores case. Content additions require at least two tokens and exclude queries with a leading slash. Effective content uses the selected default version and falls back to the first version when necessary. Stale body, old versions and variants are negative controls. These limits belong to this experiment.

The fixtures include duplicate prose and 100, 1,000 and 5,000 prompts with defaults of at least 4,096 characters. The largest fixture contains about 24 million default characters. Node measurements warm up five times and sample twenty calls for each query. A deliberately simple reference content scan normalizes all bodies on every call. It supplies a cost comparison and expected match oracle. It is evaluation code. Browser measurements include automation and two animation frames, while Node CPU/heap exclude browser processes.

baseline.json records source a403aab. Source hashes identify the actual measured files. The baseline finds the correct content additions in none of the eight development cases, while nine existing/negative manager cases pass. The unindexed reference scan is substantially more expensive than metadata search at 5,000 prompts. Its measured cost motivates an explicit responsiveness guard before implementation.

The [independent holdout protocol](reviewer-protocol.md) requires separately authored and frozen reviewer queries. The development corpus does not serve as its own independent holdout. Both sets must retain any difficult or failed cases.

The candidate component probe is separate from the frozen baseline runner. Run it with garbage collection exposed to measure the actual manager helper, metadata object parity and retained heap after collection.

```sh
node --expose-gc .product/evaluations/remembered-content-v1/measure-manager-search.mjs /path/to/source /tmp/manager-component.json
```

The component does no one-time content-index preparation and keeps no content cache. The measured implementation scans lowercased effective content with an escaped literal token expression joined by whitespace runs. This avoids allocating a normalized whitespace copy for every record.

The recorded Chromium input observation shows why input methods belong in evaluation evidence. Playwright fill turns the newline in the frozen query into a space. Direct assignment to the same HTML input value removes the newline and joins two tokens. The candidate does not special-case either query. [Input observation](input-normalization.json)

The candidate was reverted after independent fresh-workload measurements exceeded the registered common-phrase cap. The fixed warmed runner passes are preserved. In cost-review.json, the independent raw samples' passed field describes row-count correctness. Compare elapsedMs separately with the 500 ms guard. Reconsider retrieval only through a separately registered performance experiment and retain this failure.
