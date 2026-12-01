# 019 — Preserve deliberate placeholder configuration on import

Status: preregistered; baseline collected, no production change authorized by this record.

## Problem and hypothesis

Direct synthetic CLI evidence: exporting an edited template default and importing with merge-update reports unchanged and retains the old default. A required-field change can similarly leave strict execution failing. Shared backup planning compares title/command/tags/variants and version content, but omits placeholder definitions. The same planner feeds browser and VS Code imports; actual host behavior has not yet been validated here. Population frequency is unknown.

Hypothesis: comparing effective execution/form metadata for existing placeholders will let users deliberately update template configuration while preserving merge-safe local behavior and automatic compatible-history extension. No new UI, dependency, format change, telemetry or broad metadata redesign is needed.

## Frozen evidence and scope

[Suite](../evaluations/backup-placeholder-metadata-v1/README.md), [probe](../evaluations/backup-placeholder-metadata-v1/run.mjs), [baseline](../evaluations/backup-placeholder-metadata-v1/baseline.json). Revision `8ffc38ac814228e42c731bd0d099e04b4513dc74`; fixed packaged 017 source. Thirteen scenarios × two modes, measured through actual CLI. Runtime about 6 seconds; tokens/cost unavailable. Earlier research reproduced the default-only issue; this baseline controls source and expands behavior coverage.

In scope: effective defaultValue, required, inputKind and ordered select options. Normalize absent text kind to text, absent options to empty where irrelevant, absent recent history to empty; object key order is irrelevant. RecentValues are local convenience history and must not alone trigger a conflict or overwrite local history. Generated missing definitions must be compared after normal import normalization, not by raw JSON presence. Preserve actual meaningful empty/default distinctions according to renderer semantics; do not guess equivalence from truthiness.

## Predeclared acceptance matrix

1. Same version history with effective default, required, input-kind or select-option changes: preview reports exactly one prompt conflict, zero unchanged. Merge-safe skips exactly one and preserves local configuration/execution; merge-update deliberately applies imported configuration. `default-only` must print `Hello updated` after update. `required-no-default` must succeed after update and continue failing after safe. Persisted show verifies control metadata not observable in CLI printing.
2. Controls differing only in object key order, recent values or implicit text kind remain unchanged, with no conflict and local recent history retained.
3. Generated missing definitions: effective loss/change of an existing configuration is visible as a conflict; safe preserves local, update uses the normalized incoming definition. Generated definitions that are effectively identical must not produce false conflicts (independent holdout).
4. Compatible-history addition with unchanged existing configuration remains an automatic merge in BOTH modes, not a new conflict. It retains every old version and adds the new version once, keeps valid default selection and introduces the new placeholder definition. In `new-placeholder-history`, strict print must still reject missing `place`; ordinary history prints `Welcome local`. Reject an implementation that blocks this because the incoming variable-key set grew.
5. Added history combined with an effective change to an EXISTING placeholder is a visible conflict: safe preserves the local prompt/history; update deliberately imports incoming history/configuration. No silent discard of imported defaults. This defines a conservative boundary rather than inventing per-field conflict UI.
6. All previews remain byte-nonmutating; all accepted outputs remain normalized valid backups with unique token ownership. Preserve 017 token guards, stale-write checks, replace semantics, untouched fixed v1 and existing backup/core tests. Add independent semantic holdouts before acceptance; implementer cannot self-accept.

Required observables: exact summary counts, skip/replacement counts, persisted definitions/versions/default IDs, CLI strict status/content. Browser actual preview/apply must confirm one same-history change and one new-placeholder compatible-history control. VS Code shares core, but native-host validation availability must be disclosed separately. No latency claim; targeted probe must remain modest (under 30 seconds on the same environment absent contention), with no extra dependencies or whole-library index.

## Decision and rollback

Accept only if every matrix row and required regression gate passes independent review. Revise/reject on hidden configuration loss, false ordinary-control conflicts, blocked compatible history, incorrect preview, mutation during preview or token-ownership regression. Revert scoped production changes if rejected; keep frozen evidence. No retrospective limit or fixture changes. Default-version selection outside compatible history, presets, labels, usage statistics and general backup metadata are separate opportunities.

Expected value: repairs a demonstrated portability contract affecting execution and forms across shared integrations. Confidence high in mechanism, unknown in user frequency; effort small/medium, regression risk moderate because classification gates version merging. The cheap first step is a canonical effective-definition comparison plus explicit history guards, not replacing all metadata comparison with raw serialization.
