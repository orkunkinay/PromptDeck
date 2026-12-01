---
name: promptdeck-synthetic-user-testing
description: Design and run explicitly synthetic PromptDeck persona scenarios and library fixtures.
---

Use the versioned suite in [.product/evaluations/v1](../../../.product/evaluations/v1). Cover first-time, casual AI, engineering, prompt engineering, research, power, privacy-conscious, and non-technical contexts through task goals and knowledge assumptions. Avoid demographic stereotypes.

Generate deterministic libraries with recorded seeds and sizes. Include similar titles, duplicate content, old metadata, variants, placeholders, unfamiliar commands, ambiguous queries, and thousands of records. Keep development cases separate from fixed holdouts. State the target and success criteria before running each task.

Example — A researcher remembers that a prompt asks for limitations but forgets its title. Specify the target prompt and acceptable rank before measuring retrieval.

Report synthetic completion, errors, interaction effort, and environment. Human cognition, retention, adoption, and satisfaction remain unmeasured. Avoid letting persona narration substitute for an observed interface action.

Repository lesson — Search depends on usage, recency, favorites, and host statistics. Fixtures need controlled timestamps and usage distributions so ranking differences can be reproduced.
