# Independent exact-output holdouts

These synthetic holdouts supplement the separate frozen 43-case suite. They
preserve the original 17 byte checks and five parser/side-effect checks. The
portable copies were formatted and given provenance metadata; their scenarios,
assertions and recorded results remain equal to the original review probes.

| Source | Byte checks | Parser checks |
| --- | --- | --- |
| `164ccc663d2425de585993e6f383ee6f7f805d0c` | 7/17 | 5/5 |
| `10cc103d66902d94965ef51d0ce76d9d22e9d6b5` | 17/17 | 5/5 |

The four JSON files contain every observation, the full source revision,
SHA-256 hashes of the packaged entry and relevant source files, driver hashes,
and Node version. Source paths are deliberately omitted. The revision is supplied
by the caller; the file hashes identify the bytes actually evaluated.

## Reproduce

From the repository root, use existing dependencies and Python 3 on a Unix host.
Build each isolated source at the indicated revision with its normal
`npm run build:cli` command. Pass its source directory, including the generated
`bin/promptdeck.mjs`, to these drivers:

```sh
PROMPTDECK_EVAL_COMMIT=164ccc663d2425de585993e6f383ee6f7f805d0c node .product/evaluations/cli-exact-output-v1/independent/bytes.mjs /path/to/baseline /tmp/baseline-bytes.json
PROMPTDECK_EVAL_COMMIT=164ccc663d2425de585993e6f383ee6f7f805d0c node .product/evaluations/cli-exact-output-v1/independent/parser.mjs /path/to/baseline /tmp/baseline-parser.json
PROMPTDECK_EVAL_COMMIT=10cc103d66902d94965ef51d0ce76d9d22e9d6b5 node .product/evaluations/cli-exact-output-v1/independent/bytes.mjs /path/to/candidate /tmp/candidate-bytes.json
PROMPTDECK_EVAL_COMMIT=10cc103d66902d94965ef51d0ce76d9d22e9d6b5 node .product/evaluations/cli-exact-output-v1/independent/parser.mjs /path/to/candidate /tmp/candidate-parser.json
```

Read `passed`, `total` and individual results in the generated JSON. The drivers
exit successfully after recording expected baseline failures; a zero process
status alone does not establish that the criteria passed.

## What is measured

`bytes.mjs` invokes the packaged entry with byte buffers. The payload combines
Unicode, combining characters, an emoji sequence, NUL, tabs, spaces, CRLF and two
trailing LF bytes. It checks both flag positions, default framing, explicit false,
empty output, version/variant resolution, strict defaults, optional empty values,
explicit repeated variables, invalid variable-file input and lookup errors. It
also checks exact library bytes after inspection and a real print-to-stdin capture
round trip in another disposable library. Payload comparisons never trim output.

`pty_capture.py` attaches both stdin and stdout to a private PTY and disables
`OPOST`, preventing terminal LF-to-CRLF translation. A concurrent reader drains
output before slave closure; post-exit reads alone lost queued output on macOS
during initial harness development. Both terminal controls keep the same byte
oracles as their pipe counterparts. Timeout bounds detect hangs, not performance.

`parser.mjs` bundles the selected source's exported CLI runner with existing
esbuild. Copy, add, remove and edit with `--exact` before the token must retain
the old parsing failure without opening a library, reading content or copying.
After-token copy preserves its existing ignored-flag behavior using a clipboard
mock. Its error arrays are cumulative within the two copy calls; the before-token
numeric counters and library-byte assertion are captured before the later mock
copy. No system clipboard method is called.

All libraries are synthetic and removed after each run. These checks do not
measure native Windows terminal translation, real-user workflows or adoption.
