# Independent library deletion scope review

Recommendation: **accept focused correctness scope** at exact `8b3da012eabe32f79240e96b98b1d88a4e7a1e87`, `/tmp/promptdeck-035-integrated-o9DoTm/dist`. Four independent groups pass on the first run. [Raw result](independent-candidate.json), [provenance](independent-provenance.json). Fixtures and exact clean/dirty wording were prepared before the archive was shared; no browser launched before release.

- Clean native Cancel preserves exact records, settings, copy absence and form. Confirm uses the ordinary library-only wording and removes both two-version prompts. Reload remains empty without reseeding or creating a copy; settings and readonly seeded metadata are unchanged.
- A saved prompt with only aliases/version-note edits receives the draft-discard wording, challenging body-only dirtiness detection. Cancel retains its exact form/data. Confirm removes records and the current draft; settings, seeded metadata and the exact existing pre-import string survive. Its native download still matches original bytes.
- A body-edited tab-local new prompt receives the same draft disclosure without implying it was persisted. Before deletion, only the two original library prompts exist. Cancel retains the staged form; Confirm clears library and current staged editor immediately and after reload, preserving the independent retained state.
- At 390 pixels, keyboard disclosure and Tab reach the new exact action name within the viewport. Enter opens the dirty native confirmation. Cancel preserves data/form and returns focus to that action.

The native dialogs match the preregistered strings exactly. Product source inspection confirms the conditional checks the selected tab's dirty/detached draft and leaves the actual deletion path unchanged. These checks do not establish physical erasure, exported-file deletion, other-tab draft wiping or a complete extension reset. The retained settings/copy are intentional scope evidence, not a defect.

## Reproduction

From repository root:

```sh
node .product/evaluations/library-delete-scope-v1/independent-run.mjs DIST /tmp/independent-delete-scope.json REVISION
```

Uses existing playwright-core and Chromium with disposable synthetic records/profile. Meta reads are native IndexedDB readonly transactions; backup verification uses actual downloaded bytes. No storage fault injection, OS clipboard, dependency or user-profile changes. Browser and profile close in finally. No observer corrections or repeated browser attempts were required. The four independent groups complement the fixed six journeys; their counts are not combined with the earlier eight-observation discovery as an improvement score. Product management owns overall acceptance and integrated gates.
