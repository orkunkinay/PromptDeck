# Browser editor control names

Run `node .product/evaluations/editor-labels-v1/run.mjs ./dist` with a built extension and Playwright Chromium. The probe loads the synthetic Paper Reading Framework seed and records Chromium accessibility names grouped by their surrounding visual section. The first accessibility-tree line records the element role and name. Text immediately after a colon is the fixture value.

The primary and variant textareas have no programmatic name. Three placeholder selectors lack names, and three default inputs share the same generic name. Tags, Description and Prompt title each resolve by their existing labels. [Baseline](baseline.json)

Labels should identify controls and their purpose, including repeated controls with visible row context. The probe checks the browser's accessibility representation. Native speech and screen-reader workflows need separate verification. [W3C form labeling guidance](https://www.w3.org/WAI/tutorials/forms/labels/)
