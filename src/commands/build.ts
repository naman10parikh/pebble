// commands/build.ts — `pebble build` / `pebble submit` / `pebble update`: the EAS hands.
// Thin command bodies over the headless wrappers (eas.ts). Every call is --non-interactive;
// build fires + polls (--no-wait --json); update ENFORCES --environment (the gate throws on omission).
// Source: PLAN §4 command tree, brain/TOOL-MATRIX.md §3, brain/KNOWN-PITFALLS.md §9 (SCENARIO 5).

import { parseBuildIds } from "../lib/exec.js";
import { easBuild, easSubmit, easUpdate, type Platform } from "../wrappers/eas.js";

const BUILD_STATUS_CMD = "npx eas-cli build:list --limit 5 --json --non-interactive";

function emit(res: { code: number; stdout: string; stderr: string; durationMs: number }, ok: string): number {
  if (res.stdout) process.stdout.write(res.stdout);
  if (res.code !== 0 && res.stderr) process.stderr.write(res.stderr);
  console.log(res.code === 0 ? ok : `pebble: EAS call failed (rc ${res.code}). Needs EXPO_TOKEN + network.`);
  return res.code;
}

/** `pebble build --platform <ios|android|all> --profile <p>` — fires the cloud build, returns the id (via --json). */
export function runBuild(platform: Platform, profile: string, cwd?: string): number {
  console.log(`pebble build: firing eas build --platform ${platform} --profile ${profile} (headless, --no-wait)…`);
  const res = easBuild(platform, profile, cwd);
  const ids = parseBuildIds(res.stdout);
  if (res.code === 0 && ids.length === 0) {
    if (res.stdout) process.stdout.write(res.stdout);
    console.error(
      `pebble build: EAS returned no build id, so this build is unconfirmed. Check \`${BUILD_STATUS_CMD}\` before you fire it again.`,
    );
    return 1;
  }
  // With --platform all, one build may have started before the other one failed.
  if (res.code !== 0) console.error(`pebble build: a build may have started all the same. Check \`${BUILD_STATUS_CMD}\` before you fire it again.`);
  return emit(res, `pebble build: fired ${ids.join(", ")}, not finished yet. Poll status with \`${BUILD_STATUS_CMD}\`.`);
}

/** `pebble submit --platform <ios|android> --latest` — store submit (paid creds; warns on 1st Play upload). */
export function runSubmit(platform: "ios" | "android", cwd?: string): number {
  console.log(`pebble submit: eas submit --platform ${platform} --latest (needs ASC API key / Play service-account)…`);
  return emit(easSubmit(platform, cwd), "pebble submit: submitted the latest build.");
}

/**
 * `pebble update --channel <c> --environment <e> -m "<msg>"` — OTA.
 * `--environment` is MANDATORY (SDK 55+): the wrapper THROWS before spawn if it's missing
 * (the #1 CI break — SCENARIO 5). We surface that as a clean rc 1 + message, never a stack trace.
 */
export function runUpdate(channel: string, environment: string, message: string, cwd?: string): number {
  if (!environment || environment.trim() === "") {
    console.error(
      "pebble update: --environment is REQUIRED (mandatory on SDK 55+). Omitting it is the #1 CI break " +
        "(SCENARIO 5). Pass --environment <production|preview|development>.",
    );
    return 1;
  }
  console.log(`pebble update: eas update --channel ${channel} --environment ${environment} (headless)…`);
  return emit(easUpdate(channel, environment, message, cwd), "pebble update: OTA published.");
}
