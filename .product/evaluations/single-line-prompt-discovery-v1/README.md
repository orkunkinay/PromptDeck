# Multiline prompt in single-line fields discovery v1

Synthetic actual production content at accepted`bf17f74674ce45242ff69bef0297e6dadae5c7b0`, `/tmp/promptdeck-068-accepted-rADRvB`, verified content SHA256`4f9206730b6a47a03b91c6eb48795780dfcbd3c6fd0dd37a5b3a0537e89cea38`. Four discovery probes with exact body and same known-ready command, not a preregistered product gate or user feedback. Trusted browser-local fill/Enter in explicitly headless Chromium, owned loopback/profile, no OS inputs, actual user focus/window/profile/data, form/navigation or clipboard. All clipboard routes reject in owned guards and never delegate. Runtime settings/list fixed; usage is outgoing mocked request, not persisted counter.

```sh
node .product/evaluations/single-line-prompt-discovery-v1/run.mjs SOURCE REVISION OUTPUT.json
```

## Direct observations

- Text and search inputs receive the same proposal`First α\r\nSecond line\n`. Native setter removes CR/LF and yields`First αSecond line`, replacing`;;alpha`. Caret clamps to18 although21 was requested. No selection exception occurs. One extension input event carries the unsanitized proposal while native field value contains the concatenated18-character text. Usage0, three denied clipboard attempts, visible`Couldn't copy. Try again.`. A changed host and attempted fallback coexist despite a failed insertion result.
- Textarea receives the same proposal and native setter normalizes CRLF to LF: `First α\nSecond line\n`, caret20. One extension input, one outgoing usage, zero clipboard attempts. Its raw exact-proposal equality is false because native LF normalization is measured explicitly; line structure remains intact. This is a successful positive control, not attributed to the single-line issue.
- Text input with single-line`First α Second line` inserts exact19-character body, caret19, one input/usage, no clipboard attempts. Native selection API is supported in every case.

Accepted `src/content/insertion/insertionService.ts` assigns proposed value before comparing resulting text, sets selection, dispatches proposal input and may then return failed direct insertion if native sanitation changed the result. Existing fallback follows that result. This is distinct from O68's unsupported selection exception. Accepted manager source `src/options/PromptEditor.tsx:378` describes prompt text as inserted exactly as saved. That wording was source-reviewed only; no manager interface run occurred in this discovery. This does not establish that native inputs can represent multiline text or that exact byte identity is appropriate for textarea CRLF.

Potential opportunity: determine representability before mutating a single-line native control, or otherwise truthfully account for native sanitation without partial write plus failure/fallback. No solution or product acceptance decision is included. Preserve textarea LF normalization and ordinary single-line success. Frequency, natural workflows, user preferences, other engines and successful real clipboard service remain unmeasured. Full first raw/readable receipts record before/after values, requested/actual native setter, trusted Enter, proposal/actual input, selection and guarded outcomes. No observer changes/reruns. Context/server closed and owned profile removal verified.
