// exec.ts — spawn a wrapped toolchain command, time it, log it. The CLI's hands.
// Uses flags.ts to guarantee --non-interactive (anti-TTY-hang) and logger.ts for Observability.

import { spawnSync } from "node:child_process";
import { logRun, type RunStatus } from "./logger.js";
import { type WrappedCommand } from "./flags.js";

export interface RunResult {
  readonly code: number;
  readonly stdout: string;
  readonly stderr: string;
  readonly durationMs: number;
}

export interface RunOptions {
  /** Working directory for the child process. */
  readonly cwd?: string;
  /** Label written to logs/runs.jsonl (defaults to "<bin> <args[0]>"). */
  readonly logCmd?: string;
  /** When false, skip the runs.jsonl append (e.g. dry/help paths). Default true. */
  readonly log?: boolean;
  /** Run via `npx <bin>` instead of a bare `<bin>` (eas/expo ship through npx). Default true. */
  readonly viaNpx?: boolean;
  /** Extra env (merged over process.env). Secrets are passed to the child but never logged. */
  readonly env?: NodeJS.ProcessEnv;
}

/**
 * Execute a WrappedCommand synchronously. Times the call, appends a runs.jsonl line,
 * and returns the result. Never throws on a non-zero exit — returns the code so the
 * caller decides. The TTY-hang foot-gun cannot reappear: flags.ts already injected
 * --non-interactive before this runs, and spawnSync never opens an interactive TTY.
 */
export function runWrapped(cmd: WrappedCommand, opts: RunOptions = {}): RunResult {
  const viaNpx = opts.viaNpx ?? true;
  const bin = viaNpx ? "npx" : cmd.bin;
  // The npm package named `eas` is an unrelated library; the EAS tool ships as `eas-cli`, pinned here.
  const npxPackage = cmd.bin === "eas" ? "eas-cli@20.1.0" : cmd.bin;
  const args = viaNpx ? [npxPackage, ...cmd.args] : [...cmd.args];
  const logCmd = opts.logCmd ?? `${cmd.bin} ${cmd.args[0] ?? ""}`.trim();

  const start = Date.now();
  const res = spawnSync(bin, args, {
    cwd: opts.cwd,
    // EXPO_NO_DOTENV=1 stops Expo CLI's built-in @expo/env loader from auto-reading the cwd's
    // `.env` and announcing the exported var NAMES straight to /dev/tty (it bypasses our pipes,
    // so we can't filter it). pebble manages toolchain env explicitly via opts.env — it never
    // wants a spawned eas/expo to silently inherit a repo `.env`. Defense-in-depth + clean
    // stdout contract for agents that scrape `pebble doctor`. Caller's opts.env still wins.
    // The undefined keys are ones eas and expo never need: Node drops them, so the child never sees them.
    env: {
      EXPO_NO_DOTENV: "1",
      ...process.env,
      ANTHROPIC_API_KEY: undefined,
      CLAUDE_CODE_OAUTH_TOKEN: undefined,
      E2B_API_KEY: undefined,
      GITHUB_PERSONAL_ACCESS_TOKEN: undefined,
      ...opts.env,
    },
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  });
  const durationMs = Date.now() - start;

  // No status and no error means a signal killed the child: it did not finish, so it is a failure.
  const code = res.status ?? (res.error ? 127 : 1);
  const status: RunStatus = code === 0 ? "ok" : "error";

  if (opts.log !== false) {
    const isBuild = cmd.bin === "eas" && cmd.args[0] === "build";
    const buildIds = isBuild ? parseBuildIds(res.stdout ?? "") : [];
    // An empty string is left out of the log line by logRun. `--platform all` yields two ids.
    // A build with no id is unconfirmed and `pebble build` fails it, so the log must not call it ok.
    const logged: RunStatus = isBuild && buildIds.length === 0 ? "error" : status;
    logRun({ cmd: logCmd, durationMs, status: logged, eas_build_id: buildIds.join(",") });
  }

  return {
    code,
    stdout: res.stdout ?? "",
    stderr: res.stderr ?? (res.error ? res.error.message : ""),
    durationMs,
  };
}

/** Read the build ids out of `eas build --json` output (one object or an array). [] when there are none. */
export function parseBuildIds(stdout: string): string[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(stdout);
  } catch {
    return []; // Intentionally silent: no JSON means no confirmed id.
  }
  const items: unknown[] = Array.isArray(parsed) ? parsed : [parsed];
  return items
    .map((item) => (item as { id?: unknown } | null)?.id)
    .filter((id): id is string => typeof id === "string" && id !== "");
}
