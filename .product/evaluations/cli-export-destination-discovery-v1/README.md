# Exporting into the active file library

Actual packaged CLI at exact accepted `9bc0312e0128566a2319d87b78941deec9817587` accepts its active library path as the export destination. It returns status 0 and an Exported backup acknowledgement, then ordinary reuse and listing fail because that file now has the backup envelope. A subsequent ordinary replace import from a separate safe backup fails against the same invalid target. The prompt text and histories remain intact within the overwritten backup envelope. This is a verified library-availability failure, not proof of irrecoverable content loss. [Receipts, checks and hashes](discovery.json)

Three targeted synthetic probes were run on a clean tracked archive with its normal bundled CLI. The native VS Code slot and system clipboard were unused.

| Probe | Observed result |
| --- | --- |
| stdin capture → exact alias print → content edit → safe export → fresh replace import → alias reuse | All commands status 0. Unicode/CRLF initial capture and later LF body survive exactly, two versions stay intact, exported rows/settings match, ordinary export preserves source bytes and the imported alias prints the exact current body. |
| Export to the active library path itself | Status 0 and successful export acknowledgement. File kind changes from `promptdeck.library` to `promptdeck.backup`. Exact print and list each return status 1 with an invalid-library message. The envelope still holds the exact original prompts. |
| Import a separate safe backup into that overwritten active target | Status 1 with the same invalid-library message. Target bytes stay unchanged. The identical safe backup imported successfully into a fresh library in the positive probe. |

Strict structural equality of imported prompt objects was false in the positive probe. The only change was the existing backup validator adding `useCount: 0` to every source row where that field was absent. All normalized records, authored fields, two-version text, settings and effective reuse matched. The initial raw observation is retained as `initial-observation.raw.json.gz`. A second pass added the omitted restored-file payload to the observer and confirmed this exact enrichment while reproducing the export/recovery outcomes. The positive equality failure is retained, and is not presented as content loss.

The CLI's `cmdExport` reads `exportBackupString` and writes the caller's output through generic IO. It does not check whether that destination is the active library. File-library loading expects top-level prompts, while backup rows are under `data.prompts`. The normal import path also loads its target library when planning the import, which explains the blocked recovery action. These source observations support the exact subprocess results.

The tracked native VS Code `exportBackup` command also calls `fs.writeFileSync(target.fsPath, openLibrary().exportBackupString())` after its save dialog. That is a separate source observation with a recorded source hash. Its native dialog/output path was not executed in these probes. A future experiment should verify it independently before making a native product claim. Relative paths, symlinks, hard links, concurrent exports, file permissions and general export failure recovery remain untested.

```sh
node .product/evaluations/cli-export-destination-discovery-v1/run.mjs SOURCE FULL_REVISION /tmp/export-destination.json
```

`SOURCE` needs its normal built `bin/promptdeck.mjs`. The runner uses Node built-ins, direct subprocess buffers and explicit synthetic library paths. It sends actual UTF-8 stdin and compares bytes without trimming. It records exit/status output, source/bundle/observer identities and both file kinds/checksums. The complete raw is compressed in `discovery.raw.json.gz`, with compressed/decoded SHA-256 in the summary. All directly spawned children and temporary libraries/backups were closed and removed. No product code, migration, ledger or push is involved. Population frequency and human understanding of destination selection remain unknown.

This is worth prioritizing as a small destination-ownership experiment because a successful backup action makes the selected active library unavailable through normal interfaces and prevents the ordinary recovery command. The surrounding capture/reuse job already works. A destination guard can be evaluated without introducing another storage format or service. Retain an explicit overwrite policy for ordinary backup files and test aliases to the active destination before accepting any implementation.
