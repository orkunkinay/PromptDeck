# First structural comparison

Frozen observer/scenarios/fixture committed in `437c733` before launch. Each exact content bundle ran once, sequentially, using Chromium `149.0.7827.55`. Raw first receipts are [baseline](baseline-first.json) and [candidate](candidate-first.json). No observer failure, page error or clipboard call; both owned browsers, loopback servers and temporary profiles closed/removed.

| Case | Accepted `72dcbbd` | First candidate `b07c2422491d34c544cb07a368c449ad5fad0413` |
| --- | --- | --- |
| Replacement across false wrapper containing only a true child | Fail | Fail |
| Direct insertion inside re-enabled child | Pass | Pass |

The negative's precondition checks passed: root and both endpoints were editable, wrapper was not editable, inner child was editable. Both packages produced exactly:

```html
<span id="left">PRE ORCHID-ISLAND-EXACT Ω</span><span id="right">|POST</span>
```

The original wrapper and inner child were disconnected and no longer owned their IDs. Each package consumed Enter (host receipt count 0), proposed one synthetic `beforeinput`, produced one trusted insertion input and one extension input notification, and incremented real persisted usage from 0 to 1. Main and isolated-world clipboard counters stayed zero. The inner-child positive retained the false ancestor and immutable marker, inserted exact body with expected caret/focus, produced both input receipts and one persisted usage increment, and preserved authored prompt fields.

Conclusion: first candidate does not protect this structural replacement boundary. The positive shows that preserving the wrapper need not mean blanket rejection of its explicitly re-enabled child. These are seeded synthetic DOM/selection observations; they establish a concrete implementation gap, not natural prevalence or general framework compatibility. No primary suite, product source or criteria changed after freezing.
