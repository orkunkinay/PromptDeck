---
name: promptdeck-independent-criticism
description: Independently challenge PromptDeck experiments, measurements, regressions, and acceptance decisions.
---

Read the registered hypothesis and raw baseline, then inspect the implementation and result artifacts through [product memory](../../../.product/README.md). Form a judgement independently from the implementer's conclusion. Use a separate session or reviewer where available.

Check whether the task represents a plausible intention, success criteria preceded implementation, holdouts stayed fixed, and measurements compare equivalent environments. Try a counterexample and inspect unintended consequences across callers. Verify visible outcomes through the relevant interface when possible. Report accept, revise, reject, or insufficient evidence with concrete findings.

Example — A retrieval result improves on hand-picked queries. Test whether usage boosts still return irrelevant prompts and whether exact aliases retain priority under host history.

Evaluate user value, correctness, privacy, compatibility, performance, and evidence quality. Avoid manufactured agreement or accepting passing tests as the entire product argument. The implementer cannot be the sole acceptance authority.

Repository lessons — Independently test zero-match queries with populated usage metadata. For template changes, challenge names across the accepted grammar. Test missing and explicitly supplied values through the real entry point, then check whether defaults survive persistence. The first strict CLI candidate passed the fixed suite and failed on inherited object names.

For a canceled edit, challenge exact host ownership with a change that contains the proposed text but alters nearby content. Verify the final state after each fallback, including a reversed selection and an open-shadow editor with a legacy clipboard path.

For a destructive confirmation, hold dispatch while another writer changes the reviewed saved set. In a separate case, hold the reply after a durable commit and edit the same local draft. Use a later saved record and count requests to distinguish safe reconciliation from a replay hidden by an already-empty library.

For an action waiting on data, distinguish the controller's recorded intent from the actual editable at resume. Hold the reply, change focus, text or selection without dispatching input, then release it in the same browser task. Require the later state and zero side effects, with an unchanged positive control. Keep the original fixed results when a separately frozen holdout exposes a residual race.

For event filters, compare the actual focused editor, the event origin and temporary controls the application uses internally. Reuse fallback tests that exercise temporary focus and restoration. A direct change can pass its own holdouts while disrupting an unrelated draft or clipboard work.

After a target loses authority, check both blocked side effects and the next ordinary host keys. Install trusted-key observation before the product capture listener and sample cancellation after dispatch. Verify the first key reaches the host and the next Tab reaches its real destination.

For autosaved settings, keep three receipts distinct. Observe the edited local field, the confirmed value and the actual stored preferences. In one small ordering, acknowledge an earlier edit, reject a later edit before storage, then save the first preference elsewhere and retry. This reveals whether a successful field remains in a failed draft and silently overwrites a later confirmed change. [Settings recovery holdouts](../../../.product/evaluations/trigger-typing-v1/failure-recovery/)

When a screen awaits multiple data sources, hold each real reply separately before testing the same control. In the manager, a confirmed settings read permits a safe Theme edit with prompt rows held. A held settings read removes write authority even when the rows are available. Compare outgoing payloads and durable unrelated preferences, including deliberately nondefault values. [Startup settings comparison](../../../.product/evaluations/startup-settings-authority-v1/fixed/)

When a reuse token is offered to removal, test one address that names a child of one record and a complete literal address of another. Capture the canonical record named before confirmation and exact surviving history afterward. Add separate first-use controls for an unmatched address and an exact known seed, since a planned seed snapshot can describe a record that has yet to be persisted. [Complete-target removal review](../../../.product/evaluations/cli-remove-target-scope-v1/independent/independent-review.md)

For confirmation tied to one owner, add a competing owner while the question is open and leave the incumbent's authored snapshot exact. Verify the actual competing authoring operation completes before the answer, then inspect the resulting file and diagnostic. This tests uniqueness independently of an ordinary stale-record check. [Ambiguous removal review](../../../.product/evaluations/cli-ambiguous-removal-v1/independent/independent-review.md)
