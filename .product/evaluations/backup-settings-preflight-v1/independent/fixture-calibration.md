# Runtime fixture metadata calibration

The exact first baseline setup failed before preview because the synthetic versions omitted the runtime-required changelog string. baseline-setup-first.json preserves the exception and cleanup receipt. fixture-before-runtime-metadata.json retains the exact original frozen fixture. No import mode was reached or scored.

All synthetic versions now carry only the required changelog metadata. Prompt identity, content, version history, settings values, malformed favorite-map field, safety snapshot records and product criteria are unchanged. The corrected fixture is frozen before the scored baseline and candidate inspection. The baseline runs again against the same exact approved O63 package.

An earlier shared-path preparation collision was corrected in94a3c186 before any browser launch. Exact browser README/scenarios/fixture bytes were verified against6ce5df5 then. CLI work is isolated under independent/cli and must not be staged by this browser role.
