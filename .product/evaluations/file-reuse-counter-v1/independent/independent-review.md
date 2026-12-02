# Independent native reuse-counter review

Recommendation **accept** the narrow counter update at `a056a256392b7904a2096d0a6dffe94452583c36`, subject to the separate fixed CLI/browser/search and integration gates. The three distinct native fixtures, two uses each and expected results were frozen before baseline and candidate inspection. [Provenance](provenance.json) identifies the exact source, generated native bundle and scripts.

Actual native VS Code insertion passes 3/3 journeys and 48/48 constituent checks. The accepted `c17ecd85e999c08a69b2cbbea80043ab0e1a38d9` baseline passes 1/3 and 44/48. All six baseline insertions already completed exactly once with the expected Unicode/multiline body. Only the two missing/zero counter cases failed their exact-count predicate after both uses. The positive saved use-count case passed both uses before and after. [Baseline](baseline.json), [candidate](candidate.json).

| Initial usage / use | Candidate after use one | Candidate after use two |
| --- | --- | --- |
| 7 / absent | 8 / 8 | 9 / 9 |
| 3 / 0 | 4 / 4 | 5 / 5 |
| 2 / 11 | 3 / 12 | 4 / 13 |

The library persists across all six real Insert commands. Before one Enter, the observer verifies the unique synthetic native workbench, exact installed query and selected canonical row. Each operation closes the picker, inserts the exact current body, changes the document version and leaves the edited document dirty. It reads the saved file counters after the command settles. All original authored prompt fields, historical/default versions, settings and prompt updatedAt remain exact. The lastUsedAt field is a valid timestamp and the temporary clipboard recorder stays empty. The file counters are not inferred from a UI label or an in-memory object.

The source change captures both old counter values before either property is assigned. Missing and zero useCount use the old usageCount fallback. An existing positive useCount continues from its own saved value. The operation then increments each once and updates lastUsedAt inside the existing 040 ownership transaction. The `LibraryBusyError` catch, transaction boundaries, copy/insert side-effect ordering and secondary-statistic contention behavior remain identical. Existing stored inflated counters receive no migration. Shared search, browser persistence and ranking weights have no production changes in this experiment.

The original native target controls pass 4/4. The verified-readiness outcome observer from 038 passes 5/5, including reversed Unicode selection, multiple nonempty selections, CRLF cross-line edits, identical writable replacement and readonly rejection. It retains the original mutation/output predicates and waits for the actual selected native row before the original accept command. Its earlier calibration history remains in 038; it was reused without modification here. [Target controls](regression-target.json), [outcome controls](regression-outcome.json).

All runs used isolated synthetic file libraries and native profiles, exact built sources and the native API entry point. The generated bundle replaces clipboard writes with a file recorder, and these insertion journeys invoke none. All owned native processes and temporary profiles closed. No observer errors occurred. These results establish repeated-use arithmetic through native insertion; the fixed suite owns the broader browser parity, ranking and active-contention checks. Human usage frequency, ranking quality, timing, screen-reader interaction and system clipboard integration remain unmeasured.
