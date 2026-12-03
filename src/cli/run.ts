import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { createInterface } from "node:readline/promises";
import type { Prompt } from "../shared/models/prompt";
import type { ImportMode } from "../shared/backup";
import { PromptLibrary } from "../core/library";
import { clipboardAvailable as defaultClipboardAvailable, copyToClipboard, type ClipboardResult } from "../core/clipboard";
import { parsePromptDocument, promptTemplate, serializePromptDocument } from "../core/promptDocument";
import { compilePrompt } from "../shared/promptCompiler/compiler";
import { commandToId } from "../shared/utils/id";
import { findPromptForRemoval, type TokenResolution } from "../core/resolve";
import { flagBool, flagString, parseArgs } from "./args";

export const VERSION = "0.1.0";

export const EXIT_OK = 0;
export const EXIT_ERROR = 1;
export const EXIT_NOT_FOUND = 2;
export const EXIT_CLIPBOARD = 3;

export interface EditorDraft {
  text: string;
  filePath: string;
  dispose(): void;
}

export interface CliIO {
  stdout(text: string, appendNewline?: boolean): void;
  stderr(text: string): void;
  copy(text: string): ClipboardResult;
  clipboardAvailable(): boolean;
  createLibrary(libraryPath?: string): PromptLibrary;
  readFile(filePath: string): string;
  writeFile(filePath: string, data: string): void;
  /** Read the full stdin body after selecting it as the content source. */
  readStdin(): string;
  /** Whether stdin is attached to an interactive terminal. */
  stdinIsTTY(): boolean;
  /** Ask a yes/no terminal question. */
  confirm(question: string): boolean | Promise<boolean>;
  /** Open the user's editor with initial content; undefined means editor failed/cancelled. */
  editInEditor(initial: string, ext?: string): Promise<string | EditorDraft | undefined>;
  /** Optional terminal picker; returns the selected token, or undefined if cancelled. */
  interactivePick?(library: PromptLibrary): Promise<string | undefined>;
  platform: NodeJS.Platform;
}

const HELP = `PromptDeck — local-first prompt library

Usage:
  promptdeck <command> [options]

Commands:
  list                          List all prompts.
  search <query>                Search prompts by command, alias, title, tags, description.
  show <token>                  Show a prompt and its resolved content.
  copy <token>                  Copy resolved prompt content to the clipboard.
  print <token>                 Print resolved prompt content to stdout (pipe-friendly).
  add <command>                 Create a new prompt (content via --content/--file/stdin).
  edit <command-or-id>          Update a prompt's metadata and/or content.
  rm <command-or-id>            Delete a prompt.
  import <backup.json> | --stdin  Import a backup file or a complete backup from stdin.
  export [output.json]          Export the local library as a PromptDeck backup ("-" for stdout).
  pick                          Interactively search and copy a prompt.
  doctor                        Report storage path, prompt count, schema, clipboard status.

Tokens:
  Reuse tokens are "command[:suffix]" where suffix selects a variant or version,
  e.g. "paper", "/paper-reading:short", "commit-message:v2".
  edit and rm require a unique whole prompt's exact command, alias or ID.
  A complete literal address may contain a colon.
  With edit, --minor updates that whole owner's default version.

Options:
  --json                        Machine-readable JSON output (list, search, show, doctor).
  --limit <n>                   Limit search results.
  --var name=value              Fill a {{placeholder}} (repeatable; copy/print).
  --vars <file.json>            Fill placeholders from a JSON object of name/value pairs.
  --strict                      Fail if required placeholders are left unfilled (copy/print).
  --exact                       Print content without appending a newline (print).
  --content <text>              Prompt body for add/edit.
  --file <path>                 Read the prompt body from a file ("-" for stdin) for add/edit.
  -e, --edit                    Open $EDITOR on a prompt document for add/edit.
  --title <text>                Prompt title for add/edit.
  --tags a,b,c                  Comma-separated tags for add/edit.
  --alias <name>                Alias for add/edit (repeatable).
  --desc <text>                 Description for add/edit.
  --minor                       Edit the default version in place instead of versioning.
  --new-version                 With edit --edit, save as a new version instead of in place.
  --yes                         Skip delete confirmation.
  --dry-run                     Preview an import without writing.
  --mode <merge-safe|merge-update|replace>   Import strategy (default: merge-safe).
  --library <path>              Use a specific library file.
  -h, --help                    Show help.
  --version                     Show version.

Storage:
  Default library: ~/.promptdeck/library.json
  Override with PROMPTDECK_LIBRARY (file) or PROMPTDECK_HOME (directory).
`;

