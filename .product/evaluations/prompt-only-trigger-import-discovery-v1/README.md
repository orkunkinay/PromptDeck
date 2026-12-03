# Trigger-only prompt import observation — offline preparation

Prospective O89 [registration](../../experiments/089-prompt-only-import-trigger-discovery.md), `1214288`. No runtime or browser has launched. No import outcome is claimed. O88's [first stopped observation](../settings-free-import-discovery-v1/first-observation/) remains untouched: its real trigger write succeeded, Theme stayed Light, and Apply never occurred.

`generate.mjs` reads and SHA-256 checks exact Git objects from `f417927bca75c6a1d3fb1dc7e460fb170e9cb445`. It makes a new, exclusive private directory containing the existing runner, gates, parser preflight, fixture and byte-identical guard helper. It removes the Theme interaction block and changes only the fixture's external changes from trigger plus Theme to trigger alone. The complete prompt-only backup and initial settings/history remain exact. Helper imports relocate to the copied, hash-pinned helper; dependency resolution requires the existing repository node_modules to be symlinked in the generated directory. No dependency is added.

The peer must produce exactly one trusted trigger input and one successful complete settings write/returned settings document. Its whole durable settings must match the intended trigger-only state before Apply; setup failure stops before Apply. Generic Theme event capture stays active and any Theme action invalidates the observation. Historical raw/chrome preferences, full prompt/history, preview request/reply, mode, actual Apply mutations, recovery backup envelope, guards, bounded cleanup and both control gates remain. Exact mode/Apply counts and no later peer write are also checked. Valid zero-write and changed-payload import outcomes remain valid without stale-replay support; they are never rejected for contradicting the hypothesis.

`generation.json` pins every input and generated file. `fixture.json` preserves the exact backup envelope. `offline-checks.json` records syntax checks, deterministic byte-identical second generation, all 13 inherited outcome controls (the untrusted Theme-specific case becomes untrusted trigger), and 10 added peer/count controls, 23/23 total. `offline-parser.json` records 4/4 actual parser/validator calls from accepted source `05b73b5e5ff4ab7baf182aad9af7d59fd2ae38ad`, archive `/tmp/promptdeck-086-accepted-ZAD5kB`. Package options SHA is `da1d1d49af815ef342ac62a15cd5a105b363387d4ec6156ac97bebefe9f865c6`; executable SHA remains `b1b9e2dd063115031f08eadc10ed381ca0fa05b2284baff8f721d87f5f0f61b7`. The machine release file is in the O88 evaluation directory, not the archive root; its exact hash is recorded in offline checks.

Generate only (does not launch):

```sh
node .product/evaluations/prompt-only-trigger-import-discovery-v1/generate.mjs NEW_PRIVATE_DIRECTORY
node NEW_PRIVATE_DIRECTORY/check-gates.mjs
```

Runtime remains blocked pending explicit coordinator release. After release, retain the original runner arguments: exact archive, source revision, options SHA, executable SHA, exclusive raw JSON output. Each of the same three arms runs once within the inherited 90s/4MiB/operation and cleanup bounds. Capture raw requests/replies, direct IndexedDB/chrome prefs and recovery envelope, including setup faults. No claim about Theme usability, prevalence, adoption or user satisfaction follows from this synthetic observation.
