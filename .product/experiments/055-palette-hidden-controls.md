# 055. Keep hidden palette controls out of layout and accessibility

Discovery is complete. The fixed comparison and product trial are unstarted.

## Evidence and hypothesis

In the headless Chromium extension, a query with two matches displayed three unused option boxes despite their `hidden` state. Their dimensions were 418 by 23, 418 by 23 and 418 by 22 CSS pixels. Chromium also exposed three unnamed options alongside the two real results. The default direct mode exposed Insert and Copy actions in its accessibility tree. Keyboard focus stayed in the host editor, and selecting and inserting the second real result produced the exact intended text. [Discovery](../evaluations/palette-accessibility-discovery-v1/)

Honor the palette's existing `hidden` state throughout its own stylesheet. The result menu should show and expose only actual options, and conditional actions should appear only while the user is choosing an action. Keep normal keyboard selection, result names, existing styles for visible controls and host behavior. This can reduce visual clutter and remove phantom choices from the accessibility tree. Actual assistive-technology speech and user frequency remain unmeasured.

## Challenge

The DOM already sets `hidden`; author display rules for options and the conditional action group can override the browser's default. Correct the presentation in the palette's shadow root. Avoid adding extra state, changing host input attributes or altering the actual choices. The HTML specification explicitly notes that author display rules can override hidden rendering. Keep live selection announcement as a separate question. [HTML hidden state](https://html.spec.whatwg.org/multipage/interaction.html#the-hidden-attribute)

## Criteria to freeze before implementation

1. In an actual isolated headless extension host, an expanded two-result menu has exactly two rendered and accessible options. Unused buttons stay hidden, have zero boxes and expose no hit or accessible choice. Preserve exact named results, selected state, host focus and the intended inserted text. Exercise collapse and a full list as positive controls.
2. Conditional Insert and Copy controls stay out of layout, focus and accessibility until the existing Ask flow requests a choice. They appear during a genuine pending action. Choosing Insert preserves exact content, caret and usage. Close, cancellation and no-match paths retain existing keyboard behavior. Test without an OS clipboard action.
3. Run fixed and independent exact builds with synthetic page input, DOM and Chromium accessibility observations, including a narrow viewport or a distinct host fixture. Verify packages, types, headless smoke and prior palette regression checks. Desktop windows, input devices and real screen-reader behavior remain outside this evaluation.
