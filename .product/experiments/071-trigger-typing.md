# 071. Retain the trigger text while edited settings are saving

Accepted as `4582178` after exact typing, recovery and viewport checks.

## Evidence and hypothesis

In the actual headless manager with unmodified runtime replies, the first trusted `:` input reached the setting write. Its confirmed result had not yet reached the controlled text field when the second key arrived. The second native input became `;;:` and that value persisted. The saved browser cue correctly reflected the resulting stored value. One-fill `::` and sequential and filled `@!` controls succeeded. The failed key gap was about one millisecond. Natural frequency is unmeasured. [Discovery](../evaluations/trigger-typing-discovery-v1/)

Keep the trigger field's local text responsive to each native input. Confirm the durable setting before advertising it as the saved browser cue. Preserve the latest deliberate trigger through overlapping confirmation without changing the automatically saved setting flow. React's controlled-input contract requires a synchronous update to the value shown while typing. [React controlled input behavior](https://react.dev/reference/react-dom/components/input#my-input-caret-jumps-to-the-beginning-on-every-keystroke)

## Challenge and validation

Use the existing settings surface. Avoid a new preference or new Save control. A local draft alone can hide a later persisted rollback. Compare both interim field text and the final actual value after confirming replies. Keep the existing empty-input default and the other settings. The manager's executable cue should describe a confirmed saved value while a local edit is in flight.

Freeze actual trusted sequential typing plus a matching fill control. Separately hold the first real successful save reply to make the timing boundary repeatable, then let the next character reach the field before release. Verify exact intermediate and final text, caret, stored trigger and actual use of the final visible cue in an ordinary editor. Pair a compatible single edit, empty/default normalization and other-setting preservation. Keep the first natural observation distinct from delayed-reply fixtures. Use guarded explicit headless browser profiles.

## Frozen before-state

Without holding any replies, the fixed suite scores 3/5 groups and 75/85 checks. Sequential `::` saves `;;:` and sequential `@!` saves `;;!`. Single-fill `::`, one native `!` key and the empty-to-default control pass. Each final advertised cue accurately reflects actual stored settings and inserts the exact body once. Correct cue rendering does not repair the lost user edit.

The independent suite scores 2/3. While the first real save reply is held, the text field restores the old two semicolons after both keys. The second native input therefore builds `;;:`. That value persists while the desired `::` cue is absent. Fill and empty-to-default controls complete actual cue reuse with one saved use. Unrelated settings remain exact. No setup or observer fault occurred. [Fixed baseline](../evaluations/trigger-typing-v1/fixed/) · [Independent baseline](../evaluations/trigger-typing-v1/independent/)

## First candidate and supplemental review

The first candidate retains each trusted character while serializing settings writes, then advances the saved cue from actual confirmations. The natural comparison reaches 5/5 and 85/85. The independent held-reply comparison reaches 3/3 while keeping the previously confirmed cue before the first reply arrives. All final cues insert the exact saved body once. [Natural comparison](../evaluations/trigger-typing-v1/fixed/candidate-first.json) · [Held reply comparison](../evaluations/trigger-typing-v1/independent/)

A separate recovery holdout froze before its first candidate run. One local save fails before any write, a separate options page saves `::` and dark appearance for real, then the local page retries `@!` through its visible trigger field. The first candidate correctly retains the failed draft, but masks the confirmed trigger cue and unrelated theme. Its retry restores the trigger and actually reverts the other tab's theme. The original build loses or corrupts the desired trigger but preserves the externally saved theme. Revise the local draft to cover edited fields and keep confirmed settings up to date after failed writes. Require the unchanged primary results and exact draft, confirmed cue, theme and true stored retry result in the supplemental case. [Failure holdout and raw comparisons](../evaluations/trigger-typing-v1/failure-recovery/)

## Final decision

The second candidate passed all eight external-recovery checks, then a new frozen ordering found that an already acknowledged theme stayed in a later failed trigger draft. It masked the external theme and reverted it during the next retry. The second candidate passed 7/9 in this ordering. In the final implementation, the manager retires each field only when its sent edit generation is acknowledged. Remaining edits stay in the local overlay. The saved browser cue uses confirmed settings. A reload interrupted by active saves is retried after the queue drains.

The integrated build passes natural typing at 5/5 and 85/85, held confirmation at 3/3 and 46/46, external recovery at 8/8 and acknowledged-field retirement at 9/9. The moved Workspace alert passes 2/2 and 18/18, with all text visible at 1280 × 900 and 640 × 600 and focus retained at the trigger. The original Workspace placement follows the controls and fails both viewport checks. The older generic status duplicates the failure in Backup and the prompt editor. [Final comparison](../evaluations/trigger-typing-v1/candidate-validation.md) · [Independent recovery decision](../evaluations/trigger-typing-v1/failure-recovery/final-review.md)

The accepted distribution matches the reviewed candidate byte for byte. Root typecheck, 258 unit tests, 10 scoped headless smoke cases, six popup cases, six stale-import cases and five import-dialog cases pass. Eight optional IndexedDB unit cases are skipped. The general suite retains its known body-memory search miss and passes the other nine search cases, four CLI cases and six browser cases. CLI build, package policy and offline VS Code gates pass. [Integrated receipt](../evaluations/trigger-typing-v1/integrated-verification.json)

The timing and error orderings use synthetic owned data. The recovery probes reject before a durable write. Uncertain acknowledgements after a write and arbitrary active writes from multiple managers remain open. No human cadence, discoverability or screen-reader speech was measured. This iteration consumed about 26 elapsed minutes in the current session. Token and monetary accounting were unavailable.

## Evaluation method update

The first two candidates passed ordinary typing and the real held reply. Recovery probes found two older preferences could still regress. Use separate receipts for local draft, confirmed cues and actual storage, including a confirmed field inside an earlier queued write. For failure feedback, record the in-view start and check the resulting alert without scrolling to it. One held-reply report also caught a rebuild under the wrong candidate label. Keep that diagnostic and publish the expected revision and hashes before trials in separate owned build directories. These changes are recorded in the independent criticism, UX evaluation and benchmark development skills.
