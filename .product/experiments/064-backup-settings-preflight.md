# 064. Validate backup settings before applying an import

Accepted after retaining compatible imports and confirming visible keyboard recovery for repeated rejection.

## Evidence and hypothesis

A backup with valid prompts and a malformed `disabledHosts` preference passed browser preview. Replace and Merge/update wrote prompts before the real settings handler rejected the malformed value. The existing partial-status notice and exact pre-import copy worked. The packaged CLI stored the same malformed preference in both modes. Merge safely left current settings exact, and a valid backup applied both prompts and settings. These are eight synthetic product observations with exact before and after records. [Discovery](../evaluations/backup-settings-discovery-v1/)

Reject known malformed preferences before an import mode that applies settings can have any effect. Keep Merge safely available for prompt recovery because that mode already leaves settings in place. This should prevent avoidable partial application in the browser and invalid preference persistence in the file library.

## Challenge

This is an input validity problem that can be recognized before dispatch. It differs from an unexpected storage or transport failure after a valid request. Reuse the existing settings contract across browser and file surfaces. Preserve omitted fields and valid legacy settings that normalize to defaults, including an empty trigger that the parser treats as default. Keep the existing telemetry privacy rule and compatibility with unrelated fields. Use actionable field or mode guidance without showing the backup's contents. Keep existing partial-outcome handling for genuine postcommit failures.

## Criteria to freeze before implementation

1. With actual headless browser and packaged CLI fixtures, a malformed known preference makes Merge/update and Replace reject before any prompt, preference or pre-import copy mutation. Fail before creating a missing library when possible. Any browser fallback path tells the person how to recover valid prompts through Merge safely.
2. Merge safely imports the exact valid prompt content and versions, retains current preferences and keeps its existing safety-copy behavior. CLI dry runs describe a safe plan without writes. Invalid settings-applying dry runs report the same actionable validation outcome.
3. Valid Replace and Merge/update, omitted preferences, partial valid preferences and legacy/default equivalents keep their established behavior. Verify selected malformed types with fixed and independent fixtures. Regress stale preview, backup ownership and explicit CLI stream or destination paths.
4. Use temporary libraries and explicit headless automation. Read exact persisted records and local safety copies. Record what the mode chose separately from durable saved state. Real user data, device focus and clipboard are outside scope.

## Results and decision

The fixed actual browser suite improved from 6/10 groups and 82/106 predicates to 10/10 and 106/106. Independent browser data checks improved from 4/6 to 6/6. The independent packaged CLI improved from 9/15 scenarios and 88/116 checks to 15/15 and 116/116. In the final rejected cases, applying invalid settings left the prompts, preferences and prior safety-copy bytes exact. All six independent invalid CLI apply or dry-run scenarios failed before the observed storage boundary. Safe import, valid omitted or partial preferences, legacy normalization, saved history and the telemetry-off rule retained their expected behavior.

The first browser candidate passed the original data gates while leaving recovery text behind an active dialog. Its separate active-feedback score was 0/2. A second placed the text inside the dialog but left it scrolled away after the actual Replace confirmation. It scored 1/2. The third put guidance near Apply and scored 2/2, but the supplemental narrow keyboard check exposed an identical rejection that left focus on Apply. The final version presents each rejected attempt as a new notice occurrence. Both visibility groups and the narrow repeated-Apply and Merge safely journey pass. Earlier artifacts, observer limits and failures remain available.

The implementation in `98a644d` reuses the browser's existing preference validation and checks settings before any settings-applying import effect. A true postcommit failure still has its existing feedback path. The final typechecks, 258 unit tests, package validation, 10 applicable headless smoke tests and targeted dialog, stale preview and ownership regressions pass. Eight optional IndexedDB unit cases were skipped. The real Chromium IndexedDB contract passed 11/11. The base v1 body-memory search miss remains. VS Code validation was offline; human frequency, screen-reader speech and user satisfaction remain unmeasured.

[Fixed before and after](../evaluations/backup-settings-browser-v1/) · [Independent browser decision](../evaluations/backup-settings-preflight-v1/independent/candidate-fourth-review.md) · [Independent CLI decision](../evaluations/backup-settings-preflight-v1/independent/cli/independent-review.md) · [Final regression receipt](../evaluations/backup-settings-preflight-v1/final-verification.json)
