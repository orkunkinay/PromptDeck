---
name: promptdeck-product-memory
description: Maintain PromptDeck evidence, experiments, decisions, metrics, and recovery state across sessions.
---

Use [.product/README.md](../../../.product/README.md) as the memory index and follow the actual state schema and runner once present. Load the current state, latest decision, active experiment, relevant rejected ideas, and benchmark version. Read additional history only when it affects the task.

Record stable IDs, dates, source references, evidence type, hypotheses, original criteria, baseline and result paths, decision rationale, resource availability, and next action. Keep raw evidence immutable where practical. Record unknowns explicitly. Update machine state and human summaries together through supported runner operations to preserve consistency.

Example — A rejected content-search proposal remains linked to its failed evaluation. Reopen it only when new retrieval evidence addresses the recorded failure.

Evaluate whether another session can identify the current step, rerun the relevant validation, and explain the last decision without this conversation. Avoid duplicate documents with conflicting status, unverifiable claims, private prompt contents, or marking incomplete validation complete.

Repository lesson — Browser and file libraries contain user text. Product memory should use synthetic examples and sanitized findings, with links to local test artifacts that exclude private libraries.
