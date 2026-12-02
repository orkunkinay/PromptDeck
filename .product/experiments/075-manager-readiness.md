# 075. Distinguish manager loading, read failure and an empty library

Accepted as `acc9f5b` after actual narrow, desktop, draft and settings checks.

## Evidence and hypothesis

The actual manager displays “Create your first prompt” and “No prompts match your search” while a genuine successful read of two saved prompts is held. Both messages also appear in the accessibility tree. Releasing that response restores the rows. A later genuine search miss shows the appropriate no-result state. An injected initial read error leaves the false-empty state visible, with no retry control and an unhandled read error. An ordinary reload after that one-shot failure recovers the two saved prompts. A separately confirmed empty library with saved `::` shows that value in settings and shows `;;` in the empty-state guidance. [Actual interface discovery](../evaluations/manager-readiness-discovery-v1/)

Give these existing states distinct and truthful feedback. A pending first read should indicate loading. A failed first read should give people a visible way to retry the read. Once the library is known empty, keep the existing creation action and use the saved browser trigger in the guidance. A real search miss should still represent a completed search. Research on visible system status and W3C's status-message guidance support checking both timing and programmatic roles. [Empty-state research](https://www.nngroup.com/articles/empty-state-interface-design/) · [W3C status messages](https://www.w3.org/WAI/WCAG22/Understanding/status-messages.html)

## Challenge and validation

Use the existing manager surfaces, controls and local runtime. Keep initial readiness distinct from later refresh. A transient read failure after successful loading must preserve the current library and draft. A deliberate New or retained Search input keeps its existing ownership. Retain valid loaded prompt rows, settings, empty-library creation, Search and known no-result behavior. Reuse the confirmed trigger rather than advertising a speculative default. No new onboarding flow, loading delay, dependency or stored setting is required.

Freeze an actual headless held successful read and its later real no-match control. While waiting, require no visible or accessible empty-library or search-miss claims. After release, verify the exact records and authoring state. In a separate one-shot initial rejection, require a visible actionable status, a keyboard-accessible real Retry, no write, and an actual successful read from that button. Validate it in a narrow viewport as well as the ordinary manager. Use a truly empty store and a real saved custom trigger to check the existing create action and confirmed cue. Do not infer assistive technology speech from Chromium roles.

Independently challenge late and repeated failures, a retained active Search or draft and unrelated refreshes where applicable. Failure or retry must not switch a selected prompt, erase typed input or replay a mutation. Record actual readiness and initial interaction state separately from synthetic response timing. Keep existing O71/O74 settings, creation, editor ownership and backup regressions as conventional controls. Only owned explicit headless browser profiles are in scope. The change can be reverted without changing any saved library.

## Results and decision

The prompt list now shows one truthful loading or read-failure state. Retry reads the library again and retains its single control through another failure. The empty-library creation card appears once the real library is known empty and then uses the confirmed browser trigger. A no-match status follows a completed nonblank search of a populated library. A later failed refresh leaves the loaded rows and editing state intact.

The fixed actual cases improve from 0/3 and 14/29 to 3/3 and 29/29. A narrower accessibility check scores the actual hero code rather than the same value in the settings textbox. It was applied to the original raw baseline before candidate evaluation. The original 15/29 remains. At 640 × 600, the real Search → New → Retry keyboard path reaches an unobscured control, Enter requests a fresh read and both saved rows appear, with no write or navigation. The confirmed empty `::` state exposes the same cue in the hero and its existing New action opens an unsaved prompt. [Fixed headless results](../evaluations/manager-readiness-v1/fixed/)

The independent actual cases improve from 0/3 and 21/35 to 3/3 and 35/35. Two deliberate keyboard retries after initial failure recover two real rows, with the second failure visible and accessible between attempts. Later refresh failure retains the selected draft and Search while handling the earlier unhandled error. Held startup retains the typed search and avoids asserting the library or search is empty. [Independent review](../evaluations/manager-readiness-v1/independent/independent-review.md)

The visible tested candidate was narrowed from an earlier source-only prototype before browser evaluation. It uses one status and exposes Retry once a read fails. The accepted browser distribution is byte exact to the reviewed artifact. Existing New, orphan recovery and acknowledgement checks pass at 12/12, 9/9 and 4/4 respectively. Root types, 268 unit tests, 10 scoped headless smoke cases, both import suites, CLI and browser builds and offline VS Code checks pass. Eight optional IndexedDB cases are skipped. [Integrated receipt](../evaluations/manager-readiness-v1/integrated-verification.json)

The testing used isolated synthetic manager profiles over about ten elapsed minutes in this checkpoint. Screen-reader speech, normal failure frequency, human timing and adoption were unmeasured. Token and monetary accounting were unavailable.

## Evaluation method update

Match guidance to its actual accessible region. A page-wide match for `::` incorrectly passed because the confirmed settings textbox contained it while the hero still showed `;;`. The captured tree was sufficient for a narrower, separately frozen rescore before the candidate. The UX evaluation skill now records this check.