function promptSummary(prompt: Prompt): Record<string, unknown> {
  return {
    id: prompt.id,
    title: prompt.title,
    command: prompt.command,
    aliases: prompt.aliases,
    tags: prompt.tags,
    description: prompt.description,
    defaultVersionId: prompt.defaultVersionId,
    versions: prompt.versions.map((version) => ({ id: version.id, label: version.label })),
    variants: prompt.variants.map((variant) => ({ name: variant.name, suffix: variant.suffix })),
    usageCount: prompt.usageCount || 0
  };
}

function suffixHint(prompt: Prompt): string {
  const hints = [
    ...prompt.variants.map((variant) => variant.suffix),
    ...prompt.versions.filter((version) => version.id !== prompt.defaultVersionId).map((version) => version.id)
  ];
  return hints.length ? ` (${hints.join(", ")})` : "";
}

function libraryFrom(io: CliIO, flags: Record<string, string | boolean>): PromptLibrary {
  return io.createLibrary(flagString(flags, "library"));
}

interface VariableValues {
  values: Record<string, string>;
  /** True when the user supplied any --var/--vars, so we should compile. */
  provided: boolean;
  error?: string;
}

/** Gather placeholder values from `--vars <file>` and repeated `--var name=value`. */
function collectValues(io: CliIO, flags: Record<string, string | boolean>, lists: Record<string, string[]>): VariableValues {
  const values: Record<string, string> = Object.create(null);
  let provided = false;

  const varsFile = flagString(flags, "vars");
  if (varsFile) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(io.readFile(varsFile));
    } catch (error) {
      return { values, provided, error: error instanceof Error ? error.message : `Could not read ${varsFile}.` };
    }
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return { values, provided, error: `${varsFile} must contain a JSON object of name/value pairs.` };
    }
    for (const [key, value] of Object.entries(parsed as Record<string, unknown>)) {
      values[key] = String(value);
    }
    provided = true;
  }

  for (const entry of lists.var || []) {
    const eq = entry.indexOf("=");
    if (eq === -1) {
      return { values, provided, error: `Invalid --var "${entry}". Use --var name=value.` };
    }
    values[entry.slice(0, eq)] = entry.slice(eq + 1);
    provided = true;
  }

  return { values, provided };
}

interface CompiledContent {
  content: string;
  missingRequired: string[];
}

/** Strict rendering validates placeholders even when no values were supplied. */
function compileResolved(resolution: TokenResolution, vars: VariableValues, strict = false): CompiledContent {
  if (!vars.provided && !strict) return { content: resolution.resolved.content, missingRequired: [] };
  const result = compilePrompt({
    content: resolution.resolved.content,
    values: vars.values,
    definitions: resolution.prompt.variables
  });
  return { content: result.compiled, missingRequired: result.missingRequired };
}

function splitList(value: string | undefined): string[] | undefined {
  if (value === undefined) return undefined;
  return value
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}

interface ContentArg {
  content?: string;
  error?: string;
}

function readContentArg(io: CliIO, flags: Record<string, string | boolean>, implicitStdin = false): ContentArg {
  const inline = flagString(flags, "content");
  const file = flagString(flags, "file");
  if (inline !== undefined && file !== undefined) {
    return { error: "Use either --content or --file, not both." };
  }
  if (inline !== undefined) return { content: inline };
  const source = file ?? (implicitStdin && !io.stdinIsTTY() ? "-" : undefined);
  if (source !== undefined) {
    try {
      return { content: source === "-" ? io.readStdin() : io.readFile(source) };
    } catch (error) {
      return { error: error instanceof Error ? error.message : `Could not read ${source === "-" ? "stdin" : source}.` };
    }
  }
  return {};
}

function authoringSourceError(flags: Record<string, string | boolean>): string | undefined {
  if ("content" in flags && typeof flags.content !== "string") {
    return "--content requires a text value. Use --content=<text> for text beginning with a dash, or --content= for empty text.";
  }
  if ("file" in flags && (typeof flags.file !== "string" || flags.file.length === 0)) {
    return "--file requires a non-empty path. Use --file=<path> for a path beginning with a dash, or --file - for stdin.";
  }
  if (!flagBool(flags, "edit")) return undefined;
  if (flagString(flags, "content") !== undefined || flagString(flags, "file") !== undefined) {
    return "Use --edit by itself; it cannot be combined with --content or --file.";
  }
  return undefined;
}

