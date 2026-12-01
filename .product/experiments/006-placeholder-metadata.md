# 006. Preserve newly authored placeholder metadata on the first save

## Preregistered hypothesis

If the browser repository normalizes variable definitions against the effective saved version after applying a content edit, defaults and other definitions entered for new placeholders will survive the first save. The current save normalizes against the prior default version first and discards definitions that appear only in the submitted content.

## Baseline and challenge

The prior browser probe at `1095ab5` preserved a newly added placeholder in the body and dropped its default on first save. Saving the same default after the placeholder already existed retained it. This affects the browser's normal authoring path and its backing runtime save contract. Existing content without an edit still needs normalization against the chosen default version.

Moving normalization to the effective saved snapshot is smaller than merging definitions from every historical version. The active default content defines the metadata set. Historical versions and variants keep their existing resolution semantics. No migration is required.

## Acceptance criteria

- Creating a prompt through the actual manager and entering a new placeholder's default before Save retains the body and default after reload.
- Adding a placeholder through ordinary major and minor saves retains submitted default, required flag, input kind, options and recent values when supplied through the existing runtime contract.
- Existing definitions remain intact when their placeholders remain in the effective content. Removed placeholders are excluded from the current definitions.
- Major saves create a new default version and preserve the previous version content. Minor saves keep the existing version count and update only its default version body.
- With no content edit, normalization uses the selected default version. It must not retain definitions solely because the old body or a nondefault version mentions them.
- Ordinary and supported object-property names work, including `constructor` and `__proto__`.
- Typecheck, build, relevant existing storage/versioning/compiler tests and the fixed synthetic browser cases pass. Independent review must challenge the actual saved data and reload behavior before acceptance.

## Experiment and rollback

Apply version creation or modification before the existing normalization call, then run command collision checks and the atomic database write through their existing path. Keep the change in the browser repository. Validate against an isolated historical build and an isolated candidate build with fresh Chromium profiles and synthetic prompt data. Revert the implementation commit if criteria fail.
