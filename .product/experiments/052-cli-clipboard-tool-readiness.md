# 052. Report whether the macOS CLI can find its clipboard tool

Accepted. The tested change is integrated in `a0da74e41222fca6eca9eb7d349731a0471251d0`.

## Evidence and hypothesis

With a controlled macOS subprocess PATH containing no `pbcopy`, the packaged `doctor --json` says clipboard is available. The same CLI's copy attempt fails to find the command and leaves usage unchanged. With a PATH containing only an owned file recorder named `pbcopy`, diagnosis calls the recorder zero times, while one explicit copy records the exact 47-byte prompt and increments usage once. The OS clipboard was inaccessible in both probes. [Discovery](../evaluations/cli-clipboard-capability-discovery-v1/)

Use the selected PATH to verify whether the macOS clipboard command is executable. Align the diagnosis and detected missing-tool copy result, preserve the existing prompt usage semantics, and offer the existing stdout route when copy cannot start. This helps users diagnosing restricted terminal environments. Frequency remains unknown.

## Challenge

An executable's presence is an observable starting condition. The actual copy result still accounts for later executable, display or permission errors. Inspect availability without running the clipboard tool, adding a helper dependency or reaching outside the caller's executable search. Preserve normal copy, PATH order and non-macOS behavior under this trial.

Node chooses the command search path from the child environment and distinguishes an omitted PATH from a supplied one. Preserve the spelling of directory components so the filesystem can resolve symlinks before interpreting `..`. The earlier fixed doctor suite expects the prior platform-only clipboard flag under an empty test path. Preserve its results and record an unchanged replay separately. The independent storage suite allows either boolean and remains the storage regression gate. [Node command lookup](https://nodejs.org/api/child_process.html) [Storage diagnosis experiment](051-read-only-cli-doctor.md)

## Criteria to freeze before implementation

1. Packaged diagnosis with an owned PATH lacking an executable reports unavailable and changes no saved bytes. The corresponding explicit copy exits with the existing failure status, suggests the available stdout route, and records no usage. Exercise a non-executable or directory candidate at the tool name as well as absence.
2. With an owned executable recorder, diagnosis remains observational and one explicit copy writes the exact text once and records one use. A controlled executable that exits unsuccessfully leaves usage exact. Independently verify PATH ordering and supported file resolution with an owned second fixture.
3. Preserve output shape, ordinary prompt rendering, same-file library ownership, and existing Linux and Windows selection behavior. Run fixed and independent exact-build checks plus focused types, package and headless tests. No tests reach the OS clipboard or touch desktop input or focus.

## Decision and learning

The fixed suite improved from **2/4 to 4/4**, with **32/32** checks. The corrected independent suite improved from **4/5 to 5/5**, with **44/44** checks. Missing and unusable candidates report no availability and offer the `print` route on a copy attempt. An owned recorder receives exactly one copy on success. A launched tool that exits unsuccessfully keeps the library and usage exact. Raw symlink and `..` traversal, search order and no invocation during diagnosis all passed. The first faulty script-entry observer and paired correction are preserved. [Fixed evaluation](../evaluations/cli-clipboard-capability-v1/candidate-first.json) [Independent review](../evaluations/cli-clipboard-capability-v1/independent/review.md)

The unchanged earlier fixed doctor suite scored **1/7**, with **22/28** assertions, because its six composite field checks expect the older platform-only flag under an empty PATH. A separate audit compared all **11** successful diagnosis receipts and confirmed exact other fields after normalizing the disposable paths. The unchanged independent storage regression passed **3/3**. **254** unit tests, **12** headless Chromium smoke tests, both typechecks and package validation passed. Eight optional IndexedDB tests were skipped. The exact integrated CLI matched the evaluated artifact. Actual OS clipboard permissions and other operating systems remain outside this measured result. [Integrated verification](../evaluations/cli-clipboard-capability-v1/integrated-verification.json)
