---
name: promptdeck-product-experimentation
description: Design and implement small, reversible PromptDeck experiments with predeclared success criteria.
---

Load the selected opportunity and baseline through [product memory](../../../.product/README.md). Register the hypothesis, intended user outcome, success thresholds, guardrails, fixed scenarios, validation commands, and rollback approach before editing product code.

Implement the smallest change that can test the mechanism. Preserve supported old data and existing entry points. Run targeted evaluations first, then required repository checks and the relevant fixed regression suite. Record raw outputs, revision, environment, resource use, unexpected results, and limitations. Request independent review before accepting the experiment.

Example — Change one ranking rule, measure the registered target's rank on development queries, and run untouched exact-command and ambiguous-query holdouts.

Evaluate benefits and regressions against the original criteria. A failed hypothesis may yield a useful rejection. Avoid moving thresholds after seeing results, bundling unrelated features, or retaining work because it took time.

Repository lesson — Shared ranking and resolution feed multiple interfaces. A search experiment must check callers beyond the browser manager and preserve exact command and alias behavior.
