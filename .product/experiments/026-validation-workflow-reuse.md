# 026. Reuse the exact product evaluation build for later validation

## Preregistered confirmatory hypothesis

In a frozen isolated source archive, the two production Vite builds inside the existing v1 product evaluation can provide the raw extension artifact for package policy and E2E checks. With an explicit root TypeScript gate retained, omitting the separate `npm run build` should remove one repeated TypeScript process and two repeated production Vite processes while preserving all declared gate outcomes and artifact bytes.

The candidate is a documented validation workflow. This experiment proposes no product source, package script, benchmark assertion or workflow automation change.

## Discovery evidence

The v1 runner directly invokes the same two production Vite build commands as `npm run build`, while that npm script also repeats the explicit TypeScript check. The CLI package build emits a standalone executable and the VS Code typecheck/build operate on a separate extension. Those gates remain distinct.

Package policy validation removes four unused public assets from dist, so raw and post-validator artifact bytes require separate comparisons. Place v1 before package policy and E2E in both arms. The control additionally invokes `npm run build` before the v1 runner. Both arms therefore feed E2E the same prepared artifact rather than rebuilding it afterward.

One exploratory pair at `070a28f` ran candidate first and control second. Candidate gates totalled 24.315 seconds, while the control totalled 19.963 seconds. The extra build in the control took 2.949 seconds. Other gate timings varied more than that difference. Filesystem and runtime caches were not cleared, and unrelated background test activity was observed. This pair supplies no wall-time speed gain.

Both arms passed 217 unit tests with six skips, 12 Chromium E2E tests, the package policy, the standalone CLI build and VS Code typecheck/build. Their fixed v1 summaries were search 9/10, CLI 4/4 and browser 6/6 with the same scenario checksum. The known search failure was preserved.

All 29 raw dist files and all 25 prepared files matched in names, modes, lengths and SHA-256 checksums. The standalone CLI and complete VS Code dist also matched. The control's initial build and its subsequent v1 rebuild had identical raw bytes. [Discovery record](../evaluations/workflow-reuse-v1/discovery.json)

## Confirmatory criteria

- Run both workflows on separate extractions of one exact tracked archive, with the same existing dependency directories and declared Node version.
- Retain the explicit root TypeScript check, full unit suite, standalone CLI package build, VS Code typecheck/build, unchanged v1 product suite, package policy and Chromium E2E suite. Compare their actual unit pass/skip counts and E2E count.
- Preserve the exact v1 revision, source hashes, scenario hash, search ranks and results, CLI outcomes, browser outcomes and performance sample coverage. Keep known failing scenarios visible.
- Compare complete raw dist and post-validator dist artifact entries and bytes. Compare standalone CLI bytes and executable mode, and the complete VS Code dist.
- Verify that the tracked source inputs remain identical through both arms. The omission must remove only the duplicate root build, which contains one additional TypeScript check and two additional production Vite processes.
- Run one counterbalanced confirmatory pair with control first after the active product checks release the heavy-test slot. The portable runner adds source-input checksums to the discovery method. Independent review must verify both the retained gates and the artifact comparison before any workflow recommendation is adopted.
- Treat wall time as diagnostic. No elapsed-time improvement threshold or general speed claim is part of acceptance.

## Stop rule and decision scope

Stop after the exploratory pair and one counterbalanced confirmatory pair. A gate failure, missing count, changed source input, altered scenario or byte mismatch rejects equivalence and requires investigation before adoption. Do not repeat timing until a favourable result appears. A documented infrastructure retry must preserve the failed attempt and its reason.

Keep any accepted recommendation to the manual RSI validation order. Native VS Code host scenarios, targeted CLI behavior probes and other surface-specific evaluations remain separate checks selected for the product change. The frozen v1 runner does not cover those native workflows. This experiment does not replace them or change CI requirements.

## Results and decision

**Accepted for the manual integrated RSI workflow.** The existing v1 evaluation
already builds the production manager and content script. The documented
sequence keeps its explicit root typecheck and uses the resulting browser
artifact for package policy and E2E. It removes one repeat TypeScript process
and two repeat Vite builds. Packaged CLI, VS Code typecheck and build, full unit
tests and fixed product checks stay in the workflow. [Integrated sequence](../evaluations/v1/README.md)

The discovery and counterbalanced runs reproduced equivalent complete raw and
prepared browser artifacts, standalone CLI bytes and mode, VS Code dist, source
inputs and fixed product outcomes. Both arms in the confirmatory pair passed
217 units with six optional skips and 12 Chromium smoke tests. Search remained
9/10, CLI 4/4 and browser 6/6 at the same v1 scenario hash. The independent audit
passed **7/7**, including rehashing the prepared artifacts on disk.
[Counterbalanced pair](../evaluations/workflow-reuse-v1/counterbalanced.json) ·
[Audit](../evaluations/workflow-reuse-v1/independent-audit.json)

| Order | Full gates with repeat build | Full gates with reuse | Measured repeat build |
| --- | ---: | ---: | ---: |
| Reuse first | 19.963 s | 24.315 s | 2.949 s |
| Control first | 23.859 s | 17.682 s | 2.738 s |

Timing changed direction between pairs. The decision rests on the verified
reduction in process count and equivalent artifacts and gates. Targeted
behavior probes and native host journeys keep their own checks and evidence.
