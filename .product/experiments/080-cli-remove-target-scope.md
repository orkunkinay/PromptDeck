# 080. Bind CLI removal to the complete supplied target

## Evidence and hypothesis

The CLI confirms a prompt obtained through the general reuse resolver. That resolver separates the command from a version or variant suffix. The file library separates the token a second time and deletes the exact base record. This can turn an invocation such as `rm /incident:v1 --yes` into removal of every version and variant. A misspelled suffix can take the same route because the reuse resolver can fall back to default content. This is source evidence. The actual packaged outcomes and natural incidence are unmeasured. [CLI entry point](../../src/cli/run.ts) · [Token resolution](../../src/core/resolve.ts) · [File library](../../src/core/library.ts)

Hypothesis. Resolving `rm` by the complete exact command, alias or ID before confirmation and again in the existing write transaction will preserve the library when the supplied token only identifies a child version or variant. It will preserve actual literal targets, including values with colons admitted by earlier imports or CLI authoring. The tested product change concerns removal scope. Shared reuse suffix parsing and CLI editing have separate contracts.

Prioritise this experiment over the saved-draft navigation and popup observations. The outcome can remove complete persisted history, including in scripts with no confirmation. The hypothesis is testable in a few disposable file libraries. The prior stale-confirmation check remains a holdout because both the pending confirmation and exact target must remain tied to the same authored record. [Stale confirmation](048-cli-delete-confirmation-ownership.md) · [Opportunity notes](../intelligence.md)

As a design comparison, GitHub CLI addresses a release and a child asset through different commands. The flag that skips confirmation leaves the selected operation intact. That supports testing scope separately from confirmation. It supplies no evidence about how often PromptDeck users confuse the two. [Release deletion](https://cli.github.com/manual/gh_release_delete) · [Asset deletion](https://cli.github.com/manual/gh_release_delete-asset)

## Challenge and gate

- Require an actual whole-record deletion from a known version, variant or unknown suffix before implementation. If it does not reproduce, record the explanation and keep the existing product.
- Keep ordinary case-insensitive exact command, alias and ID removal, agreed cancellation and `--yes` behavior. Preserve literal colon-bearing exact ownership by testing a base record and a distinguishable literal owner together. A token that denotes both an available child of one record and the exact command of another must resolve only to the literal whole-record owner at this entry point.
- A suffix with no exact whole record must return nonzero, name the supplied target and explain whole-prompt addressing. Preserve exact before/after file bytes, nanosecond modification time, every prompt and saved version, and settings. On a first-use missing destination, avoid initialization and confirmation for a non-owner. Keep successful removal free to update its existing write metadata and require exact surviving records and settings.
- Keep the prior transaction ownership and confirmation recheck. Reuse exact whole-record lookup for deletion; adding a new version-delete feature or changing general lookup is unnecessary. Keep arbitrary token content out of executable command strings.
- Freeze fixed packaged CLI cases before the candidate, using only argument arrays, private temporary libraries and ignored stdin. Include known v1, known variant alias, unknown suffix, trailing separator, successful exact command/alias/ID, literal colon ownership and missing first-use target. Check actual packaged read-only retrieval of the known version and variant before the deletion cases so the fixture demonstrates two different scopes.
- Require an independent evaluator to challenge actual complete-token ownership, legacy addressing and missing target behavior. Re-run the unchanged stale confirmation and file ownership holdouts. Separate synthetic success, resource use and actual human interpretation. Preserve first results and use one first baseline and one first candidate per observer under a 90-second cap.

Independent design review found two boundaries. A first-use read snapshot can include planned seed records that have not been written. An affirmative interactive removal of an exact known seed must still work; the confirmation snapshot must describe a real saved record before the transaction rechecks it. A non-owner token must still stop before first-use initialization. The existing cross-field exact matcher returns the first owner when damaged or ambiguous legacy data contains duplicate exact addresses across ID, command and alias namespaces. Test a unique full owner beside a distinct base owner and record the separate ambiguity limit. Keep the same matching rules on both sides of confirmation.

## Frozen baseline

The actual accepted package passed 4/12 groups and 29/59 checks on its first run. Known version, variant via alias, unknown suffix and trailing separator each removed the entire base prompt with exit 0. Its two versions and one variant disappeared. In all three cases with a unique literal command, alias or ID, the same invocation deleted the base record and left the requested literal owner. A missing destination received five seed records after an unsuccessful removal request. Ordinary command, alias and ID removal passed, and the read controls emitted the exact historical and variant bodies with no file changes. [Fixed baseline with raw digest](../evaluations/cli-remove-target-scope-v1/baseline-first.json)

This clears the implementation gate. The fixed process run took 412 ms with owned output and no observer fault. Its result covers the synthetic addresses and fixtures. Natural incidence and cost are unavailable.

## Decision and learning

Accepted in `d9f4f65`. Removal looks up the complete exact address before confirmation and inside its existing write transaction. A known first-use seed supplies a real saved confirmation target. Unmatched addresses return nonzero with whole-prompt guidance before initialization. The entire literal command, alias or ID still works when it is the unique complete owner. Current libraries with ambiguous exact addresses across fields retain the matcher's existing first-record behavior.

| Synthetic comparison | Original | Accepted |
| --- | --- | --- |
| Fixed packaged CLI | 4/12 groups, 29/59 checks | 12/12 groups, 59/59 checks |
| Independent packaged CLI | 1/4 groups, 9/22 checks | 4/4 groups, 22/22 checks |

The fixed suite verifies exact preserved bytes and modification time for rejected removal, and exact surviving histories and preferences on successful removal. Independent checks also cover actual interactive alias reassignment, known and unknown first-use targets, and the literal colon ID's canonical confirmation. The accepted standalone build matches the tested binary byte for byte. 268 unit tests and offline VS Code build and typechecks passed. Eight optional IndexedDB tests were skipped. [Integrated verification](../evaluations/cli-remove-target-scope-v1/integrated-verification.json) · [Independent review](../evaluations/cli-remove-target-scope-v1/independent/independent-review.md)

Original O48 replays passed 7/7 and 4/4. The unchanged O40 check scored 16/17 on the candidate and once on the earlier accepted package. The same Add group failed three assumptions about peers declining together. Both actual pairs produced one first commit, one refusal without a rename and both exact records after retry. The independent review scoped that result to the pre-existing observer and unchanged ownership path. The original failure remains visible. A future measurement can hold children after real successful liveness probes to test the intended ordering. [Regression receipts](../evaluations/cli-remove-target-scope-v1/regression/)

The fixed candidate took 389 ms for this small suite. These runs do not measure task speed or user frequency. Token and monetary usage are unavailable. An expired checkpoint was verified before resumption, and its inactive interval supplies no work measurement.
