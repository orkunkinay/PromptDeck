# 019. Preserve deliberate placeholder configuration on import

The original and asserted baselines are frozen before changing the planner.

## Problem and hypothesis

In the packaged CLI, importing a backup with an edited template default reports unchanged and retains the old default. A required-field change can similarly leave strict execution failing. Shared backup planning compares title/command/tags/variants and version content, but omits placeholder definitions. The same planner feeds browser and VS Code imports; actual host behavior has not yet been validated here. Population frequency is unknown.

Comparing effective execution and form metadata for existing placeholders should let users deliberately update template configuration while preserving Merge safely and compatible-history behavior. Use the existing schema and merge controls.

## Frozen evidence and scope

[Suite](../evaluations/backup-placeholder-metadata-v1/README.md), [probe](../evaluations/backup-placeholder-metadata-v1/run.mjs), [baseline](../evaluations/backup-placeholder-metadata-v1/baseline.json). Revision `8ffc38ac814228e42c731bd0d099e04b4513dc74`; fixed packaged 017 source. Thirteen scenarios × two modes, measured through actual CLI. Runtime about 6 seconds; tokens/cost unavailable. Earlier research reproduced the default-only issue; this baseline controls source and expands behavior coverage.

Compare effective default values, required flags, input kinds and ordered select options. Normalize absent text kind to text, absent options to empty where irrelevant, absent recent history to empty; object key order is irrelevant. RecentValues are local convenience history and must not alone trigger a conflict or overwrite local history. Compare generated missing definitions after normal import normalization. Preserve actual meaningful empty/default distinctions according to renderer semantics; do not guess equivalence from truthiness.

## Predeclared acceptance matrix

1. Same version history with effective default, required, input-kind or select-option changes: preview reports exactly one prompt conflict, zero unchanged. Merge-safe skips exactly one and preserves local configuration/execution; merge-update deliberately applies imported configuration. `default-only` must print `Hello updated` after update. `required-no-default` must succeed after update and continue failing after safe. Persisted show verifies control metadata not observable in CLI printing.
2. Controls differing only in object key order, recent values or implicit text kind remain unchanged, with no conflict and local recent history retained.
3. Generated missing definitions: effective loss/change of an existing configuration is visible as a conflict; safe preserves local, update uses the normalized incoming definition. Generated definitions that are effectively identical must not produce false conflicts (independent holdout).
4. Compatible-history addition with unchanged existing configuration remains an automatic merge in BOTH modes, not a new conflict. It retains every old version and adds the new version once, keeps valid default selection and introduces the new placeholder definition. In `new-placeholder-history`, strict print must still reject missing `place`; ordinary history prints `Welcome local`. Reject an implementation that blocks this because the incoming variable-key set grew.
5. Added history combined with an effective change to an EXISTING placeholder is a visible conflict: safe preserves the local prompt/history; update deliberately imports incoming history/configuration. No silent discard of imported defaults. This defines a conservative boundary rather than inventing per-field conflict UI.
6. All previews remain byte-nonmutating; all accepted outputs remain normalized valid backups with unique token ownership. Preserve 017 token guards, stale-write checks, replace semantics, untouched fixed v1 and existing backup/core tests. Add independent semantic holdouts before acceptance; implementer cannot self-accept.

Measure exact summary, skip and replacement counts, persisted definitions and versions, and strict CLI behavior. Browser actual preview/apply must confirm one same-history change and one new-placeholder compatible-history control. VS Code shares core, but native-host validation availability must be disclosed separately. Run the targeted probe under 30 seconds in the same environment absent contention, using the existing dependencies.

## Decision and rollback

Accept only if every matrix row and required regression gate passes independent review. Revise/reject on hidden configuration loss, false ordinary-control conflicts, blocked compatible history, incorrect preview, mutation during preview or token-ownership regression. Revert scoped production changes if rejected; keep frozen evidence. No retrospective limit or fixture changes. Default-version selection outside compatible history, presets, labels, usage statistics and general backup metadata are separate opportunities.

The observed mechanism affects later execution and forms across shared integrations. User frequency remains unknown. The planner classification gates version merging, so pair an effective-definition comparison with explicit version holdouts.

## Before implementation

The tested browser backup applies the compatible history and creates the new field.
The field's authored imported default becomes empty in both merge modes. Register
that field as a visible control for the same compatible-history guard. The added
CLI assertion reads persisted data and records 10/26. The browser records 0/4
with the same source. [Asserted measurements](../evaluations/backup-placeholder-metadata-v1/)

## Results and decision

**Accepted after revision** at `92833ab` and `b6def09`. Authored changes to a shared placeholder count as conflicts even when the versions are identical. Merge safely keeps local behavior, while Merge and update can apply the backup settings deliberately. Compatible history keeps local definitions for shared fields and carries along the authored definition of a new field in the resulting default.

The fixed packaged CLI comparison improved from **10/26 to 26/26**. Chromium improved from **0/4 to 4/4** with the visible defaults and stored versions checked after reload. The first implementation passed those fixed checks, but independent coverage found two false conflicts for absent versus explicitly empty default values. The field and both renderer paths use equivalent behavior for those two forms. The revision treats them alike while retaining a meaningful difference such as a whitespace value. Independent CLI cases improved from **8/10 to 10/10**, and separate authored-select browser controls passed **2/2**. [Evaluation artifacts](../evaluations/backup-placeholder-metadata-v1/)

The prior token ownership suite stayed at **12/12**, its independent subset stayed at **44/44**, and the browser import freshness checks stayed at **6/6**. The focused 66 tests, typecheck, builds, package policy, Chromium smoke and fixed product suite met their established gates. The planner is shared with VS Code, where this exact import change still lacks a dedicated native host scenario.

## Learning and boundary

A compatible version merge can carry the new text and silently lose its form definition. Read both the rendered field after reload and the actual strict execution. Compare effective renderer behavior, including legacy implicit defaults and negative controls. The accepted scope concerns definitions used by the resulting default version. Presets, version-specific inactive definitions and choosing a different default version warrant their own evidence.
