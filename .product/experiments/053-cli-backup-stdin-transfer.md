# 053. Import a CLI backup through an explicit stdin option

Accepted. The tested change is integrated in `80a55dfeeb10419593a7c02d243ef112c73339a6`.

## Evidence and hypothesis

The existing CLI exports a valid backup to stdout, and transferring that payload through an intermediate file preserves exact authored text and alias reuse. Piping stdout to `import -` makes the consumer look for a literal file named `-`. An actual file of that name is a supported existing target. The probes establish an unsupported pipeline workflow and its compatibility constraint. They supply no adoption or demand estimate. [Discovery](../evaluations/cli-piped-import-discovery-v1/)

Add a deliberate `import --stdin` route using the existing backup validator and import transaction. A local script can transfer a backup between explicitly selected libraries with one fewer intermediate file. Preserve literal `-`, ordinary path imports, the local data model and the existing dry-run contract.

## Challenge

Changing the meaning of a bare hyphen would break an observed working filename. Keep the new input explicit, reject combinations with a file before reading either input, and reuse the same JSON parsing, validation and apply path. A valid file transfer remains equally supported. Use a complete pipeline for evidence so producer status and the resulting saved state can be verified independently.

## Criteria to freeze before implementation

1. The packaged CLI can pipe valid `export -` bytes to a deliberate `import --stdin` on a separately configured library. Preserve the exact imported Unicode and line endings, history, settings and reuse, as well as the original library. Verify both process statuses and absence of an intermediate backup file.
2. Dry-run on stdin shows the correct existing summary and leaves an absent target and parent absent. A missing, malformed or invalid payload and conflicting filename plus `--stdin` leave saved data and filesystem entries exact. Check source selection and errors before any mutation.
3. The ordinary file route, literal `-` and explicit `./-` preserve their observed semantics. Record actual CLI fixtures, help text and independent regressions, plus type and package checks. Use only owned local libraries and stream pipes, with no input-device, desktop or clipboard contact.

## Revision after feedback check

The first candidate passed the fixed and independent transfer checks. A separate malformed-stream probe showed that the Node parser error quoted a portion of the synthetic input in stderr. Keep the actionable stdin message and suppress the parser's input snippet on the new stream path. Preserve the current file error contract. Freeze and replay the separate synthetic marker scenario alongside the original suites. [Feedback probe](../evaluations/cli-backup-stdin-v1/independent/stdin-feedback.mjs)

## Decision and learning

The final fixed suite improved from **1/7 to 7/7**, and **20/29 to 29/29** checks. The independent suite improved from **1/5 to 5/5**, and **14/24 to 24/24** checks. Both processes in the transfer finish successfully without an intermediate backup file. Exact Unicode, line endings, history, settings and alias reuse pass. The held-pipe tests verify that conflicting sources and an invalid mode are rejected before EOF. Ordinary file paths and both literal hyphen spellings retain their earlier results. [Fixed evaluation](../evaluations/cli-stdin-import-v1/candidate-final.json) [Independent review](../evaluations/cli-backup-stdin-v1/independent-review.md)

The supplemental malformed-input feedback check moved from **4/5 to 5/5**. The final message remains actionable and prints no supplied snippet. Import dry-run passes **7/7**. The unchanged file-ownership replay records **16/17** because one of the two test processes exited before the peer checked liveness. The peer committed safely and the records remained exact after retry. The separately frozen both-live test passes **8/8** on both the accepted and candidate builds. [Paired observation method](../evaluations/file-reuse-counter-v1/README.md)

**255** unit tests, **12** headless Chromium smoke tests, typecheck and package validation passed. Eight optional IndexedDB tests were skipped. The integrated CLI matched the evaluated build byte for byte. These outcomes establish the available local workflow and its eliminated intermediate file. Real user demand and human task time remain unmeasured. [Integrated verification](../evaluations/cli-stdin-import-v1/integrated-verification.json)