function releaseEditorDraft(io: CliIO, draft?: EditorDraft): void {
  if (!draft) return;
  try {
    draft.dispose();
  } catch {
    io.stderr(`The edit finished, but its temporary draft could not be removed: ${draft.filePath}`);
  }
}

function retainEditorDraft(io: CliIO, text: string, draft?: EditorDraft): void {
  let filePath = draft?.filePath;
  if (!filePath) {
    let directory: string | undefined;
    try {
      directory = fs.mkdtempSync(path.join(os.tmpdir(), "promptdeck-edit-"));
      filePath = path.join(directory, "prompt.prompt.md");
      fs.writeFileSync(filePath, text, { encoding: "utf8", mode: 0o600 });
    } catch {
      if (directory) {
        try { fs.rmSync(directory, { recursive: true, force: true }); } catch { /* Recovery failed before a draft was saved. */ }
      }
      io.stderr("The edited draft could not be saved to a recovery file. Keep the source editor's copy before closing it.");
      return;
    }
  }
  io.stderr(`Your edited draft is kept at ${filePath}. Open it to recover your changes before retrying.`);
}

async function readEditedDocument(io: CliIO, initial: string): Promise<{ text?: string; draft?: EditorDraft; error?: string; aborted?: boolean }> {
  const edited = await io.editInEditor(initial, ".prompt.md");
  if (edited === undefined) return { error: "Editor exited without saving a prompt document." };
  const text = typeof edited === "string" ? edited : edited.text;
  const draft = typeof edited === "string" ? undefined : edited;
  if (!text.trim() || text === initial) {
    releaseEditorDraft(io, draft);
    return { aborted: true };
  }
  return { text, draft };
}

async function cmdAdd(
  io: CliIO,
  positionals: string[],
  flags: Record<string, string | boolean>,
  lists: Record<string, string[]>
): Promise<number> {
  const command = positionals[0];
  if (!command) {
    io.stderr("Usage: promptdeck add <command> [--content <text> | --file <path>] [--title] [--tags a,b] [--alias x] [--desc]");
    return EXIT_ERROR;
  }
  const conflict = authoringSourceError(flags);
  if (conflict) {
    io.stderr(conflict);
    return EXIT_ERROR;
  }
  if (flagBool(flags, "edit")) {
    const edited = await readEditedDocument(io, promptTemplate(command));
    if (edited.error) {
      io.stderr(edited.error);
      return EXIT_ERROR;
    }
    if (edited.aborted || edited.text === undefined) {
      io.stderr("Aborted: prompt document was unchanged or empty.");
      return EXIT_OK;
    }
    let prompt: Prompt;
    try {
      prompt = libraryFrom(io, flags).addPrompt(parsePromptDocument(edited.text));
    } catch (err) {
      io.stderr(err instanceof Error ? err.message : "Could not add the prompt.");
      retainEditorDraft(io, edited.text, edited.draft);
      return EXIT_ERROR;
    }
    releaseEditorDraft(io, edited.draft);
    io.stderr(`Added ${prompt.command} (${prompt.id}).`);
    return EXIT_OK;
  }
  if (!commandToId(command)) {
    io.stderr("A command is required.");
    return EXIT_ERROR;
  }
  const { content, error } = readContentArg(io, flags, true);
  if (error) {
    io.stderr(error);
    return EXIT_ERROR;
  }
  try {
    const prompt = libraryFrom(io, flags).addPrompt({
      command,
      title: flagString(flags, "title"),
      tags: splitList(flagString(flags, "tags")),
      aliases: lists.alias,
      description: flagString(flags, "desc"),
      content
    });
    io.stderr(`Added ${prompt.command} (${prompt.id}).`);
    return EXIT_OK;
  } catch (err) {
    io.stderr(err instanceof Error ? err.message : "Could not add the prompt.");
    return EXIT_ERROR;
  }
}

