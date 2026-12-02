# 053. Import a CLI backup through an explicit stdin option

Discovery is complete. The fixed comparison and product trial are unstarted.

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
