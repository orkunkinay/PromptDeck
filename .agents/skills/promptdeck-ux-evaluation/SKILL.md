---
name: promptdeck-ux-evaluation
description: Evaluate PromptDeck journeys through actual interfaces, screenshots, keyboard use, and accessibility checks.
---

Read the scenario definitions and prior evidence in [.product/evaluations/v1](../../../.product/evaluations/v1). Use an isolated synthetic library and profile when possible. Record build revision, interface, environment, starting state, task, expected outcome, and observation method.

Attempt the task without reading its implementation first. Capture actions, clicks, keystrokes, elapsed time, errors, recovery, focus order, accessible names, visible feedback, and screenshots of meaningful states. Assess first-use discoverability separately from an informed repeat attempt. Use AgentLane when available and appropriate, following its surface and permission boundaries.

Example — Ask a first-time synthetic persona to save a reusable prompt, find it again, and insert it into an ordinary textarea. Verify the final text and preservation of surrounding content.

Evaluate completion and effort with the raw interaction record. A simulated persona is a heuristic lens and supplies no actual user satisfaction evidence. Avoid treating automation timing as human task time.

Repository lesson — Insertion tests include multi-block and opaque editors. Extend evaluation to their visible fallback feedback and preservation of existing text.

For manager controls, exercise the actual focus sequence on both sides of relevant layout breakpoints. Backup import was skipped by Tab above 900 pixels. At 900 pixels the backup controls disappeared entirely, so a desktop focus fix alone cannot establish access at narrower widths.

For editor and clipboard journeys, verify the draft, focused element, directional selection, visible outcome and operation count after the final fallback. Use isolated clipboard observers with positive controls. Check normal and same-shadow focus transitions separately because a document listener can miss a move between fields that share a shadow host.

Locate feedback by its accessible role and action, then record its bounds, scroll owner and overlap with focused controls. An offscreen message can make an otherwise correct export failure hard to recover from. A sidebar-only observer can also miss a visible alert. Preserve the initial observation and replay both builds after repairing the observer.

For a native picker, read back the actual input and use an absent cue to verify filtering. Capture the visibly selected row before acceptance and verify the exact output afterward. A visible alias owner can remain below a prefix decoy that Enter would select. Keep rapid acceptance, query transitions and navigation separate from the settled result.

For native document recovery, distinguish a working copy's current text and dirty state from the saved record it was loaded from. Verify that Undo preserves the original edit base. Verify explicit reload with the exact latest text and a fresh successful edit, since the host can retain the same document object after reloading.

For loading and retry feedback, separate the waiting, failed and confirmed empty states. Verify the advertised retry's actual effect and the exact draft before a later insertion. Check a narrow screenshot and compare label scroll width with client width. A complete DOM or accessibility name can still be clipped on screen.

For a modal error, locate the recovery text inside the active dialog or verify it is genuinely unobscured. Check viewport bounds, the center hit target and the exposed accessibility tree. Background page text can remain in DOM queries while the modal makes it unavailable.

Measure after the real action changes the dialog scroll position. Repeat an equivalent failed action with trusted keyboard steps, then complete the suggested recovery. The same message can stay rendered without receiving focus again when the UI batches a short busy state.

For an inline setting failure, begin with the actual control visible and frontmost. Measure the alert after rejection without scrolling to it. A Workspace alert below all controls passed accessibility and recovery checks while remaining outside both tested viewports. Moving it above the controls made it visible while the trigger kept focus. [Viewport evidence](../../../.product/evaluations/trigger-typing-v1/failure-feedback/)

Check the accessibility subtree that carries the intended guidance. Matching a saved trigger anywhere on the manager page accepted the settings textbox while the empty-library hero still advertised the default. Reuse the captured tree to scope the check before candidate execution. [Manager readiness comparison](../../../.product/evaluations/manager-readiness-v1/fixed/)
