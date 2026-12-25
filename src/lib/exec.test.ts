// exec.test.ts — the run log carries the EAS build id, and child processes do not get unrelated keys.
import { test } from "node:test";
import assert from "node:assert/strict";
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { parseBuildIds, runWrapped } from "./exec.js";

test("parseBuildIds reads one build or many, and returns [] when there is no id", () => {
  assert.deepEqual(parseBuildIds('[{"id":"a1"},{"id":"b2"}]\n'), ["a1", "b2"]);
  assert.deepEqual(parseBuildIds('{"id":"a1"}'), ["a1"]);
  for (const none of ["", "not json", "null", "[null, 1, {}]", '[{"id":""}]', '[{"id":7}]']) {
    assert.deepEqual(parseBuildIds(none), [], none);
  }
});

test("runWrapped writes the build id to the run log for eas build only", async () => {
  // The logger writes two levels above its own file, so a copy in a temp dir keeps the real log clean.
  const root = mkdtempSync(join(tmpdir(), "pebble-exec-"));
  try {
    cpSync(fileURLToPath(new URL(".", import.meta.url)), join(root, "dist", "lib"), { recursive: true });
    writeFileSync(join(root, "package.json"), '{"type":"module"}');
    writeFileSync(join(root, "eas"), `#!/bin/sh\necho '[{"id":"a1"},{"id":"b2"}]'\n`, { mode: 0o755 });
    const copy = (await import(
      pathToFileURL(join(root, "dist", "lib", "exec.js")).href
    )) as typeof import("./exec.js");

    const env = { PATH: `${root}:${process.env.PATH ?? ""}` };
    assert.equal(copy.runWrapped({ bin: "eas", args: ["build"] }, { viaNpx: false, env }).code, 0);
    assert.equal(copy.runWrapped({ bin: "eas", args: ["config"] }, { viaNpx: false, env }).code, 0);

    const rows = readFileSync(join(root, "logs", "runs.jsonl"), "utf8")
      .trim()
      .split("\n")
      .map((line) => JSON.parse(line) as { eas_build_id?: string });
    assert.deepEqual(rows.map((r) => r.eas_build_id), ["a1,b2", undefined]);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("runWrapped reports a child killed by a signal as a failure", () => {
  const res = runWrapped({ bin: "sh", args: ["-c", "kill -TERM $$"] }, { viaNpx: false, log: false });
  assert.notEqual(res.code, 0);
});

test("runWrapped does not log an eas build without a build id as ok", async () => {
  const root = mkdtempSync(join(tmpdir(), "pebble-exec-"));
  try {
    cpSync(fileURLToPath(new URL(".", import.meta.url)), join(root, "dist", "lib"), { recursive: true });
    writeFileSync(join(root, "package.json"), '{"type":"module"}');
    writeFileSync(join(root, "eas"), "#!/bin/sh\nexit 0\n", { mode: 0o755 });
    const copy = (await import(
      pathToFileURL(join(root, "dist", "lib", "exec.js")).href
    )) as typeof import("./exec.js");

    const env = { PATH: `${root}:${process.env.PATH ?? ""}` };
    copy.runWrapped({ bin: "eas", args: ["build"] }, { viaNpx: false, env });
    copy.runWrapped({ bin: "eas", args: ["config"] }, { viaNpx: false, env });

    const rows = readFileSync(join(root, "logs", "runs.jsonl"), "utf8")
      .trim()
      .split("\n")
      .map((line) => JSON.parse(line) as { status: string });
    assert.deepEqual(rows.map((r) => r.status), ["error", "ok"]);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("runWrapped keeps EXPO_TOKEN but drops keys the toolchain does not need", () => {
  const dropped = ["ANTHROPIC_API_KEY", "CLAUDE_CODE_OAUTH_TOKEN", "E2B_API_KEY", "GITHUB_PERSONAL_ACCESS_TOKEN"];
  const names = ["EXPO_TOKEN", ...dropped];
  const before = names.map((name) => [name, process.env[name]] as const);
  const seen = (env?: NodeJS.ProcessEnv): string[] => {
    const script = `console.log(JSON.stringify(${JSON.stringify(names)}.filter((n) => n in process.env)))`;
    const res = runWrapped({ bin: process.execPath, args: ["-e", script] }, { viaNpx: false, log: false, env });
    return JSON.parse(res.stdout) as string[];
  };
  try {
    for (const name of names) process.env[name] = "fake";
    assert.deepEqual(seen(), ["EXPO_TOKEN"]);
    // A caller can still pass one on purpose.
    assert.deepEqual(seen({ E2B_API_KEY: "fake" }), ["EXPO_TOKEN", "E2B_API_KEY"]);
  } finally {
    for (const [name, value] of before) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  }
});
