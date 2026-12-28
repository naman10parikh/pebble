// wrappers/simctl.ts — the verify-as-USER QA primitive (OPINIONS S17: "it builds" means nothing).
// Boots a sim, installs the dev build, screenshots it. macOS-only (Xcode); see brain Risk 1.
// Source: brain/TOOL-MATRIX.md §2 (agent QA / device primitives), OPINIONS S17.

import { spawnSync } from "node:child_process";
import { readFileSync, renameSync, rmSync } from "node:fs";
import { logRun } from "../lib/logger.js";

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

/** True when the file at `path` starts as every PNG does. */
function isPng(path: string): boolean {
  try {
    return readFileSync(path).subarray(0, PNG_SIGNATURE.length).equals(PNG_SIGNATURE);
  } catch {
    return false; // Intentionally silent: a file we cannot read is not a captured picture.
  }
}

export interface ScreenshotResult {
  readonly ok: boolean;
  readonly path: string;
  readonly message: string;
  readonly durationMs: number;
}

interface SimDevice {
  readonly udid: string;
  readonly name: string;
  readonly state: string;
}

/**
 * Boot the first available iPhone and wait for it, unless a sim is already booted.
 * Any failure here is left to the screenshot call, which reports it.
 */
function bootSimIfNone(): void {
  const list = spawnSync("xcrun", ["simctl", "list", "devices", "available", "--json"], { encoding: "utf8" });
  if (list.status !== 0) return;
  let devices: SimDevice[];
  try {
    devices = Object.values((JSON.parse(list.stdout) as { devices: Record<string, SimDevice[]> }).devices).flat();
  } catch {
    return; // Intentionally silent: with no readable list there is nothing to boot.
  }
  if (devices.some((d) => d.state === "Booted")) return;
  const phone = devices.find((d) => d.name.startsWith("iPhone"));
  // `bootstatus -b` boots the device and returns once it is up; the timeout keeps the no-hang promise.
  if (phone) spawnSync("xcrun", ["simctl", "bootstatus", phone.udid, "-b"], { encoding: "utf8", timeout: 180_000 });
}

/**
 * `xcrun simctl io booted screenshot <out>` — the verify-as-user primitive.
 * Boots the default sim if none is booted, then captures. On a non-macOS box (no `xcrun`)
 * this returns ok:false with an honest message rather than hanging — the macOS-runner split
 * is by design (Risk 1); the acceptance test runs this step on macos-latest only.
 */
export function simctlScreenshot(platform: "ios" | "android", outPath: string): ScreenshotResult {
  const start = Date.now();
  // The CLI and the MCP tool pass raw text here. Any other value would capture the iOS simulator under the wrong name.
  if (platform !== "ios" && platform !== "android") {
    return {
      ok: false,
      path: outPath,
      message: `platform must be ios or android (got "${String(platform)}")`,
      durationMs: 0,
    };
  }
  if (platform === "android") {
    // `adb exec-out screencap -p > out.png` — Android path (TOOL-MATRIX §2).
    // The path goes in as an argument ($1), never as shell text, so the shell cannot expand or run it.
    // The shell empties the file after `>` before adb runs, so capture beside the target and move it only when it is a picture.
    const part = `${outPath}.part`;
    const res = spawnSync("sh", ["-c", 'adb exec-out screencap -p > "$1"', "sh", part], {
      encoding: "utf8",
    });
    const durationMs = Date.now() - start;
    // `adb exec-out` exits 0 even when screencap fails, and its error text lands in the file. Check the file.
    const ok = res.status === 0 && isPng(part);
    if (ok) renameSync(part, outPath);
    else rmSync(part, { force: true });
    logRun({ cmd: `screenshot --platform android`, durationMs, status: ok ? "ok" : "error" });
    return {
      ok,
      path: outPath,
      message: ok ? "captured" : `adb screencap failed: ${res.stderr || res.error?.message || (res.status === 0 ? "the output is not a PNG" : "no device")}`,
      durationMs,
    };
  }

  // iOS: make sure a sim is up, then screenshot.
  bootSimIfNone();
  const res = spawnSync("xcrun", ["simctl", "io", "booted", "screenshot", outPath], {
    encoding: "utf8",
  });
  const durationMs = Date.now() - start;
  const ok = res.status === 0;
  logRun({ cmd: `screenshot --platform ios`, durationMs, status: ok ? "ok" : "error" });
  return {
    ok,
    path: outPath,
    message: ok
      ? "captured"
      : `simctl screenshot failed (Xcode/simulator required — macOS only): ${
          res.stderr || res.error?.message || "no booted simulator"
        }`,
    durationMs,
  };
}
