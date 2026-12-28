// generated-inputs.test.ts: rules that must hold for any input, each tried on 1,500 seeded inputs.
// The code runs from a copy in a temp dir with only a stand-in npx on PATH, so no real build, submit or update can
// start, and the real run log stays clean.
import { after, test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { inspect } from "node:util";

const N = 1500;
const root = mkdtempSync(join(tmpdir(), "pebble-generated-"));
const PATH = join(root, "bin");
const started = join(root, "started.txt");
cpSync(fileURLToPath(new URL(".", import.meta.url)), join(root, "dist"), { recursive: true });
symlinkSync(fileURLToPath(new URL("../node_modules", import.meta.url)), join(root, "node_modules"));
writeFileSync(join(root, "package.json"), '{"type":"module"}');
mkdirSync(PATH);
writeFileSync(join(PATH, "npx"), `#!/bin/sh\necho "$*" >> "${started}"\n`, { mode: 0o755 });
process.chdir(root);
process.env.PATH = PATH;
after(() => rmSync(root, { recursive: true, force: true }));
const copyOf = (file: string): Promise<unknown> => import(pathToFileURL(join(root, "dist", file)).href);
const show = (value: unknown): string => inspect(value, { breakLength: Infinity, maxStringLength: 300 });

let seed = 20261228;
/** A number from 0 up to 1, the same series on every run (mulberry32). */
function random(): number {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
}
const pick = <T>(from: readonly T[]): T => from[Math.floor(random() * from.length)]!;
const some = <T>(least: number, most: number, make: () => T): T[] =>
  Array.from({ length: least + Math.floor(random() * (most - least + 1)) }, make);
const ODD = ["", " ", "app", "naïve", "日本語", "שלום", "👩‍👩‍👧", "👧".slice(0, 1), '"', "\\", "\0", "\r", "\n", "\u{2028}", "\u{2029}", "-1", "NaN", "x".repeat(9000)];
const text = (): string => some(0, 4, () => pick(ODD)).join("");

test("a request gets one answer under its own id, a notification none, any other line -32600 or -32700", () => {
  const rpc = (rest: object): string => JSON.stringify({ jsonrpc: "2.0", ...rest });
  const call = (params?: unknown) => ({ method: "tools/call", params });
  const paid = call({ name: "pebble_eas_build", arguments: { platform: "ios", profile: "production" } });
  const makeLine = (i: number): { line: string; wants: string } => {
    const id = pick<unknown>([i, -i, i + 0.5, 1e21, String(i), text()]);
    const gap = pick([",", " , ", ",\r", ",\t"]);
    const request = (rest: object, code: number | "result") => ({ line: rpc({ id, ...rest }).replace(",", gap), wants: `${JSON.stringify(id)} ${code}` });
    const noRequest = [{}, { id }, { id, method: 12 }, { method: null }, { id: {}, ...paid }, { id: true, ...paid }].map((m) => rpc(m));
    return pick([
      () => ({ line: pick(["null", "12", "-0.5", "true", '"text"', "[]", "{}", `[${rpc({ id, ...paid })}]`, ...noRequest]), wants: "null -32600" }),
      () => ({ line: pick(["{oops", "NaN", "undefined", "'text'", rpc({ id, method: text() }).slice(0, -1)]), wants: "null -32700" }),
      () => ({ line: pick(["", "  ", "\t", "\r"]), wants: "" }),
      () => ({ line: rpc(pick([paid, { method: "notifications/cancelled", params: { requestId: id } }, { method: text() }])), wants: "" }),
      () => request({ method: pick(["toString", "constructor", "__proto__", "notifications/cancelled", text()]) }, -32601),
      () => request(call(pick<unknown>([undefined, null, 5, "text", [], {}, { name: 5 }])), -32602),
      () => request(call({ name: pick(["toString", "constructor", "__proto__", text()]), arguments: {} }), -32602),
      () => request(call({ name: "pebble_decide_shape", arguments: { brief: text() } }), "result"),
      () => request({ method: pick(["tools/list", "initialize"]) }, "result"),
    ])();
  };
  const cases = Array.from({ length: N }, (_, i) => makeLine(i));
  // A marker request after each line shows which answers belong to it. The last request is long and has no newline.
  const input = cases.map(({ line }, i) => `${line}\n${rpc({ id: `after ${i}`, method: "initialize" })}\n`).join("");
  const last = rpc({ id: "last", method: "x".repeat(200_000) });
  const options = { input: input + last, encoding: "utf8", env: { PATH }, maxBuffer: 2 ** 28 } as const;
  const answers: string[][] = [[]];
  for (const line of spawnSync(process.execPath, [join(root, "dist", "mcp-server.js")], options).stdout.split("\n")) {
    if (line === "") continue;
    const { id, error } = JSON.parse(line) as { id?: unknown; error?: { code: number } };
    if (String(id).startsWith("after ")) answers.push([]);
    else answers.at(-1)!.push(`${JSON.stringify(id)} ${error?.code ?? "result"}`);
  }
  cases.forEach(({ line, wants }, i) => assert.equal(answers[i]?.join(" and "), wants, `answers to ${show(line)}`));
  assert.deepEqual(answers[N], ['"last" -32601']);
  assert.ok(!existsSync(started), "a call without an id started a build");
});

test("a tool call that does not fit the tool's own schema is refused, and nothing starts", async () => {
  const { TOOLS, callTool } = (await copyOf("mcp-server.js")) as typeof import("./mcp-server.js");
  const right = { string: () => `a${text()}`, integer: () => 1 + Math.floor(random() * 99), array: () => some(0, 3, text) };
  const wrong = {
    string: [0, -1, 1.5, true, [], ["/my/app"], {}, { path: "/my/app" }],
    integer: ["58", "", 0, -1, 1.5, NaN, Infinity, true, [58], {}],
    array: ["push", "", 5, {}, [5], ["push", null], [["push"]]],
  };
  const tools = TOOLS.filter((t) => Object.keys(t.inputSchema.properties).length > 0);
  for (let i = 0; i < N; i++) {
    const { name, inputSchema } = pick(tools);
    const fields = Object.entries(inputSchema.properties as Record<string, { type: keyof typeof wrong; enum?: readonly string[] }>);
    const args: Record<string, unknown> = Object.fromEntries(fields.map(([key, f]) => [key, f.enum ? pick(f.enum) : right[f.type]()]));
    if (/decide|review/.test(name)) assert.doesNotThrow(() => callTool(name, args), `${name} ${show(args)}`);
    const [key, field] = pick(fields);
    args[key] = pick<unknown>([...wrong[field.type], ...(field.enum ? ["", "IOS", "web", "ios,android"] : [])]);
    assert.throws(() => callTool(name, args), new RegExp(`'${key}' must be`), `${name} ${show(args)}`);
    assert.ok(!existsSync(started), `started by ${name} ${show(args)}`);
  }
});

test("the run log keeps each command as it was given, except that a key in it is gone", async () => {
  const { logRun, RUNS_LOG_PATH } = (await copyOf("lib/logger.js")) as typeof import("./lib/logger.js");
  const names = ["EXPO_TOKEN", "ANTHROPIC_API_KEY", "CLAUDE_CODE_OAUTH_TOKEN", "E2B_API_KEY", "GITHUB_PERSONAL_ACCESS_TOKEN"];
  const plain = ["init", "./task-list", "desk-42", "kiosk-mode", "webb_app", "--sdk", "58", "a=b", "100%", ...ODD];
  const makeWord = (): readonly [given: string, wants: string] => {
    const key = some(20, 90, () => pick([..."abcXYZ0189_-"])).join("");
    const [word, name, quote, glue] = [pick(plain), pick(names), pick(["", "'", '"']), pick(["", "=", "/", '"', "(", "_", "%3D", "密钥"])];
    return pick([
      [word, word],
      [`${name}=${quote}${key}${quote}`, `${name}=[redacted]`],
      [`${glue}${pick(["sk-ant-api03-", "sk-proj-", "bb_live_"])}${key}`, `${glue}[redacted]`],
    ] as const);
  };
  const cases = Array.from({ length: N }, () => some(0, 6, makeWord));
  for (const words of cases) logRun({ cmd: words.map(([given]) => given).join(" "), durationMs: 1, status: "ok" });
  const logged = readFileSync(RUNS_LOG_PATH, "utf8").trimEnd().split("\n").slice(-N).map((line) => (JSON.parse(line) as { cmd: string }).cmd);
  cases.forEach((words, i) => assert.equal(logged[i], words.map(([, wants]) => wants).join(" "), `given ${show(words)}`));
});

test("a command runs in the folder it was given, or not at all", async () => {
  // Every case once, not seeded: each one starts a process.
  const { runWrapped } = (await copyOf("lib/exec.js")) as typeof import("./lib/exec.js");
  const runIn = (cwd: string) => runWrapped({ bin: "/bin/pwd", args: ["-P"] }, { cwd, viaNpx: false, log: false });
  for (const name of ["my app", "naïve 日本語", "-n", "👧", "a'b\"c", "~"]) {
    const app = join(realpathSync(root), "apps", name);
    mkdirSync(app, { recursive: true });
    assert.equal(runIn(app).stdout, `${app}\n`);
  }
  for (const cwd of ["", " ", "\n", "missing", "~/app", "$HOME", join(root, "package.json"), join(root, "apps", "gone")]) {
    const { code, stdout } = runIn(cwd);
    assert.deepEqual([stdout, code === 0], ["", false], show(cwd));
  }
});

test("a build answer says fired only with exit 0 and an id, names every id, and else says to check before firing again", async () => {
  const { easBuildResult } = (await copyOf("mcp-server.js")) as typeof import("./mcp-server.js");
  for (let i = 0; i < N; i++) {
    const ids = some(0, 3, () => `id-${Math.floor(random() * 1e9)}`);
    const code = pick([0, 0, 1, 2, 127]);
    const other = pick<unknown>([[], {}, null, 5, { id: "" }, { id: 7 }, [null]]);
    const stdout = ids.length > 0 ? JSON.stringify(ids.length === 1 && random() < 0.5 ? { id: ids[0] } : ids.map((id) => ({ id, status: text() }))) : pick(["", text(), JSON.stringify(other)]);
    const res = { code, stdout, stderr: text(), durationMs: 1 };
    const { content, structuredContent: made } = easBuildResult(res, "all/production") as { content: [{ text: string }]; structuredContent: { status: string; build_ids: string[] } };
    const said = content[0].text;
    assert.deepEqual(made.build_ids, ids, show(res));
    assert.equal(made.status === "ok", code === 0 && ids.length > 0, show(res));
    assert.equal(/build:list/.test(said), made.status !== "ok", `${said} for ${show(res)}`);
    for (const id of ids) assert.ok(said.includes(id), `${id} is not in: ${said}`);
  }
});

test("version-check says no drift only when npm still has the versions the brain was written for", async () => {
  const { diffBaseline } = (await copyOf("commands/version-check.js")) as typeof import("./commands/version-check.js");
  const n = (most: number) => Math.floor(random() * (most + 1));
  for (let i = 0; i < N; i++) {
    const [major, minor] = [pick([0, 0, 0, 1, 2]), 80 + n(10)];
    const [sdk, eas] = [pick([56, 56, 55, 57, 100]), pick(["20.1.0", "20.1.0", "20.1.1", "21.0.0", "120.1.0"])];
    const [rn, expo] = [`${major}.${minor}.${n(9)}${pick(["", "-rc.1"])}`, `${sdk}.${n(3)}.${n(20)}`];
    const same = major === 0 && minor <= 85 && sdk === 56 && eas === "20.1.0";
    assert.equal(diffBaseline(rn, expo, eas).drift, !same, `${rn} ${expo} ${eas}`);
    assert.equal(diffBaseline(pick(["", "latest", "npm warn", "v0.85.1", text()]), "56.0.1", "20.1.0").drift, true, "a version nobody can read");
  }
});
