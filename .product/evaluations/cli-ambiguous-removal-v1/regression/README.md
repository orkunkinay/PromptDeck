# First O84 compatibility replays

Machine-pinned release `a07500f` was read directly. Git object `01f39fd1100ef2799831110b0d54a397a25de1a5` exists; archive CLI bytes exactly match `4a4cf50a1202fa4a585719998e833a0877ffda0bbc28961bcfc7f3406c292ac4`. Three recorded source hashes also match archive bytes and tracked Git objects. [Verification](provenance-first.json).

Each frozen suite ran unchanged once, sequentially, with a distinct fresh output and each runner's owned disposable files. No observer errors or incomplete suffixes; all four subprocess runner calls returned0. [Compact summary and complete raw digests](summary.json).

| Suite | Groups | Predicates |
| --- | --- | --- |
| O80 fixed complete-target scope |12/12|59/59|
| O80 independent scope/private confirmation |4/4|22/22|
| O48 fixed stale-confirmation ownership |7/7|70/70|
| O48 independent alias/removal/usage ownership |4/4|31/31|

O48's real held versioned-edit and equal-ID recreation answers remain stale/nonzero with exact latest bytes/mtime/history/settings, followed only by the separately explicit fresh-confirmation control. Canonical alias reassignment, target disappearance, removed whole library and unrelated/usage-only updates preserve the existing boundary. O80's literal owners, suffix rejection/read controls and private confirmation behaviors remain exact. These are compatibility outcomes, not independent evidence of the new ambiguous-address feature's value.

Complete original raw UTF-8 bytes are retained losslessly in `.raw.json.gz`; decoded and compressed hashes/sizes are in summary. Compression round-trip equality was checked before removing only the uncompressed owned working outputs. No behavior raw or frozen runner/scenario was altered. No favorable replay, source/ledger changes, release or push.

O80 reports owned child/fd/temp cleanup; O48 independent reports removed temp files and its finally closes children/fds. O48 fixed has no serialized cleanup flag, so do not invent one: its successful runner exit follows reviewed finally child/fd/tree disposal. None is an independent system process census. O80 caps90s overall/10s steps; unchanged O48 has10s process/confirmation steps and bounded termination waits, not an overall90s guarantee. Only owned pipes/private PTYs receive synthetic answers. No physical/global input, native windows, OS focus, real clipboard, user library or O40 replay.