async function cmdEdit(
  io: CliIO,
  positionals: string[],
  flags: Record<string, string | boolean>,
  lists: Record<string, string[]>
): Promise<number> {
  const token = positionals[0];
  if (!token) {
    io.stderr("Usage: promptdeck edit <command-or-id> [--content <text> | --file <path>] [--title] [--tags] [--alias] [--desc] [--minor]");
    return EXIT_ERROR;
  }
  const conflict = authoringSourceError(flags);
  if (conflict) {
    io.stderr(conflict);
    return EXIT_ERROR;
  }
  if (flagBool(flags, "edit")) {
    let changed: { text: string; draft?: EditorDraft } | undefined;
    try {
      const library = libraryFrom(io, flags);
      const existing = library.preparePromptForEdit(token);
      const initial = serializePromptDocument(existing);
      const edited = await readEditedDocument(io, initial);
      if (edited.error) {
        io.stderr(edited.error);
        return EXIT_ERROR;
      }
      if (edited.aborted || edited.text === undefined) {
        io.stderr("Aborted: prompt document was unchanged or empty.");
        return EXIT_OK;
      }
      changed = { text: edited.text, draft: edited.draft };
      const parsed = parsePromptDocument(edited.text);
      if (parsed.command !== existing.command) {
        throw new Error("Changing a prompt command is not supported when editing. Create a new prompt instead.");
      }
      const prompt = library.updatePrompt(token, {
        title: parsed.title,
        description: parsed.description,
        tags: parsed.tags,
        aliases: parsed.aliases,
        content: parsed.content,
        minor: !flagBool(flags, "new-version")
      }, { expectedPrompt: existing });
      releaseEditorDraft(io, edited.draft);
      changed = undefined;
      io.stderr(`Updated ${prompt.command} (${prompt.id}).`);
      return EXIT_OK;
    } catch (err) {
      const message = err instanceof Error ? err.message : "Could not edit the prompt.";
      io.stderr(message);
      if (changed) retainEditorDraft(io, changed.text, changed.draft);
      return message.startsWith("No prompt found") ? EXIT_NOT_FOUND : EXIT_ERROR;
    }
  }
  const { content, error } = readContentArg(io, flags);
  if (error) {
    io.stderr(error);
    return EXIT_ERROR;
  }
  try {
    const library = libraryFrom(io, flags);
    const changes = {
      title: flagString(flags, "title"),
      description: flagString(flags, "desc"),
      tags: splitList(flagString(flags, "tags")),
      aliases: lists.alias,
      content
    };
    if (Object.values(changes).every((value) => value === undefined)) {
      const prompt = library.readPromptForEdit(token);
      io.stderr(`No changes submitted for ${prompt.command}. Use --content, --file, --title, --tags, --alias, --desc, or --edit to edit the prompt.`);
      return EXIT_OK;
    }
    const prompt = library.updatePrompt(token, { ...changes, minor: flagBool(flags, "minor") });
    io.stderr(`Updated ${prompt.command} (${prompt.id}).`);
    return EXIT_OK;
  } catch (err) {
    const message = err instanceof Error ? err.message : "Could not edit the prompt.";
    io.stderr(message);
    return message.startsWith("No prompt found") ? EXIT_NOT_FOUND : EXIT_ERROR;
  }
}

async function cmdRemove(io: CliIO, positionals: string[], flags: Record<string, string | boolean>): Promise<number> {
  const token = positionals[0];
  if (!token) {
    io.stderr("Usage: promptdeck rm <command-or-id>");
    return EXIT_ERROR;
  }
  try {
    const library = libraryFrom(io, flags);
    const missing = `No prompt found for "${token}". Use the whole prompt's exact command, alias or ID.`;
    let expectedPrompt: Prompt | undefined;
    if (io.stdinIsTTY() && !flagBool(flags, "yes")) {
      let existing = findPromptForRemoval(library.store.readSnapshot().prompts, token);
      if (!existing) throw new Error(missing);
      existing = findPromptForRemoval(library.list(), token);
      if (!existing) throw new Error(missing);
      const confirmed = await io.confirm(`Delete ${existing.command}? [y/N] `);
      if (!confirmed) {
        io.stderr("Aborted.");
        return EXIT_OK;
      }
      expectedPrompt = existing;
    }
    const removed = library.removePrompt(token, { expectedPrompt });
    io.stderr(`Removed ${removed.command} (${removed.id}).`);
    return EXIT_OK;
  } catch (err) {
    const message = err instanceof Error ? err.message : "Could not remove the prompt.";
    io.stderr(message);
    return message.startsWith("No prompt found") ? EXIT_NOT_FOUND : EXIT_ERROR;
  }
}

