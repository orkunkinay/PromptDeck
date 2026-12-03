# 103. Observe whether CLI edit honours the complete target

The CLI documents exact command, alias and ID addressing for `edit`. In reuse, `/incident:v1` identifies a version and `/emergency:brief` can identify a variant via an alias. Source shows that direct `edit` parses the token and looks up only its base name, then `--minor` writes the owning prompt's default version. O80 found the comparable complete-target problem in removal and excluded editing from its fix. There is no packaged edit outcome for this scope yet. [CLI contract](../../README.md#terminal-cli) · [Prior removal study](080-cli-remove-target-scope.md)

**Hypothesis.** The current packaged CLI accepts a complete known, unknown or literal colon-bearing target and writes the base prompt's default body. A version or variant address should never silently redirect a mutation to a different stored target. The experiment observes the current effect and leaves the resolution policy to a later decision.

## One exact synthetic comparison

- Use the accepted O102 CLI bundle, pinned source files and executable bytes. Create fresh owned file libraries with two versions and a variant, a distinct unrelated record and synthetic preferences. Use the existing O80 literal-owner fixture with a narrow type-specific case. Preserve exact records, histories, settings and file bytes before and after each subprocess. Use literal argument arrays, private paths, ignored stdin and no system editor or clipboard.
- Verify actual `print --exact` of the known older version and of a variant before the mutation in their respective fixtures. Separate cases use the known historical version, the known variant through an alias, an unknown suffix and a unique complete literal `:v1` owner beside the base record. Run one normal unsuffixed minor Save as a positive control. Use the same distinctive content marker with a fresh file for each case.
- Record the actual command, stdout, stderr and exit code, complete stored bytes and exact before/after bodies and versions. On a reported success, determine which record and version changed and whether the supplied complete literal owner stayed unchanged. Require the known, unrelated record and settings to remain readable. Keep actual read controls and intended mutating control independent of the expected unsafe outcome.
- Run one bounded first sequence under 30 seconds with a 512 KiB receipt and individually bounded subprocesses. Preserve the first partial result and all raw values on any fault. A precise refusal with preserved data, an exact whole-owner edit, an unexpected mutation or a failed measurement each require separate reporting. This probe makes no claim about interactive external editing or user incidence.

This is prioritised ahead of a known clipped but successfully recovered import-review action and an unverified empty-backup round trip. It can establish the exact scope of a confirmed file mutation with a low-cost controlled comparison.

## Observed result

All five cases completed. All four qualified edits exited 0 and changed the base record's default v2. The exact version and variant reads proved different supplied content. A unique literal command returned its distinct body by ID, yet editing that complete command left it unchanged and rewrote the base version. The ordinary whole-target control reached the intended default. All other records, histories, variants and settings remained exact. The isolated observer took 0.92 seconds and reaped 21 direct subprocesses. Cost, token use and natural incidence are unavailable.

Record the confirmed synthetic direct-edit scope failure. Test a whole-target constraint across write, no-op and interactive entry points before changing the product. [Independent review](../evaluations/cli-edit-complete-target-discovery-v1/independent-review.md) · [Proposed correction](104-cli-exact-edit-target.md)
