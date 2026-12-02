# Native entered placeholder values discovery

Actual isolated VS Code 1.147.0 InputBox entry on accepted source `9bc0312e0128566a2319d87b78941deec9817587` accepted a supplied value for `{{__proto__}}` and then inserted the unresolved token. A mixed template inserted the ordinary and `constructor` values while leaving `{{__proto__}}` unresolved. The same saved fixture and explicit supplied values passed strict packaged CLI rendering.

[Native raw evidence](native-baseline.json) completed five synthetic cases in one run with three passing expected outcomes. Ordinary and `constructor` inputs inserted their exact values. Input cancellation preserved the original document and produced no insertion. The two failed fidelity outcomes are single `__proto__` and the mixed three-name case. [CLI parity](cli-parity.json) passes all four noncancel cases with the exact expected bytes. No observer corrections or retries were needed.

Each native prompt was selected through a verified isolated workbench, and its active row is recorded before acceptance. Every subsequent actual InputBox includes its displayed prompt/title, input value read back before Enter and exact document result. The single failing case recorded `PROTO-VALUE` in the `__proto__` InputBox and `BEFORE\n{{__proto__}}\nAFTER` in the document. The mixed case recorded all three distinct entered values and `BEFORE\nORDINARY-MIX|{{__proto__}}|CONSTRUCTOR-MIX\nAFTER`. Native and CLI fixtures were constructed with own variable-definition properties using `Object.fromEntries`, so object-literal `__proto__` syntax did not erase the fixture definition.

Source inspection suggests a bounded cause. Native `materializeContent` accumulates entered strings in `const values = {}` and assigns `values[name] = input`. Assignment to inherited `__proto__` does not create an own string property. The shared compiler deliberately reads only own supplied values. The CLI uses `Object.create(null)` for its value dictionary, and its strict renderer accepts the same valid placeholder. This is a supported-name fidelity hypothesis established by the actual entry points; broader required-blank behavior was not evaluated.

The directly spawned host exited 0 and its temporary profile was removed. The loopback native renderer title and workbench URL were verified before each input. The generated temporary extension records any clipboard write to a file boundary; Insert with an active synthetic editor exercised the editor path. No system clipboard, user profile/library or user app focus was used. These results do not measure prevalence, human task time or adoption.

```sh
node .product/evaluations/vscode-placeholder-values-discovery-v1/run.mjs SOURCE FULL_REVISION /tmp/native-values.json
node .product/evaluations/vscode-placeholder-values-discovery-v1/cli.mjs SOURCE FULL_REVISION /tmp/cli-values.json
```

The source archive must already contain the built native extension and packaged CLI. This discovery adds no product implementation or acceptance decision.
