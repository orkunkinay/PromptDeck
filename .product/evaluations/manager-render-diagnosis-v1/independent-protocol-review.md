# Independent protocol review

Reviewed preparation commit `94694e1`, without a browser launch, against rejected experiments 011 and 014 and inconclusive attribution attempt 030. The four reviewed files match that commit. The reviewer did not implement the observer or define its thresholds.

**Decision: suitable for bounded diagnostic calibration, conditional on separate driver review.** This is neither a product acceptance nor evidence that current manager rendering has improved. The launch driver was not present in the reviewed commit; no browser, transport, resource-cap enforcement or native-runtime receipt has been independently validated here.

Prior concerns are addressed in the frozen preparation:

- Unknown nested work remains Other with exclusive event-name totals; recognized Layout beneath an unknown wrapper remains Layout. Nested durations are removed once. Deterministic checks cover this counterexample and conservation of covered time.
- Primary count-ready, secondary two-frame and combined windows are explicit. Whole-reveal interpretation requires both large combined traces to agree, with uncertainty gates; primary scripting dominance is insufficient.
- The 20 ms floor is explicitly an absolute-or-relative calibration tolerance. Raw relative deviations and the old-style 20% flags must remain visible. Two fresh ordinary samples are a bounded calibration, not a statistical estimate of instrumentation overhead.
- Native value-setter and synthetic React input are identified, with actual value and untrusted-event capture. Full exact command order is validated after marked timing. The endpoint is DOM count-ready, never paint presentation, human typing latency or exact-order enumeration time.
- Generator, realized library, expected commands, manager assets and browser executable/version are pinned. The runtime version and complete package manifest still require driver receipts. Owned clipboard routes have an explicit denied-call identity preflight before timed work.
- Prior rejection criteria and stopped raw evidence remain intact. No automatic product change, result cap, content search or profiling build is introduced.

`node --check observer.mjs` and `node check-observer.mjs` both passed in this review. These executed only offline deterministic arithmetic and syntax validation, with no product timing, GUI, OS input, user profile or clipboard backend access.

Reviewed SHA-256 values:

| File | SHA-256 |
| --- | --- |
| protocol.json | `e6c572860e88aaee5cff93663f1af1db63f1253bcbe49d359bea49d0b8575b81` |
| observer.mjs | `126388262bc05def1f3c611c7bf2a0758eb06bf89e69a0e1af08215fdae3a2ed` |
| check-observer.mjs | `3222d0eb6cc2053d8efdcfea408effa744bc1150444a054da9ea07f6d8f03452` |
| README.md | `d0a5572dd9d8f482d36748ed663fa0d1a0d8a97631d1a3a84d26dbdcdcf11256` |

Remaining limits: selected-editor and version-rail work can contribute to whole-App scripting. No CPU samples or React profiling support row-specific reconciliation or exact commit attribution. Self-time depends on captured event names and synchronous nesting; retain raw events, Other/uncovered shares and faults rather than forcing a category. Identical timestamps or overlapping category slices may limit inferred nesting. The combined two-frame endpoint supplies rendering opportunities, not compositor presentation. Only a broad reveal is measured; it does not establish performance of empty queries, editing, scrolling or ordinary incremental typing. The small fixed sequence cannot demonstrate population-level latency or durable user value. Any follow-up architecture experiment needs its own preregistration and correctness, geometry, accessibility and performance comparisons.
