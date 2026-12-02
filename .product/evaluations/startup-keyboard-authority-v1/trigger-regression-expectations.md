# O61 regression interpretation for startup settings authority

Record these expectations before implementing O63. Run the original O61 observers unchanged and retain their reports. A product change to startup authority intentionally changes several O61 pre-confirmation control outcomes. The complete original results remain the source of truth for O61.

| Earlier observation | Expected under O63 | Protection to verify separately |
| --- | --- | --- |
| Fixed initial changed trigger, pending and later Enter | No provisional palette before settings arrive. Pending Enter belongs to the host. | The old trigger has no insertion or usage after a different trigger is confirmed. |
| Fixed initial unchanged trigger, pending and later Enter | Earlier typing under unknown settings opens no palette and is not replayed after confirmation, even when the trigger agrees. | A fresh default command after settings confirmation still inserts once with a pending library. |
| Fixed fresh configured and fresh stale trigger | The original provisional visibility prerequisite changes. | The fresh confirmed trigger inserts. Newly typed stale trigger remains a host edit. |
| Fixed disabled host pending Enter | The earlier key is no longer consumed by the extension. | The disabled host retains native Enter and Tab before and after the pending list. |
| Fixed later changed, same trigger, still-confirmed held refresh and failed refresh | These actions begin with confirmed settings and keep their existing outcomes. | Exact draft, selection, focus, usage and current-trigger safeguards. |
| Fixed overlapping trigger | The earlier provisional command never opens. | A deliberately typed fresh overlapping trigger after confirmation still inserts. |
| Equivalent trigger, startup empty ready and queued | Those two original commands began before any settings confirmation. They no longer become retroactively eligible. | The existing parser treats empty and default the same once usable settings arrive. |
| Equivalent trigger, both later refresh directions | The palette is already operating with confirmed settings. | Both directions preserve a legitimate open command and insert once. |

The independent O61 auditor should retain both startup stale-command receipts, plus same-trigger and later-refresh positives. Keep the after-confirmation exact draft and zero unwanted usage visible even when an original provisional-visibility or intervening-key predicate no longer passes. The O63 fixed and independent host-default cases provide real headless newline and focus observations in place of synthetic pre-confirmation key ownership assumptions.

The original equivalent-trigger observer requires a startup palette before settings are known and stops if that prerequisite is absent. Preserve that replay as executed. A separate selector runs its two previously named ready-refresh cases from frozen observer bytes, keeping their setup, comparisons and exact outcome rules. [Ready-refresh selector](ready-trigger-equivalence.mjs)
