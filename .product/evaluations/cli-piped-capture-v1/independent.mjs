import fs from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import { spawn, spawnSync } from "node:child_process";
import { pathToFileURL } from "node:url";
const source = process.argv[2],
  output = process.argv[3],
  { build } = await import(
    pathToFileURL(path.resolve("node_modules/esbuild/lib/main.js"))
  ),
  b = await build({
    stdin: {
      contents: `export {run} from ${JSON.stringify(source + "/src/cli/run.ts")};export {PromptLibrary} from ${JSON.stringify(source + "/src/core/library.ts")};`,
      resolveDir: source,
    },
    bundle: true,
    write: false,
    platform: "node",
    format: "esm",
    packages: "external",
  }),
  temp = await fs.mkdtemp(path.join(os.tmpdir(), "pd-capture-independent-"));
const module = path.join(temp, "runner.mjs");
await fs.writeFile(module, b.outputFiles[0].contents);
const { run, PromptLibrary } = await import(pathToFileURL(module)),
  results = [];
const cli = source + "/bin/promptdeck.mjs";
try {
  for (const f of [
    {
      name: "implicit throwing read",
      args: ["add", "/new"],
      reads: 1,
      status: 1,
    },
    {
      name: "empty invalid command before read",
      args: ["add", "/"],
      reads: 0,
      status: 1,
    },
    {
      name: "source conflict before read",
      args: ["add", "/new", "--content", "EXPLICIT", "--file", "-"],
      reads: 0,
      status: 1,
    },
    {
      name: "metadata edit leaves stdin",
      args: ["edit", "/existing", "--title", "Updated title"],
      reads: 0,
      status: 0,
    },
    {
      name: "editor conflict before read",
      args: ["add", "/new", "--edit", "--content", "X"],
      reads: 0,
      status: 1,
    },
  ]) {
    const library = path.join(temp, f.name + ".json"),
      lib = new PromptLibrary({ path: library, seed: false });
    lib.addPrompt({ command: "/existing", content: "Original body" });
    const before = await fs.readFile(library, "utf8");
    let reads = 0;
    const errors = [];
    const io = {
      stdout() {},
      stderr(t) {
        errors.push(t);
      },
      copy() {
        throw Error("No clipboard");
      },
      clipboardAvailable: () => false,
      createLibrary: () => new PromptLibrary({ path: library, seed: false }),
      readFile: (p) => {
        throw Error("unexpected file");
      },
      writeFile() {
        throw Error("unexpected writeFile");
      },
      readStdin() {
        reads++;
        throw Error("Synthetic broken stdin");
      },
      stdinIsTTY: () => false,
      confirm: () => true,
      editInEditor: async () => {
        throw Error("unexpected editor");
      },
      platform: "darwin",
    };
    const status = await run(f.args, io),
      after = await fs.readFile(library, "utf8");
    results.push({
      name: f.name,
      passed:
        status === f.status &&
        reads === f.reads &&
        (f.status === 0
          ? lib.list().find((p) => p.command === "/existing").versions[0]
              .content === "Original body"
          : before === after),
      observed: { status, reads, errors, unchanged: before === after },
    });
  }
  const library = path.join(temp, "unicode.json"),
    payload = "数学 ∑ — 👩🏽‍💻 café\u0301";
  const unicode = spawnSync(
      process.execPath,
      [cli, "--library", library, "add", "/unicode"],
      { input: payload, encoding: "utf8", timeout: 3000 },
    ),
    stored = JSON.parse(await fs.readFile(library, "utf8")).prompts.find(
      (p) => p.command === "/unicode",
    ).versions[0].content;
  results.push({
    name: "actual unicode no trailing newline",
    passed: unicode.status === 0 && stored === payload,
    observed: { status: unicode.status, stored },
  });
  const heldlib = path.join(temp, "held.json");
  const held = await new Promise((resolve) => {
    const child = spawn(
      process.execPath,
      [cli, "--library", heldlib, "add", "/explicit", "--content", "EXPLICIT"],
      { stdio: ["pipe", "pipe", "pipe"] },
    );
    let err = "";
    child.stderr.on("data", (x) => (err += x));
    const timer = setTimeout(() => {
      child.kill("SIGKILL");
      resolve({ timedOut: true, error: err });
    }, 3000);
    child.on("exit", (status) => {
      clearTimeout(timer);
      child.stdin.destroy();
      resolve({ status, timedOut: false, error: err });
    });
  });
  results.push({
    name: "actual held open pipe explicit content does not wait EOF",
    passed: held.status === 0 && !held.timedOut,
    observed: held,
  });
  const py = `import os,pty,subprocess,json,sys\ncli,lib=sys.argv[1:]\nm,s=pty.openpty()\np=subprocess.Popen([${JSON.stringify(process.execPath)},cli,'--library',lib,'add','/tty'],stdin=s,stdout=subprocess.PIPE,stderr=subprocess.PIPE)\nos.close(s)\ntry:\n out,err=p.communicate(timeout=3);print(json.dumps({'status':p.returncode,'out':out.decode(),'err':err.decode()}))\nexcept subprocess.TimeoutExpired:\n p.kill();p.communicate();print(json.dumps({'timeout':True}))\nfinally:os.close(m)\n`;
  const pty = spawnSync(
      "python3",
      ["-c", py, cli, path.join(temp, "tty.json")],
      { encoding: "utf8", timeout: 5000 },
    ),
    native = JSON.parse(pty.stdout),
    ttyPrompt = JSON.parse(
      await fs.readFile(path.join(temp, "tty.json"), "utf8"),
    ).prompts.find((p) => p.command === "/tty");
  results.push({
    name: "actual PTY empty source exits without terminal input",
    passed: native.status === 0 && ttyPrompt.versions[0].content === "",
    observed: native,
  });
  const report = {
    source,
    passed: results.filter((r) => r.passed).length,
    total: results.length,
    results,
  };
  await fs.writeFile(output, JSON.stringify(report, null, 2));
  console.log(
    JSON.stringify({
      passed: report.passed,
      total: report.total,
      failures: results.filter((r) => !r.passed),
    }),
  );
} finally {
  await fs.rm(temp, { recursive: true, force: true });
}
