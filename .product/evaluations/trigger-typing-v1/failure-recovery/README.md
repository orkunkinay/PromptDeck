# Separate O71 settings failure and external recovery holdout

Revise first candidate4356493d0a81af4a9908b9829e2b1f21a344d88c. It retains the failed local trigger draft correctly, but ignores a subsequent real externally confirmed trigger/theme. A genuine retry then restores the desired trigger while reverting the unrelated external theme. Main fixed/independent O71 scores remain unchanged by this separate scenario.

The holdout and observer were frozen in66f2a29 before candidate execution. Exact accepted O70 baseline7b163cdc9a0c1051faf1f2dd5bae13e2d1bab229 and the exact first candidate each run once in a fresh owned actual-MV3 profile. There are no observer exceptions or clipboard calls. Both profiles close and are removed. No favorable rerun or criterion change occurs.

## Actual state trace

| State | Baseline local field / theme / cue prefix | First candidate local field / theme / cue prefix | Actual saved state |
| --- | --- | --- | --- |
| Initial confirmed | `;;` / light / `;;` | `;;` / light / `;;` | `;;`, light |
| Local `@!` save rejected without dispatch | `;;` / light / `;;` | `@!` / light / `;;` | Still `;;`, light |
| Other owned page actually saves `::`, dark | `::` / dark / `::` | `@!` / light / `;;` | `::`, dark |
| Genuine select-all/retype `@!` retry | `::!` / dark / `::!` | `@!` / light / `@!` | Baseline `::!`, dark; candidate `@!`, light |

The one local initial save receives an explicit owned handler-failure response and is never sent to the background. Actual persisted settings remain exact at that boundary. All other requests pass through unchanged. The external page uses the real SETTINGS_SAVE handler, and independent SETTINGS_GET establishes the confirmed `::`, dark values before retry. The local manager emits no further save while reconciling that change, so its stale cue/theme cannot be attributed to a new local write at that stage.

The candidate later sends actual retry preferences containing stale light theme and really stores them. This is an unrelated confirmed setting being lost, rather than only a stale visual control. The saved cue correctly reflects the actual state after retry but was false before retry, when the backend already confirmed `::` and the manager still displayed `;;`.

The baseline separately exposes existing shortcomings: it loses the failed draft, produces an unhandled owned rejection in its page-error log, and sequential retry can build `::!` instead of `@!`. It does reflect the real external `::`/dark change and retains dark across retry. The combined external-state predicate includes retaining the local draft, so its false baseline result must not be misread as baseline cue/theme refresh failure.

## Source diagnosis and recommendation

The candidate keeps a full settingsDraftRef after failure. Its load function skips confirmed settings whenever that ref exists. The Sidebar displays the entire draft object, so an unedited theme stays stale too. Later updateSettings derives a full save from that stale draft and overwrites actual externally confirmed fields. This source behavior matches the real request/response and storage outcomes.

Retain the edited trigger draft without treating unrelated fields or the confirmed cue as unconfirmed forever. Reconcile real confirmed settings and rebase untouched values before a genuine retry. Keep the successful sequential-typing and held-confirmation guarantees of the main O71 gates. This holdout specifies outcomes, not a particular component, retry button or error wording.

## Scope, reproduction and limits

```
node .product/evaluations/trigger-typing-v1/failure-recovery/run.mjs /tmp/promptdeck-070-accepted-HELAnh 7b163cdc9a0c1051faf1f2dd5bae13e2d1bab229 NEW_BASELINE.json
node .product/evaluations/trigger-typing-v1/failure-recovery/run.mjs /tmp/promptdeck-071-candidate-0J9rxL 4356493d0a81af4a9908b9829e2b1f21a344d88c NEW_CANDIDATE.json
```

Actual unpacked manager/background/storage handle the external update and retry. Only one local failure callback is synthetic, deliberately before writing. The retained draft is created by one trusted fill so that the failure boundary contains one request. Retry uses actual trusted sequential browser keys, not hidden value writes or an OS clipboard. Natural latency, failure frequency, human task timing and real AT behavior are unmeasured. This scenario uses only product seeds and owned settings in a disposable profile, never a user library.

Clipboard APIs and copy/cut are rejected/preflighted in both actual extension page realms, with zero later calls. No native window, OS input/focus, file chooser, download or actual clipboard backend is used. All child resources are closed.