function cmdList(io: CliIO, flags: Record<string, string | boolean>): number {
  const prompts = libraryFrom(io, flags).list();
  if (flagBool(flags, "json")) {
    io.stdout(JSON.stringify(prompts.map(promptSummary), null, 2));
    return EXIT_OK;
  }
  if (prompts.length === 0) {
    io.stderr("No prompts in the local library yet.");
    return EXIT_OK;
  }
  for (const prompt of prompts) {
    io.stdout(`${prompt.command}${suffixHint(prompt)}  —  ${prompt.title}`);
  }
  return EXIT_OK;
}

function cmdSearch(io: CliIO, positionals: string[], flags: Record<string, string | boolean>): number {
  const query = positionals.join(" ");
  if (!query) {
    io.stderr("Usage: promptdeck search <query>");
    return EXIT_ERROR;
  }
  let results = libraryFrom(io, flags).search(query);
  const limit = Number(flagString(flags, "limit"));
  if (Number.isFinite(limit) && limit > 0) results = results.slice(0, limit);

  if (flagBool(flags, "json")) {
    io.stdout(
      JSON.stringify(
        results.map((result) => ({ score: result.score, reason: result.reason, ...promptSummary(result.prompt) })),
        null,
        2
      )
    );
    return EXIT_OK;
  }
  if (results.length === 0) {
    io.stderr(`No prompts matched "${query}".`);
    return EXIT_NOT_FOUND;
  }
  for (const result of results) {
    io.stdout(`${result.prompt.command}${suffixHint(result.prompt)}  —  ${result.prompt.title}`);
  }
  return EXIT_OK;
}

function cmdShow(io: CliIO, positionals: string[], flags: Record<string, string | boolean>): number {
  const token = positionals[0];
  if (!token) {
    io.stderr("Usage: promptdeck show <command-or-id>[:variant-or-version]");
    return EXIT_ERROR;
  }
  const resolution = libraryFrom(io, flags).resolve(token);
  if (!resolution) {
    io.stderr(`No prompt found for "${token}".`);
    return EXIT_NOT_FOUND;
  }
  const { prompt, resolved } = resolution;
  if (flagBool(flags, "json")) {
    io.stdout(
      JSON.stringify(
        {
          ...promptSummary(prompt),
          resolved: { kind: resolved.kind, suffix: resolved.suffix, content: resolved.content }
        },
        null,
        2
      )
    );
    return EXIT_OK;
  }
  io.stdout(`# ${prompt.title}`);
  io.stdout(`Command: ${prompt.command}`);
  if (prompt.aliases.length) io.stdout(`Aliases: ${prompt.aliases.join(", ")}`);
  if (prompt.tags.length) io.stdout(`Tags: ${prompt.tags.join(", ")}`);
  if (prompt.description) io.stdout(`Description: ${prompt.description}`);
  if (prompt.variants.length) io.stdout(`Variants: ${prompt.variants.map((v) => v.suffix).join(", ")}`);
  io.stdout(`Resolved: ${resolved.kind}${resolved.suffix ? ` (${resolved.suffix})` : ""}`);
  io.stdout("");
  io.stdout(resolved.content);
  return EXIT_OK;
}

function cmdPrint(
  io: CliIO,
  positionals: string[],
  flags: Record<string, string | boolean>,
  lists: Record<string, string[]>
): number {
  const token = positionals[0];
  if (!token) {
    io.stderr("Usage: promptdeck print <command-or-id>[:variant-or-version] [--exact]");
    return EXIT_ERROR;
  }
  const resolution = libraryFrom(io, flags).resolve(token);
  if (!resolution) {
    io.stderr(`No prompt found for "${token}".`);
    return EXIT_NOT_FOUND;
  }
  const vars = collectValues(io, flags, lists);
  if (vars.error) {
    io.stderr(vars.error);
    return EXIT_ERROR;
  }
  const strict = flagBool(flags, "strict");
  const { content, missingRequired } = compileResolved(resolution, vars, strict);
  if (missingRequired.length && strict) {
    io.stderr(`Missing required variables: ${missingRequired.join(", ")}`);
    return EXIT_ERROR;
  }
  if (missingRequired.length) io.stderr(`Warning: unfilled variables: ${missingRequired.join(", ")}`);
  io.stdout(content, !flagBool(flags, "exact"));
  return EXIT_OK;
}

