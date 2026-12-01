# CLI exact output v1

This synthetic suite invokes the actual packaged CLI from an isolated source build. Build the selected tracked source with its normal CLI packaging command, then pass that source directory to the runner.

```sh
npm run build:cli
PROMPTDECK_EVAL_COMMIT=<full-revision> node .product/evaluations/cli-exact-output-v1/run.mjs /path/to/isolated/source /tmp/exact-result.json
```

The runner creates disposable libraries and captures subprocess byte buffers. It never trims print output. Fixed payloads and expected output are in scenarios.json, including actual LF, CRLF, tabs, Unicode and trailing whitespace. The result records UTF-8 hex, exit status, stderr and hashes for the packaged CLI, source, scenarios and both driver files.

The 43 fixed cases cover default versus exact output, both flag positions, versions and variants, strict defaults and supplied values, optional empty compilation, error stdout, JSON compatibility, a print-to-stdin authoring round trip and library integrity. JSON output reference hashes were captured from the existing packaged baseline before any product change. The same JSON output is expected when the print-only flag is passed to list or show. Print and inspection cases must leave the library bytes unchanged. The round trip uses a separate disposable library.

Two actual pseudo-terminal controls run through Python's standard-library PTY support. Stdout is attached to a private terminal and output post-processing is disabled. The result records both settings so emitted LF bytes can be compared without terminal LF-to-CRLF transformation. These controls require a Unix PTY. They do not assert a screenshot or a normal terminal transcript.

The baseline at 164ccc6 satisfies 24/43 expectations. Default pipe and terminal framing, errors, JSON output and library integrity pass. Nineteen requested exact-mode expectations are unmet. An unsupported exact flag after the token leaves the existing additional LF, while placing it before the token consumes the token as a flag value. The first-save and compiled payload comparisons use direct byte expectations, not mocked stdout strings.

No system clipboard command is executed. Clipboard behavior remains a separate mocked CLI regression check. Windows terminal translation, real user task time and adoption are unmeasured.
