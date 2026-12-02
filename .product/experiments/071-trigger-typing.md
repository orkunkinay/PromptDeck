# 071. Retain the trigger text while edited settings are saving

Discovery and both unchanged before-state comparisons are complete. The first candidate is in progress.

## Evidence and hypothesis

In the actual headless manager with unmodified runtime replies, the first trusted `:` input reached the setting write. Its confirmed result had not yet reached the controlled text field when the second key arrived. The second native input became `;;:` and that value persisted. The saved browser cue correctly reflected the resulting stored value. One-fill `::` and sequential and filled `@!` controls succeeded. The failed key gap was about one millisecond. Natural frequency is unmeasured. [Discovery](../evaluations/trigger-typing-discovery-v1/)

Keep the trigger field's local text responsive to each native input. Confirm the durable setting before advertising it as the saved browser cue. Preserve the latest deliberate trigger through overlapping confirmation without changing the automatically saved setting flow. React's controlled-input contract requires a synchronous update to the value shown while typing. [React controlled input behavior](https://react.dev/reference/react-dom/components/input#my-input-caret-jumps-to-the-beginning-on-every-keystroke)

## Challenge and validation

Use the existing settings surface. Avoid a new preference or new Save control. A local draft alone can hide a later persisted rollback. Compare both interim field text and the final actual value after confirming replies. Keep the existing empty-input default and the other settings. The manager's executable cue should describe a confirmed saved value while a local edit is in flight.

Freeze actual trusted sequential typing plus a matching fill control. Separately hold the first real successful save reply to make the timing boundary repeatable, then let the next character reach the field before release. Verify exact intermediate and final text, caret, stored trigger and actual use of the final visible cue in an ordinary editor. Pair a compatible single edit, empty/default normalization and other-setting preservation. Keep the first natural observation distinct from delayed-reply fixtures. Use guarded explicit headless browser profiles.

## Frozen before-state

Without holding any replies, the fixed suite scores 3/5 groups and 75/85 checks. Sequential `::` saves `;;:` and sequential `@!` saves `;;!`. Single-fill `::`, one native `!` key and the empty-to-default control pass. Each final advertised cue accurately reflects actual stored settings and inserts the exact body once. Correct cue rendering does not repair the lost user edit.

The independent suite scores 2/3. While the first real save reply is held, the text field restores the old two semicolons after both keys. The second native input therefore builds `;;:`. That value persists while the desired `::` cue is absent. Fill and empty-to-default controls complete actual cue reuse with one saved use. Unrelated settings remain exact. No setup or observer fault occurred. [Fixed baseline](../evaluations/trigger-typing-v1/fixed/) · [Independent baseline](../evaluations/trigger-typing-v1/independent/)
