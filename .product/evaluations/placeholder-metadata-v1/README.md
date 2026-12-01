# Placeholder metadata v1

Run the same synthetic browser suite against an isolated baseline and candidate build. It loads the real extension into a fresh Chromium profile, creates a prompt through the manager, and saves additional fixtures through the existing runtime storage boundary.

```sh
node .product/evaluations/placeholder-metadata-v1/run.mjs /path/to/dist /tmp/metadata-result.json
```

The nine fixed cases cover first-save default retention, major and minor version behavior, complete variable definitions, removed placeholders, no-content normalization against the selected default, direct repository creation and supported object-property names. The case list hash must stay equal between compared results. Each invocation removes its profile. The result separates each outcome so successful version counts cannot conceal missing definitions.

The baseline was built from `1095ab5`. It passed 3/9 cases. Major and minor content behavior and no-content normalization passed. New metadata was pruned against the old default before the edit took effect. The candidate `31e0393` passed 9/9. These are synthetic outcomes. The suite does not measure human task time, adoption or screen-reader behavior.

Keep the source tree next to its built dist directory so the result can identify the repository implementation checksum. Set `PROMPTDECK_EVAL_COMMIT` to record its source revision. Fixture messages and returned data cross the automation boundary as JSON text so supported object-property names survive serialization.
