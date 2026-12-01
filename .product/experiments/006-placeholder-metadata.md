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

## Pre-acceptance challenge

The first implementation moved all normalization after editing versions. Independent source review identified a compatibility risk: minor saves with an invalid default-version reference previously selected the first available version before applying content. Preserve that normalization behavior. Revise only the metadata source used after content takes effect, using the submitted definitions rather than the already-pruned intermediate definitions. This keeps fallback selection and collision behavior on the established path.

The first fixed probe also exposed a transport issue in the test harness for the `__proto__` property. Pass runtime fixture messages across Playwright as JSON text and parse them inside the browser before calling the extension API. Regenerate the baseline and candidate with unchanged expectations so serialization cannot hide metadata from the repository.

## Results and decision

**Accepted after revision.** Implementation `31e0393` uses the submitted variable definitions when normalizing the edited content after either a major or minor save. The existing initial normalization still repairs a missing default-version reference before applying the edit. Only two operands changed in the repository save path.

| Synthetic evaluation | Before | After |
| --- | ---: | ---: |
| Fixed browser and runtime cases | 3/9 | 9/9 |
| Independent UI cases | 12/18 | 18/18 |
| Independent saved-data contract holdouts | — | 4/4 |

The fixed suite drove a first save through the manager, reloaded the page and checked the saved default. Runtime cases checked complete definitions, old and new version content, removed placeholders, direct creation, no-content saves and object-property names. The independent review added ordinary and object-property names through actual major and minor UI saves, and checked the existing invalid-default fallback. The active content still determines the current definition set.

The isolated tracked build passed typecheck, 165 unit tests, package validation and 12 Chromium smoke tests. Four existing optional IndexedDB unit tests skipped. No dependency, migration or permission change was introduced. [Fixed browser evidence](../evaluations/placeholder-metadata-v1/)

## Learning and limits

The first implementation passed the common authoring cases and changed a separate normalization fallback. Independent review rejected that breadth before acceptance. Reusing the submitted definitions at the final content boundary preserves the same user outcome with a smaller compatibility surface.

For special object-property names, transport fixture input and observations as JSON text across the browser automation boundary. An automation object serializer dropped the `__proto__` key and initially made working stored metadata look missing. Baseline and candidate were rerun with the same case expectations after correcting transport.

These are synthetic local-library results. They do not measure user satisfaction, human completion time, screen-reader behavior or concurrent conflicting edits.