function copyResolved(io: CliIO, library: PromptLibrary, token: string, vars?: VariableValues, strict = false): number {
  const resolution = library.resolve(token);
  if (!resolution) {
    io.stderr(`No prompt found for "${token}".`);
    return EXIT_NOT_FOUND;
  }
  const { content, missingRequired } = compileResolved(resolution, vars || { values: {}, provided: false }, strict);
  if (missingRequired.length && strict) {
    io.stderr(`Missing required variables: ${missingRequired.join(", ")}`);
    return EXIT_ERROR;
  }
  if (!io.clipboardAvailable()) {
    io.stderr("Clipboard is not available. Use `promptdeck print` to write to stdout instead.");
    return EXIT_CLIPBOARD;
  }
  const result = io.copy(content);
  if (!result.ok) {
    io.stderr(result.reason || "Failed to copy to clipboard.");
    return EXIT_CLIPBOARD;
  }
  library.recordUsage(resolution.prompt.id);
  const label = resolution.resolved.suffix ? `${resolution.prompt.command}:${resolution.resolved.suffix}` : resolution.prompt.command;
  io.stderr(`Copied ${label} to the clipboard.`);
  if (missingRequired.length) io.stderr(`Warning: unfilled variables: ${missingRequired.join(", ")}`);
  return EXIT_OK;
}

function cmdCopy(
  io: CliIO,
  positionals: string[],
  flags: Record<string, string | boolean>,
  lists: Record<string, string[]>
): number {
  const token = positionals[0];
  if (!token) {
    io.stderr("Usage: promptdeck copy <command-or-id>[:variant-or-version]");
    return EXIT_ERROR;
  }
  const vars = collectValues(io, flags, lists);
  if (vars.error) {
    io.stderr(vars.error);
    return EXIT_ERROR;
  }
  return copyResolved(io, libraryFrom(io, flags), token, vars, flagBool(flags, "strict"));
}

function cmdImport(io: CliIO, positionals: string[], flags: Record<string, string | boolean>): number {
  const file = positionals[0];
  const fromStdin = flagBool(flags, "stdin");
  if (positionals.length && fromStdin) {
    io.stderr("Choose one backup source, either a file or --stdin.");
    return EXIT_ERROR;
  }
  if (!file && !fromStdin) {
    io.stderr("Usage: promptdeck import <backup.json> | --stdin [--mode merge-safe|merge-update|replace]");
    return EXIT_ERROR;
  }
  const mode = (flagString(flags, "mode") || "merge-safe") as ImportMode;
  if (!["merge-safe", "merge-update", "replace"].includes(mode)) {
    io.stderr(`Unknown import mode "${mode}". Use merge-safe, merge-update, or replace.`);
    return EXIT_ERROR;
  }
  let raw: unknown;
  try {
    const text = fromStdin ? io.readStdin() : io.readFile(file!);
    if (fromStdin && !text.trim()) {
      io.stderr("Stdin is empty. Pipe a complete PromptDeck backup to import --stdin.");
      return EXIT_ERROR;
    }
    raw = JSON.parse(text);
  } catch (error) {
    const message = error instanceof Error ? error.message : `Could not read ${fromStdin ? "stdin" : file}.`;
    io.stderr(fromStdin ? "Could not read a valid backup from stdin. Pipe a complete PromptDeck backup to import --stdin." : message);
    return EXIT_ERROR;
  }

  const library = libraryFrom(io, flags);

  if (flagBool(flags, "dry-run")) {
    try {
      const { plan, warnings } = library.planImport(raw, mode);
      const summary = plan.summary;
      if (flagBool(flags, "json")) {
        io.stdout(JSON.stringify({ mode, ...summary }, null, 2));
        return EXIT_OK;
      }
      if (plan.backup.data.prompts.length === 0) {
        io.stdout("Dry run (merge-update): restore settings only; keep all current prompts and history. No changes written.");
        return EXIT_OK;
      }
      io.stdout(`Dry run (${mode}) — no changes written:`);
      io.stdout(`  prompts in backup:        ${summary.promptCount}`);
      io.stdout(`  new:                      ${summary.newPromptCount}`);
      io.stdout(`  merged (added versions):  ${summary.mergedPromptCount}`);
      io.stdout(`  unchanged:                ${summary.unchangedPromptCount}`);
      io.stdout(`  conflicts:                ${summary.conflictCount}`);
      io.stdout(`  conflicts newer locally:  ${summary.newerLocalCount}`);
      warnings.forEach((warning) => io.stderr(`Warning: ${warning}`));
      return EXIT_OK;
    } catch (error) {
      io.stderr(error instanceof Error ? error.message : "Import preview failed.");
      return EXIT_ERROR;
    }
  }

  try {
    const result = library.importBackup(raw, mode);
    if (result.settingsOnly) {
      io.stderr("Settings restored. Current prompts and history were kept.");
      return EXIT_OK;
    }
    io.stderr(
      `Imported (${mode}): ${result.importedPromptCount} added, ${result.mergedPromptCount} merged, ` +
        `${result.replacedPromptCount} replaced, ${result.skippedConflictCount} skipped.`
    );
    result.warnings.forEach((warning) => io.stderr(`Warning: ${warning}`));
    return EXIT_OK;
  } catch (error) {
    io.stderr(error instanceof Error ? error.message : "Import failed.");
    return EXIT_ERROR;
  }
}

