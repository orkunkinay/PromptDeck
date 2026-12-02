# Independent O74 acknowledgement controls

Frozen independent scope has three actual-MV3 controls: true no-write rejection with explicit recovery, a newer input while an actual postfault read reply is held, and an actual committed write whose local read confirmation is unavailable. Main fixed acknowledgement/external-overwrite scores remain separate.

Actual request/response ordering is recorded with monotonic sequence IDs and browser timestamps. A newer-edit result is conclusive only when a real GET began after the failed acknowledgement and its actual old value was held before the newer input. If that boundary is not reached, report inconclusive. Do not manufacture a read or require a particular number of reads or queue mechanism.

Only explicit held/replaced local callbacks are synthetic. The background save, independent durable reads and deliberate recovery use real handlers. Local save dispatch counts distinguish deliberate edits from prohibited automatic write retry. Each profile contains synthetic seed/preferences only; clipboard is blocked/preflighted and every resource closes in finally.

The provisional comparator is accepted O72 source90155f35, archive `/tmp/promptdeck-072-accepted-uUZJpI`, options SHAa6fefbd3a191a289203b307283c0dd6ed32ac8b9d1230b34e9de5260fe66a0be. O73 is expected to change only formatting but has not yet been independently used as the comparator. Freeze precedes all product candidate runs. No product or ledger edit is included.
