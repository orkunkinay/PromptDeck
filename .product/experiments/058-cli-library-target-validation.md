# 058. Reject a malformed explicit CLI library target

Accepted. A malformed final explicit library option now fails before command dispatch.

## Evidence and hypothesis

When the last `--library` option had no value, the real CLI chose the library from `PROMPTDECK_LIBRARY`. In the synthetic command `rm /victim --library --yes`, it removed a record from that fallback library and returned success. With a valid explicit target, the same command acts on the selected file. An explicitly empty path can also fall through. The paired discovery verified valid repeated and equals dash paths as routing controls. This matters most when a shell variable is empty or a command is composed programmatically. The prevalence of these invocations among users is unmeasured. [Packaged discovery](../evaluations/cli-library-option-v1/discovery.md) · [Fixed baseline](../evaluations/cli-library-target-v1/baseline-first.json)

Fail immediately when the final explicit library option provides no usable path value. Preserve intentional fallback when the option is omitted, and preserve the current handling of valid paths. This protects users from a different library reading, seeding or writing after they explicitly selected a target.

## Challenge

The generic parser represents a missing value as a boolean, and the library factory treats an absent or empty string as a request for automatic resolution. Distinguish missing and empty explicit values before dispatch. Keep the generic parser and other flags intact. When repeated options end in a valid path, the last specified path continues to apply. Help and version requests remain independent of library setup. Handling dash-prefixed prompt body values is a separate workflow.

## Criteria to freeze before implementation

1. Run the packaged CLI in owned disposable directories with distinct environment fallback and explicit libraries. A missing or empty final library option returns a nonzero status and an actionable path error without a success receipt. Verify exact library files and both targets, with no namespace creation or follow-on operation. Include delete followed by a boolean flag and an absent path at the end of an invocation.
2. Where an ordinary command would read a backup or wait for input, invalid target selection fails before those operations. Use an owned subprocess pipe for the no-wait comparison. Run an independent write with a different operation, and use exact filesystem observations to check a read or diagnostic path.
3. Omitted option, valid separated and equals paths, literal dash-prefixed path in equals form, repeated valid last selection, and help/version keep their existing behavior. A valid final path after an earlier incomplete occurrence still selects that final path. Preserve success and failure receipts for valid invocations.
4. Run exact packaged fixed and independent comparisons, existing CLI safety and transfer regressions, tests and typecheck. Use synthetic input and temporary data, with no native UI, physical input, clipboard or user library.

## Results and decision

The fixed packaged CLI suite improved from 6/12 cases and 26/44 checks to 12/12 and 44/44. Four malformed target forms had removed the synthetic fallback prompt. The independent suite improved from 9/14 cases and 81/103 checks to 14/14 and 103/103. Both malformed Replace imports previously replaced the fallback library. Invalid print and doctor commands accessed fallback data, and an invalid stdin import attempted to read its owned pipe.

The accepted guard stops each observed invalid invocation with status 1 and path guidance. The independent watcher saw zero watched target or backup accesses. The malformed private-pipe invocation exited before reading or receiving input. Valid private stdin, deliberate environment fallback, explicit selection, repeated last-value behavior, dash paths and help/version keep their recorded behavior.

Commit `641037c` integrates the guard. Its CLI bundle matches the independently tested candidate. Export destination, delete confirmation, observational edit, diagnosis and piped backup controls passed. Root typecheck and 257 unit tests passed with eight optional IndexedDB tests skipped. The browser content artifact is unchanged. Malformed separated content values are tracked separately.

[Fixed results](../evaluations/cli-library-target-v1/) · [Independent results](../evaluations/cli-library-target-v1/independent/) · [Integration receipt](../evaluations/cli-library-target-v1/integrated-verification.json)
