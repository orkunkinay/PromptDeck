# 064. Validate backup settings before applying an import

Discovery is complete. The fixed comparison and product trial are unstarted.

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