function physicalExportPath(filePath: string): string {
  try {
    return fs.realpathSync.native(filePath);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    try {
      const link = fs.readlinkSync(filePath);
      return physicalExportPath(path.isAbsolute(link) ? link : `${path.dirname(filePath)}${path.sep}${link}`);
    } catch (linkError) {
      if ((linkError as NodeJS.ErrnoException).code !== "ENOENT") throw linkError;
    }
    return path.join(physicalExportPath(path.dirname(filePath)), path.basename(filePath));
  }
}

function exportTargetsLibrary(libraryPath: string, target: string): boolean {
  const source = fs.statSync(libraryPath, { bigint: true, throwIfNoEntry: false });
  const destination = fs.statSync(target, { bigint: true, throwIfNoEntry: false });
  if (source && destination && source.dev === destination.dev && source.ino === destination.ino) return true;

  const sourceEntry = path.join(physicalExportPath(path.dirname(libraryPath)), path.basename(libraryPath));
  const destinationEntry = path.join(physicalExportPath(path.dirname(target)), path.basename(target));
  if (sourceEntry === destinationEntry) return true;

  // First-use creation replaces the final library entry, including a dangling symlink.
  const sourcePath = source ? physicalExportPath(libraryPath) : sourceEntry;
  return sourcePath === physicalExportPath(target);
}

function cmdExport(io: CliIO, positionals: string[], flags: Record<string, string | boolean>): number {
  const target = positionals[0];
  const library = libraryFrom(io, flags);
  if (!target || target === "-") {
    io.stdout(library.exportBackupString());
    return EXIT_OK;
  }
  const conflictMessage = "Choose a different backup path or use '-' for stdout. Export cannot overwrite the active library.";
  try {
    if (exportTargetsLibrary(library.path, target)) {
      io.stderr(conflictMessage);
      return EXIT_ERROR;
    }
  } catch (error) {
    io.stderr(error instanceof Error ? error.message : `Could not resolve ${target}.`);
    return EXIT_ERROR;
  }
  const missingLibrary = !library.store.exists();
  const data = library.exportBackupString();
  try {
    if (missingLibrary && exportTargetsLibrary(library.path, target)) {
      io.stderr(conflictMessage);
      return EXIT_ERROR;
    }
    io.writeFile(target, `${data}\n`);
    io.stderr(`Exported backup to ${target}.`);
    return EXIT_OK;
  } catch (error) {
    io.stderr(error instanceof Error ? error.message : `Could not write ${target}.`);
    return EXIT_ERROR;
  }
}

function cmdDoctor(io: CliIO, flags: Record<string, string | boolean>): number {
  const report = libraryFrom(io, flags).doctor();
  const clipboard = io.clipboardAvailable();
  if (flagBool(flags, "json")) {
    io.stdout(JSON.stringify({ ...report, clipboardAvailable: clipboard }, null, 2));
    return EXIT_OK;
  }
  io.stdout(`Library path:   ${report.libraryPath}`);
  io.stdout(`Library exists: ${report.libraryExists ? "yes" : "no (will be created on first use)"}`);
  io.stdout(`Prompts:        ${report.promptCount}`);
  io.stdout(`Versions:       ${report.versionCount}`);
  io.stdout(`Variants:       ${report.variantCount}`);
  io.stdout(`Schema version: ${report.schemaVersion}`);
  io.stdout(`Trigger:        ${report.settingsTrigger}`);
  io.stdout(`Clipboard:      ${clipboard ? "available" : "not available"}`);
  return EXIT_OK;
}

async function cmdPick(io: CliIO, flags: Record<string, string | boolean>): Promise<number> {
  if (!io.interactivePick) {
    io.stderr("Interactive pick is only available in a terminal. Use `promptdeck search` then `copy`.");
    return EXIT_ERROR;
  }
  const library = libraryFrom(io, flags);
  const token = await io.interactivePick(library);
  if (!token) {
    io.stderr("Cancelled.");
    return EXIT_OK;
  }
  return copyResolved(io, library, token);
}

