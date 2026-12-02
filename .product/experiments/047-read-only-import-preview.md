# 047. Keep CLI import dry-run read-only on first use

Accepted. The tested change is integrated in `4ad875edf9d52a44751921d3720f4a78295685b9`.

## Evidence and hypothesis

On a new file-library path, an actual packaged import dry-run exited successfully and said it wrote nothing. It created the previously absent parent directory, write-ownership namespace and an 11,674-byte file with five seed prompts. The incoming prompt was absent from that file. The preview counts were correct for the default seeded starting state. A dry-run against an existing library preserved exact bytes and directory entries. Deliberate first-use import added one authored prompt and enabled exact reuse. [Discovery](../evaluations/cli-dry-run-initialization-discovery-v1/)

Build the preview from the existing saved file or the initial library in memory as appropriate. Preserve the selected import strategy and existing output. Leave the filesystem unchanged until the caller performs the import. This helps people previewing a transfer or backup recovery, including automation that checks a path before treating it as initialized. Product frequency is unknown.

## Challenge

Moving initialization later must preserve preview accuracy. A preview that treats every missing library as empty would omit the normal seed prompts from its comparisons. Reuse the file store's existing seed policy. Propagate read and parse errors for existing files so the preview cannot mistake invalid data for a fresh start. The rsync trial-run contract provides a relevant precedent for comparing an observational preview with an actual run on equivalent input. [rsync manual](https://rsync.samba.org/ftp/rsync/rsync.1)

## Criteria to freeze before implementation

1. Actual CLI text and JSON dry-runs retain the expected new, unchanged, version and conflict counts against a missing library. Preserve the absence of the destination file, missing parents and write namespace. Include explicit and configured destination paths when useful. Repeating the preview leaves the same directory state and equivalent output.
2. Run the same backup through deliberate first-use import in a separate equivalent location. The initial seed policy, planned categories, exact imported authoring fields and subsequent reuse stay consistent. Check the shared core's explicit seedless mode without treating it as a CLI flag.
3. Existing valid and malformed libraries and malformed backups retain exact bytes and directory entries. Existing readonly previews still work while a cooperating process owns a write. Unit, type, CLI package and focused headless regression gates pass. Run fixed and independent checks on exact source. Native VS Code hosting and desktop input are outside this experiment.

## Decision and learning

The fixed suite improved from **4/7 to 7/7** scenarios and from **27/30 to 30/30** checks. The independent suite improved from **2/4 to 4/4**, with **21/21** checks. Text, JSON and seedless previews leave the absent destination and parent tree untouched. Preview counts still match deliberate apply across new rows, existing seeds, added versions and conflicts. Existing invalid data and directory read errors propagate while the exact stored bytes and entries remain intact. [Fixed evidence](../evaluations/cli-import-preview-v1/candidate-first.json) [Independent review](../evaluations/read-only-import-preview-v1/independent-review.md)

The read-only snapshot uses the same first-use construction as the guarded write path and falls back in memory only on an absent filesystem entry. Actual import still loads and plans within the owned transaction. The integrated CLI rebuilt byte for byte. **249** unit tests, **12** headless Chromium smoke tests, **17/17** file-ownership cases and **11/11** CLI export cases passed. Eight optional IndexedDB tests were skipped. The established body-memory search miss remains. No native editor process was started. [Integrated verification](../evaluations/cli-import-preview-v1/integrated-verification.json)
