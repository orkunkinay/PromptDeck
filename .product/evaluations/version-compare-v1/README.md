# Initial version comparison cost

```sh
node .product/evaluations/version-compare-v1/compute.mjs "$PWD"
node .product/evaluations/version-compare-v1/browser.mjs ./dist
```

The Node probe bundles the selected checkout's existing diff function and records five samples for identical and single-edited synthetic bodies at 100, 1,000 and 3,000 lines. The Chromium probe stores each same-version body in a disposable profile and records three navigations per size at 1,280 and 640 pixels. The elapsed time ends when the expected editor title appears. The instrumentation also verifies the rendered diff row count. Figures include environment and browser overhead and are not human task times.

At 3,000 identical lines, the measured median was approximately 126 ms in Node and 189 ms for the wide manager to open. The narrow manager took about 145 ms and rendered the comparison rows even while its version rail was hidden. [Baseline](baseline.json)
