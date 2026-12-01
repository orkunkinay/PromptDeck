# 017. Preserve command ownership during backup merges

## Preregistered hypothesis

A backup merge should respect the same case-insensitive command and alias ownership as authoring. A colliding incoming prompt should be shown as a conflict and skipped when another local prompt owns the token through an alias. Routine additions and deliberate updates of the same primary command should still work.

## Baseline and challenge

The packaged CLI rejected an attempt to author a command already owned by another prompt's alias. It planned the same incoming command as a new backup prompt and imported it. The resulting library contained two owners, and exact execution returned the existing prompt's body. The fixed probe covers the three command/alias directions, a same-ID update that collides with a second owner, nonconflicting adds and a normal primary-command update. Five of twelve scenarios passed before implementation. The shared planner feeds CLI, browser and VS Code imports. Only CLI is directly exercised by this baseline. [Fixed baseline](../evaluations/backup-token-ownership-v1/)

Espanso chooses a user-facing disambiguation list for duplicate triggers. PromptDeck already uses unique command ownership when authoring. Preserve that expectation during a merge and report the filtered incoming prompt. [Espanso match documentation](https://espanso.org/docs/matches/basics/#match-disambiguation)

Allow the existing mode to replace its logical owner, identified by ID or matching primary command, when the incoming record has no conflicting token with any other local prompt. When an alias or an unrelated primary owner is implicated, skip the incoming record under both merge modes. An incidental token should not authorize a destructive update to a different local record. The backup's unrelated additions can still apply. Replace deliberately substitutes the whole snapshot. Internal ambiguities in an incoming or already-corrupt snapshot require separate recovery design.

## Acceptance criteria

- All twelve fixed packaged CLI scenarios pass. Preview is nonmutating. The collision counts, application counts, persisted IDs and subsequent exact execution agree. The ordinary authoring collision control is retained.
- Actual browser Import preview exposes the alias or token ownership conflict, which remains skipped when applied. Confirm existing local content and unrelated incoming additions after reload. Do not test against a personal library.
- Independently cover case and optional slash normalization, same-ID update into another primary, owner preservation and standard compatible version merges. Avoid dropping an unrelated owner in Merge and update. Existing exact primary-command update behavior stays intact.
- Build, targeted backup tests, frozen benchmark and Chromium smoke pass. Keep an explicit boundary for duplicate commands inside an imported snapshot. Retain the baseline if the approach is rejected.

## Results and decision

**Accepted** at `8ffc38a`. Both merge modes skip an incoming prompt if a different local owner uses one of its commands or aliases. The preview gives the contested token and the receipt includes the actual skip count. Primary-command changes with a corresponding logical match continue through the existing mode. Distinct additions and compatible version histories keep their normal path.

The fixed packaged CLI improved from **5/12 to 12/12**, and the actual browser import improved from **0/2 to 2/2**. Independent planner and listed CLI cases improved from **22/44 to 44/44** with identical fixtures. Independent Chromium passed **6/6** for visible evidence, exact persisted owners and reloading after both modes. Typecheck, 71 targeted tests, both build targets, package policy, 12 Chromium smoke tests and the frozen evaluation passed at their existing boundaries. [Results](../evaluations/backup-token-ownership-v1/)

The planner now indexes owners once per import. In one descriptive Node fixture, median planning for 5,000 local and 5,000 incoming records dropped from 721.4 ms to 10.1 ms, with the same unchanged and new-record counts. This records planner work only. Browser-render and write timing were outside the measurement. [Planner cost](../evaluations/backup-token-ownership-v1/planner-cost.json)

## Learning and boundary

Check output resolution after import along with the plan and final data. A green import status and surviving local body can hide the wrong executable owner. The ownership guard reserves tokens from the local snapshot. When two incoming records would transfer a token by releasing and reclaiming it in one batch, the guard may skip the claim. An incoming snapshot already containing duplicate ownership remains a separate recovery problem. Independent evaluation reproduced that boundary and found that the guard blocked a third record from joining an existing local ambiguity.
