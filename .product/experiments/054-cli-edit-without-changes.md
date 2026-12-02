# 054. Keep an empty CLI edit observational

Discovery is complete. The fixed comparison and product trial are unstarted.

## Evidence and hypothesis

On an existing prompt, actual `edit /empty-edit` with closed stdin exits successfully and reports Updated. It rewrites the saved library and prompt `updatedAt` fields while leaving authored content, metadata, history and settings exact. Title-only and explicit body edits apply their intended changes. Effects on later imports and human workflows were not measured. [Discovery](../evaluations/cli-empty-edit-discovery-v1/)

When direct `edit` receives no authored input, check the exact target on an observational snapshot and explain which options submit a change. Preserve successful lookup and missing-target statuses while avoiding a write or seed. Preserve all explicit edit sources and external-editor behavior. This helps people who omit an edit flag or expect the command to tell them how to proceed. Frequency is unknown.

## Challenge

Distinguish an omitted edit from an explicitly supplied value, including an empty body or selected metadata. A write-mode modifier alone does not supply content. Use the existing exact command, ID and alias resolution, and a readonly snapshot so an empty edit can inspect the expected first-use state without initializing it. Keep the scope to the direct CLI route. [File snapshot experiment](047-read-only-import-preview.md)

## Criteria to freeze before implementation

1. An actual packaged edit with no authored fields reports no changes and names usable edit options for an existing exact command and alias. It exits successfully with exact complete library bytes, prompt/history/settings and directory entries. A modifier-only request remains observational.
2. Exact missing targets retain the current nonzero not-found status. An absent library remains absent during an empty edit, including the planned first-use path. Ordinary first-use and explicit authoring still follow existing initialization and write behavior.
3. Explicit metadata, body from an argument or pipe, deliberate empty content, version creation and external-editor flows preserve existing semantics. Run independent and fixed exact-build tests, types, packages and focused headless checks. Use owned file libraries and closed or controlled stdin, with no desktop input or clipboard contact.
