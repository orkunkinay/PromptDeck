# 028. Offer exact CLI print bytes through an explicit option

## Preregistered hypothesis

An opt-in `print --exact` mode can return the exact UTF-8 bytes of resolved or compiled prompt text, allowing file and stdin round trips without adding a delimiter. The existing default print behavior remains line-framed for both terminals and pipes.

## Evidence and decision boundary

The packaged CLI adds one LF on every stdout call. Four prior actual add/print observations showed an extra LF for text with none, one LF, two LF and a CRLF ending. The current print handler passes its content to that writer, and mocked string-output unit tests cannot observe the framing.

Changing redirected default output would alter established scripts, so this experiment preserves that default in both environments. It adds one explicit option rather than making output conditional on whether stdout is a terminal. Existing authored trailing newlines remain part of the payload. The option suppresses the CLI-added delimiter alone.

## Acceptance criteria

- `print <token> --exact` writes exactly the resolved or compiled UTF-8 bytes with no added prefix, suffix or newline. Empty text succeeds with zero stdout bytes.
- Preserve Unicode, spaces, tabs, trailing whitespace, no final newline, one or multiple LF endings and CRLF text.
- Support the boolean flag before or after the token. Version and variant suffixes keep their existing resolution and exact bytes.
- `--strict` uses existing compilation rules. Supplied values, saved defaults and optional empty values retain their exact compiled output. Missing required values, invalid variable input, absent tokens and lookup errors keep their existing failure status with zero stdout.
- Default print remains payload plus one LF in redirected and actual terminal controls. Default JSON/list/show output and other command behavior remain compatible. Existing mocked clipboard tests must continue passing; this suite does not call the system clipboard.
- An actual add → print --exact → add --file - round trip preserves the body bytes.
- Print and inspection operations do not alter the synthetic library or record usage.
- Evaluate the same packaged-entry-point cases before and after, with an independent byte oracle. Run relevant parser/CLI tests, typecheck and normal CLI packaging before an independent review.

## Experiment, measurement and rollback

Keep the output option within print and its existing CLI IO path. The explicit option should affect only whether print adds a delimiter. Preserve errors, strict resolution and the default caller contract. No dependency, migration or account is required.

Use direct subprocess byte buffers and a disposable local library. Do not trim output or use shell command substitution for payload comparison. Actual pseudo-terminal controls use a private PTY with output post-processing disabled so terminal LF-to-CRLF translation cannot hide emitted bytes. Record that terminal setup alongside the bytes. Revert the implementation if compatibility controls change.

Stop after one scoped framing experiment and its independent byte holdouts. A failing experiment can fall back to correcting documentation while preserving the baseline; it cannot justify silently changing default framing.

## Frozen packaged baseline

The isolated normal CLI build at `164ccc6` satisfies **24/43** fixed expectations. Default output remains payload plus one LF in both pipe and private-PTY controls. Error cases produce zero stdout and preserve their expected exit status. The requested exact mode is absent, so nineteen opt-in byte and round-trip expectations fail. Print and inspection leave the synthetic library checksum unchanged.

The frozen scenario checksum is `57416dadcfae1500ae4747551b16c1c7ac340276bd7afcd3af1feb291d54cc3c`. [Scenarios](../evaluations/cli-exact-output-v1/scenarios.json) · [Baseline](../evaluations/cli-exact-output-v1/baseline.json)

The actual PTY has stdout connected to a terminal with output post-processing disabled. It emitted the same additional LF as redirected stdout. Expected payloads are literal fixture text encoded as UTF-8. JSON compatibility reference bytes were frozen from this baseline before implementation.
