import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { createHash, randomUUID } from "node:crypto";
import type { Prompt, PromptDeckSettings } from "../shared/models/prompt";
import { ensureVariableDefinitions } from "../shared/promptCompiler/compiler";
import { defaultSettings } from "../shared/settings/defaultSettings";
import { seedPrompts } from "../shared/seedPrompts";
import { nowIso } from "../shared/utils/id";
import { resolveLibraryPath } from "./paths";

export const LIBRARY_KIND = "promptdeck.library";
export const LIBRARY_SCHEMA_VERSION = 1;

/**
 * On-disk shape of the local-first library file. This is intentionally close
 * to the backup format but uses its own `kind` so the two are never confused.
 * Prompts use the exact same {@link Prompt} model as the browser extension, so
 * backups round-trip without data loss.
 */
export interface LibraryFile {
  kind: typeof LIBRARY_KIND;
  schemaVersion: number;
  updatedAt: string;
  prompts: Prompt[];
  settings: PromptDeckSettings;
}

export interface FileStoreOptions {
  /** Absolute path to the library JSON file. Defaults to the resolved local path. */
  path?: string;
  /** Seed example prompts when creating a brand new library file. Defaults to true. */
  seed?: boolean;
}

export class LibraryBusyError extends Error {
  readonly code = "PROMPTDECK_LIBRARY_BUSY";

  constructor(libraryPath: string) {
    super(`The library at ${libraryPath} is busy or needs ownership recovery. Try again after the other writer finishes.`);
    this.name = "LibraryBusyError";
  }
}

export interface FileTransaction {
  load(): LibraryFile;
  readExisting(): LibraryFile | undefined;
  write(library: LibraryFile): void;
  restoreSettings(settings: PromptDeckSettings): LibraryFile;
}

const localOwner = createHash("sha256").update(os.hostname()).digest("hex");
const claimPattern = /^v1-([a-f0-9]{64})-([1-9][0-9]*)-([a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12})-[A-Za-z0-9]{6}$/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

/**
 * Bring a stored prompt up to the current model shape without losing data.
 * Mirrors the defensive normalization the browser repository applies so the
 * same prompts behave identically across surfaces.
 */
export function normalizePrompt(prompt: Prompt): Prompt {
  const defaultVersion =
    prompt.versions?.find((version) => version.id === prompt.defaultVersionId) || prompt.versions?.[0];
  const content = defaultVersion?.content || prompt.body || "";
  return {
    ...prompt,
    command: prompt.command.startsWith("/") ? prompt.command : `/${prompt.command}`,
    aliases: (prompt.aliases || []).map((alias) => (alias.startsWith("/") ? alias : `/${alias}`)),
    tags: prompt.tags || [],
    variants: prompt.variants || [],
    versions: prompt.versions || [],
    defaultVersionId: defaultVersion?.id || prompt.defaultVersionId || "v1",
    body: prompt.body || content,
    variables: ensureVariableDefinitions(content, prompt.variables || {}),
    createdAt: prompt.createdAt || nowIso(),
    updatedAt: prompt.updatedAt || nowIso(),
    usageCount: prompt.usageCount || 0
  };
}

export function createLibraryFile(prompts: Prompt[], settings: PromptDeckSettings = defaultSettings): LibraryFile {
  return {
    kind: LIBRARY_KIND,
    schemaVersion: LIBRARY_SCHEMA_VERSION,
    updatedAt: nowIso(),
    prompts: prompts.map(normalizePrompt),
    settings
  };
}

function coerceLibrary(raw: unknown): LibraryFile {
  if (!isRecord(raw) || !Array.isArray(raw.prompts)) {
    throw new Error("Library file is not a valid PromptDeck library.");
  }
  const settings = isRecord(raw.settings)
    ? ({ ...defaultSettings, ...raw.settings, telemetryEnabled: false } as PromptDeckSettings)
    : defaultSettings;
  return {
    kind: LIBRARY_KIND,
    schemaVersion: typeof raw.schemaVersion === "number" ? raw.schemaVersion : LIBRARY_SCHEMA_VERSION,
    updatedAt: typeof raw.updatedAt === "string" ? raw.updatedAt : nowIso(),
    prompts: (raw.prompts as Prompt[]).map(normalizePrompt),
    settings
  };
}

/**
 * A simple, synchronous, versioned JSON file store. Synchronous reads/writes
 * keep the CLI fast and predictable; the library files are small.
 */
export class FileStore {
  readonly path: string;
  private readonly seed: boolean;
  private transactionActive = false;

  constructor(options: FileStoreOptions = {}) {
    this.path = path.resolve(options.path || resolveLibraryPath());
    this.seed = options.seed ?? true;
  }

  exists(): boolean {
    return fs.existsSync(this.path);
  }

  /** Existing files can be read while another process owns a write. */
  load(): LibraryFile {
    if (this.exists()) return this.read(this.path);
    return this.transaction((transaction) => transaction.load());
  }

  /** Read saved state or the first-use baseline without creating files. */
  readSnapshot(): LibraryFile {
    try {
      return this.read(this.path);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
      return this.initialLibrary();
    }
  }

  private initialLibrary(): LibraryFile {
    return createLibraryFile(this.seed ? seedPrompts : []);
  }

  /** Replace a complete snapshot. Read-modify-write callers should use transaction. */
  write(library: LibraryFile): void {
    this.transaction((transaction) => transaction.write(library));
  }

