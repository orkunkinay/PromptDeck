# 069. Show the saved browser command where a prompt is authored

Accepted as a focused improvement to the browser manager's save-to-reuse guidance.

## Evidence and hypothesis

An isolated Chromium journey used the actual popup, manager and a separate ordinary editor. The prompt saved and inserted exactly, with one saved use. The create action focused the title immediately. After Save, the manager showed the canonical slash command and a generic default trigger hint. The executable browser cue was assembled from the popup's trigger and the manager's displayed command. The journey used only visible interface information. It gives no unaided human discovery or adoption estimate. [Journey evidence](../evaluations/first-capture-reuse-discovery-v1/)

Show one exact browser cue for the saved command beside the existing Command field. Use the confirmed configured trigger, including the existing empty-value default, and the saved slug. Reuse the existing field hint space and retain the canonical slash field and its necessary grammar. A person can then lift one visible string directly from the manager before switching editors. This tests the availability and correctness of guidance. The end-to-end task already succeeds with inferred syntax.

## Challenge and validation

Avoid new settings, controls or clipboard actions. Keep the choice to name a new command separate from this cue, and preserve the meaning of the existing slash form. While settings are unconfirmed, a prompt is unsaved, or its draft command has changed, the UI cannot present a different draft as ready to use. A missing or deleted prompt should have no active cue.

Freeze a synthetic fresh capture with a default trigger and an existing saved command with a custom trigger. Record one contiguous executable cue in the manager's visible text and accessibility tree. Use that exact string, without combining parts, in a separate owned composer. Compare exact inserted body, focus and actual saved usage. Preserve the canonical saved record. Compare narrow geometry at the existing field, unsaved command edits, a blank draft, and the established fallback when an empty trigger normalizes to default. The original journey counts and baseline cue absence remain separate from human discoverability or time.

## Frozen before-state

The fixed browser comparison passed 2/5 groups and 41/50 checks. The default, saved custom `::` at 375 pixels and empty-to-default journeys all lacked a contiguous visible and accessible cue. A separate control assembled the string from confirmed settings and the stored slash record and inserted the exact body with one saved use. The original journey documents the visible-only combination. The unsaved and deleted draft controls pass.

The independent actual MV3 comparison passed 0/2 complete cue-to-reuse groups. It confirmed the saved custom `@@` and empty trigger, the correct slash record, and the absence of a contiguous cue from both DOM and exposed Chromium nodes. Its direct composer action was unattempted because there was no cue to lift. Held initial settings, changed commands and unsaved drafts preserved their expected state. No observer fault or clipboard use occurred. [Fixed baseline](../evaluations/first-capture-reuse-v1/fixed/) · [Independent baseline](../evaluations/first-capture-reuse-v1/independent/)

## Results and decision

The unchanged fixed comparison improved from 2/5 and 41/50 checks to 5/5 and 50/50. Actual manager text and accessibility snapshots expose `;;new-prompt`, `::new-prompt` at 375 CSS pixels, and the default cue after empty-trigger normalization. Each lifted string was typed unchanged into the owned editor and inserted the exact saved body with one new stored use. The canonical slash command and authored record stay exact. The unsaved and deleted states expose no speculative cue.

Independent actual MV3 moved from 0/2 complete cue groups to 2/2. It measured actual Chromium accessibility nodes for `@@reuse-orchid` and the empty-trigger default. Both exact cues preserve composer focus, saved body and one actual use with host history. A held first settings reply suppresses the cue until confirmation. Its 720-pixel viewport gives the Command field 638 pixels, so the fixed 375-pixel check supplies the genuinely narrow evidence. No clipboard access or observer faults occurred.

Commit `97e5744` reuses the existing Command hint space with an explicit typing instruction and a wrapping code string. The manager derives its ordinary defaults from one optional confirmed settings value. Packaging revealed that importing the content parser's normalizer added a 3,085-byte parser asset to the manager load. Commit `ae37079` uses the existing settings default directly and removes that extra file, with both cue suites still passing. The final options JavaScript file is 73,014 bytes compared with 72,641 before the cue. This is a package measurement, and no runtime speed change was measured.

Scoped popup and import flows, 258 unit tests and 10 guarded headless smoke cases pass. The measured package presents actionable guidance and inserts the exact saved body. Human adoption, unaided discovery and completion time remain unmeasured.

[Integrated verification](../evaluations/first-capture-reuse-v1/integrated-verification.json) · [Independent final review](../evaluations/first-capture-reuse-v1/independent/)
