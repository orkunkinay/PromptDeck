import { createHash } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
const source = process.argv[2],
  output = process.argv[3],
  tmp = await fs.mkdtemp(path.join(os.tmpdir(), "pd-exact-independent-")),
  library = path.join(tmp, "library.json"),
  cli = source + "/bin/promptdeck.mjs",
  time = "2026-01-02T00:00:00Z",
  make = (id, body) => ({
    id,
    command: "/" + id,
    aliases: [],
    title: id,
    body,
    tags: [],
    description: "",
    defaultVersionId: "v1",
    versions: [
      {
        id: "v1",
        promptId: id,
        label: "Original",
        content: body,
        changelog: "Fixture",
        createdAt: time,
        createdBy: "local user",
        isDefault: true,
      },
    ],
    variables: {},
    variants: [],
    usageCount: 0,
    createdAt: time,
    updatedAt: time,
  }),
  payload = "  Ελληνικά 👩🏽‍💻 e\u0301\t\u0000\r\n尾\t  \n\n",
  p = make("bytes", payload),
  empty = make("empty", ""),
  template = make("template", "A{{optional}}|{{audience}}Z\r\n"),
  missing = make("missing", "A{{required}}Z");
p.versions.push({ ...p.versions[0], id: "v2", content: "VERSION\r\n" });
p.variants = [
  {
    id: "variant",
    promptId: "bytes",
    name: "Short",
    suffix: "short",
    description: "",
    content: "VARIANT\t ",
    createdAt: time,
    updatedAt: time,
  },
];
template.variables = {
  optional: { name: "optional", required: false, defaultValue: "" },
  audience: { name: "audience", required: true, defaultValue: "Π\n" },
};
missing.variables = { required: { name: "required", required: true } };
const results = [];
await fs.writeFile(
  library,
  JSON.stringify({
    prompts: [p, empty, template, missing],
    settings: { telemetryEnabled: false },
  }),
);
const original = await fs.readFile(library);
const call = (args, input) => {
  const r = spawnSync(process.execPath, [cli, "--library", library, ...args], {
    input,
    timeout: 3000,
  });
  return {
    status: r.status,
    stdout: r.stdout ?? Buffer.alloc(0),
    stderr: r.stderr?.toString(),
    error: r.error?.message,
  };
};
const add = (name, args, expected, status = 0) => {
  const r = call(args);
  results.push({
    name,
    passed: r.status === status && r.stdout.equals(Buffer.from(expected)),
    observed: {
      status: r.status,
      stdoutBase64: r.stdout.toString("base64"),
      stderr: r.stderr,
      error: r.error,
    },
    expectedBase64: Buffer.from(expected).toString("base64"),
  });
};
try {
  add(
    "exact before token binary unicode",
    ["print", "--exact", "/bytes"],
    payload,
  );
  add(
    "exact after token binary unicode",
    ["print", "/bytes", "--exact"],
    payload,
  );
  add("default framing pipe preserved", ["print", "/bytes"], payload + "\n");
  add(
    "explicit boolean false keeps framing",
    ["print", "--exact=false", "/bytes"],
    payload + "\n",
  );
  add("empty exact zero bytes", ["print", "--exact", "/empty"], "");
  add("exact version", ["print", "--exact", "/bytes:v2"], "VERSION\r\n");
  add("exact variant", ["print", "/bytes:short", "--exact"], "VARIANT\t ");
  add(
    "strict defaults and optional empty",
    ["print", "/template", "--strict", "--exact"],
    "A|Π\nZ\r\n",
  );
  add(
    "strict explicit vars preserve bytes",
    [
      "print",
      "--exact",
      "/template",
      "--strict",
      "--var",
      "audience= X\t ",
      "--var",
      "optional=",
    ],
    "A| X\t Z\r\n",
  );
  add(
    "strict missing zero stdout",
    ["print", "--exact", "/missing", "--strict"],
    "",
    1,
  );
  add(
    "malformed vars zero stdout",
    ["print", "--exact", "/template", "--vars", "{"],
    "",
    1,
  );
  add("absent token zero stdout", ["print", "--exact", "/absent"], "", 2);
  add("absent positional token zero stdout", ["print", "--exact"], "", 1);
  const after = await fs.readFile(library);
  results.push({
    name: "all print operations exact library bytes read-only",
    passed: original.equals(after),
    observed: { beforeBytes: original.length, afterBytes: after.length },
  });
  const captured = call(["print", "--exact", "/bytes"]),
    secondLib = path.join(tmp, "second.json"),
    round = spawnSync(
      process.execPath,
      [cli, "--library", secondLib, "add", "/round", "--file", "-"],
      { input: captured.stdout, timeout: 3000 },
    ),
    roundPrompt = await fs
      .readFile(secondLib, "utf8")
      .then((s) => JSON.parse(s).prompts.find((x) => x.command === "/round"))
      .catch(() => undefined);
  results.push({
    name: "exact print into real stdin capture roundtrip",
    passed: round.status === 0 && roundPrompt?.versions[0].content === payload,
    observed: {
      status: round.status,
      storedBase64: Buffer.from(
        roundPrompt?.versions[0].content ?? "",
      ).toString("base64"),
    },
  });
  const ptyDriver = new URL("./pty_capture.py", import.meta.url);
  const native = spawnSync(
    "python3",
    [fileURLToPath(ptyDriver), process.execPath, cli, library],
    { encoding: "utf8", timeout: 8000 },
  );
  for (const r of JSON.parse(native.stdout)) {
    results.push({
      name: "actual PTY " + (r.exact ? "exact" : "default") + " OPOST disabled",
      passed:
        r.status === 0 &&
        r.stdoutBase64 ===
          Buffer.from(payload + (r.exact ? "" : "\n")).toString("base64"),
      observed: r,
    });
  }
  const sourceRevision = process.env.PROMPTDECK_EVAL_COMMIT;
  if (!/^[a-f0-9]{40}$/.test(sourceRevision || ""))
    throw new Error("Set PROMPTDECK_EVAL_COMMIT to the full source revision.");
  const sourceHashes = {};
  for (const relative of [
    "src/cli/run.ts",
    "src/cli/args.ts",
    "src/core/library.ts",
    "src/core/resolve.ts",
    "bin/promptdeck.mjs",
  ]) {
    sourceHashes[relative] = createHash("sha256")
      .update(await fs.readFile(path.join(source, relative)))
      .digest("hex");
  }
  const provenance = {
    sourceRevision,
    sourceHashes,
    node: process.version,
    driverSha256: createHash("sha256")
      .update(await fs.readFile(new URL(import.meta.url)))
      .digest("hex"),
    ptyDriverSha256: createHash("sha256")
      .update(await fs.readFile(ptyDriver))
      .digest("hex"),
    sourceProvenance:
      "Caller-specified tracked archive; content hashes recorded independently.",
  };
  const report = {
    ...provenance,
    kind: "independent-cli-print-exact-bytes-v1",
    passed: results.filter((x) => x.passed).length,
    total: results.length,
    results,
  };
  await fs.writeFile(output, JSON.stringify(report, null, 2));
  console.log(
    JSON.stringify({
      passed: report.passed,
      total: report.total,
      failures: results.filter((x) => !x.passed),
    }),
  );
} finally {
  await fs.rm(tmp, { recursive: true, force: true });
}