  /** Run a short synchronous read/mutation/write operation with exclusive ownership. */
  transaction<T>(action: (transaction: FileTransaction) => T): T {
    if (this.transactionActive) throw new LibraryBusyError(this.path);
    this.transactionActive = true;
    let claim: string | undefined;
    let active = true;
    let committed = false;
    let failed = false;
    try {
      const dir = path.dirname(this.path);
      fs.mkdirSync(dir, { recursive: true });
      const destination = path.join(fs.realpathSync(dir), path.basename(this.path));
      claim = this.acquireClaim(destination);
      const assertActive = () => {
        if (!active) throw new Error("The library transaction has already ended.");
      };
      const transaction: FileTransaction = {
        load: () => {
          assertActive();
          if (fs.existsSync(destination)) return this.read(destination);
          const library = this.initialLibrary();
          this.writeAtomic(destination, library, () => { committed = true; });
          return library;
        },
        readExisting: () => {
          assertActive();
          return fs.existsSync(destination) ? this.read(destination) : undefined;
        },
        write: (library) => {
          assertActive();
          this.writeAtomic(destination, library, () => { committed = true; });
        },
        restoreSettings: (settings) => {
          assertActive();
          const raw = fs.existsSync(destination) ? this.readRaw(destination) : this.initialLibrary();
          const library = coerceLibrary(raw);
          // Validate through the usual reader, but retain the persisted records and unknown fields.
          this.writeAtomic(destination, { ...(raw as LibraryFile), settings }, () => { committed = true; });
          return { ...library, settings };
        }
      };
      const result = action(transaction);
      if (result && typeof (result as { then?: unknown }).then === "function") {
        throw new TypeError("Library transaction callbacks must be synchronous.");
      }
      return result;
    } catch (error) {
      failed = true;
      throw error;
    } finally {
      active = false;
      this.transactionActive = false;
      if (claim) {
        try {
          fs.rmdirSync(claim);
        } catch (error) {
          if (committed || failed) {
            process.emitWarning(
              `Library ownership cleanup failed at ${claim}. ${committed ? "The library write committed. Review the saved library before retrying." : "Resolve the ownership marker before retrying."}`,
              { code: committed ? "PROMPTDECK_LIBRARY_COMMITTED_CLEANUP" : "PROMPTDECK_LIBRARY_CLEANUP" }
            );
          } else {
            throw error;
          }
        }
      }
    }
  }

  private acquireClaim(destination: string): string {
    const namespace = path.join(path.dirname(destination), `.${path.basename(destination)}.promptdeck-writers`);
    try {
      fs.mkdirSync(namespace, { mode: 0o700 });
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
    }
    if (!fs.lstatSync(namespace).isDirectory()) throw new LibraryBusyError(this.path);
    const claim = fs.mkdtempSync(path.join(namespace, `v1-${localOwner}-${process.pid}-${randomUUID()}-`));
    try {
      for (const entry of fs.readdirSync(namespace, { withFileTypes: true })) {
        if (entry.name === path.basename(claim)) continue;
        const identity = claimPattern.exec(entry.name);
        if (!entry.isDirectory() || !identity || identity[1] !== localOwner) throw new LibraryBusyError(this.path);
        const pid = Number(identity[2]);
        if (!Number.isSafeInteger(pid)) throw new LibraryBusyError(this.path);
        try {
          process.kill(pid, 0);
          throw new LibraryBusyError(this.path);
        } catch (error) {
          if ((error as NodeJS.ErrnoException).code !== "ESRCH") throw new LibraryBusyError(this.path);
        }
        try {
          fs.rmdirSync(path.join(namespace, entry.name));
        } catch (error) {
          if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw new LibraryBusyError(this.path);
        }
      }
      return claim;
    } catch (error) {
      try { fs.rmdirSync(claim); } catch { /* Preserve the acquisition error. */ }
      throw error;
    }
  }

  private read(destination: string): LibraryFile {
    return coerceLibrary(this.readRaw(destination));
  }

  private readRaw(destination: string): unknown {
    const raw = fs.readFileSync(destination, "utf8");
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      throw new Error(`Library file at ${this.path} is not valid JSON.`);
    }
    return parsed;
  }

  private writeAtomic(destination: string, library: LibraryFile, onCommit: () => void): void {
    const dir = path.dirname(destination);
    fs.mkdirSync(dir, { recursive: true });
    const next: LibraryFile = { ...library, updatedAt: nowIso() };
    const data = `${JSON.stringify(next, null, 2)}\n`;
    // Write to a temp file in the same directory, then rename. rename() is
    // atomic on the same filesystem, so a crash or a concurrent reader never
    // sees a half-written library. The 0o600 mode keeps prompt text private.
    const tmp = path.join(dir, `.${path.basename(destination)}.${process.pid}.${randomUUID()}.tmp`);
    try {
      fs.writeFileSync(tmp, data, { encoding: "utf8", mode: 0o600 });
      fs.renameSync(tmp, destination);
      onCommit();
    } catch (error) {
      try {
        fs.rmSync(tmp, { force: true });
      } catch {
        // best-effort cleanup; surface the original error below
      }
      throw error;
    }
    // Ensure mode is tightened even when the file pre-existed with looser perms.
    try {
      fs.chmodSync(destination, 0o600);
    } catch {
      // Some filesystems (e.g. on Windows) do not support chmod; ignore.
    }
  }
}