export async function run(argv: string[], io: CliIO): Promise<number> {
  const options = {
    booleans: ["json", "help", "version", "yes", "strict", "minor", "new-version", "dry-run", "edit"],
    arrays: ["var", "alias"]
  };
  let parsed = parseArgs(argv, options);
  // Keep the parser's existing behavior for commands that do not support --exact.
  if (parsed.positionals[0] === "print" && parsed.flags.exact !== undefined) {
    parsed = parseArgs(argv, { ...options, booleans: [...options.booleans, "exact"] });
  }
  if (parsed.positionals[0] === "import" && parsed.flags.stdin !== undefined) {
    parsed = parseArgs(argv, { ...options, booleans: [...options.booleans, "stdin"] });
  }
  const { positionals, flags, lists } = parsed;
  const command = positionals.shift();

  if (flagBool(flags, "version")) {
    io.stdout(VERSION);
    return EXIT_OK;
  }
  if (!command || flagBool(flags, "help") || command === "help") {
    io.stdout(HELP);
    return EXIT_OK;
  }

  const libraryPath = flags.library;
  if (libraryPath !== undefined && (typeof libraryPath !== "string" || libraryPath.length === 0)) {
    io.stderr("--library requires a path value. Use --library=<path> when the path starts with '-'.");
    return EXIT_ERROR;
  }

  switch (command) {
    case "list":
      return cmdList(io, flags);
    case "search":
      return cmdSearch(io, positionals, flags);
    case "show":
      return cmdShow(io, positionals, flags);
    case "copy":
      return cmdCopy(io, positionals, flags, lists);
    case "print":
      return cmdPrint(io, positionals, flags, lists);
    case "add":
      return cmdAdd(io, positionals, flags, lists);
    case "edit":
      return cmdEdit(io, positionals, flags, lists);
    case "rm":
    case "remove":
      return cmdRemove(io, positionals, flags);
    case "import":
      return cmdImport(io, positionals, flags);
    case "export":
      return cmdExport(io, positionals, flags);
    case "doctor":
      return cmdDoctor(io, flags);
    case "pick":
      return cmdPick(io, flags);
    default:
      io.stderr(`Unknown command "${command}". Run "promptdeck --help".`);
      return EXIT_ERROR;
  }
}

/** Default IO wired to the real filesystem and clipboard. */
export function createDefaultIO(overrides: Partial<CliIO> = {}): CliIO {
  return {
    stdout: (text, appendNewline = true) => process.stdout.write(appendNewline ? `${text}\n` : text),
    stderr: (text) => process.stderr.write(`${text}\n`),
    copy: (text) => copyToClipboard(text),
    clipboardAvailable: () => defaultClipboardAvailable(),
    createLibrary: (libraryPath) => new PromptLibrary(libraryPath ? { path: libraryPath } : {}),
    readFile: (filePath) => fs.readFileSync(filePath, "utf8"),
    writeFile: (filePath, data) => fs.writeFileSync(filePath, data, "utf8"),
    readStdin: () => fs.readFileSync(0, "utf8"),
    stdinIsTTY: () => Boolean(process.stdin.isTTY),
    confirm: async (question) => {
      const rl = createInterface({ input: process.stdin, output: process.stderr });
      try {
        const answer = await rl.question(question);
        return answer.trim().toLowerCase() === "y" || answer.trim().toLowerCase() === "yes";
      } finally {
        rl.close();
      }
    },
    editInEditor: async (initial, ext = ".tmp") => {
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), "promptdeck-edit-"));
      const filePath = path.join(dir, `prompt${ext}`);
      let retained = false;
      try {
        fs.writeFileSync(filePath, initial, { encoding: "utf8", mode: 0o600 });
        const editor = process.env.EDITOR || process.env.VISUAL || "vi";
        const code = await new Promise<number | null>((resolve) => {
          const child = spawn(editor, [filePath], { stdio: "inherit", shell: true });
          child.on("error", () => resolve(1));
          child.on("close", resolve);
        });
        if (code !== 0) return undefined;
        const text = fs.readFileSync(filePath, "utf8");
        retained = true;
        return { text, filePath, dispose: () => fs.rmSync(dir, { recursive: true, force: true }) };
      } finally {
        if (!retained) fs.rmSync(dir, { recursive: true, force: true });
      }
    },
    platform: process.platform,
    ...overrides
  };
}
