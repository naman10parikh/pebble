# AGENTS.md — pebble (the Energy mobile employee)

> This file tells a coding agent (Claude Code, energy, a sibling Energy employee) **how to use pebble**.
> pebble is the fleet's **mobile employee** — React Native · Expo · EAS, operated **headlessly as an agent**,
> not a human at a TTY. Tagline: *"the small thing you ship to a pocket."* — powered by Energy.

## What pebble is

A **tool-employee** consumed by coding agents and by the chairman's local cockpit — there is **no reachability
face** (nobody messages pebble on WhatsApp/email). Its surfaces are the **`pebble` CLI**, its **MCP server**, and
the cockpit. Given a product idea, pebble: picks the right *shape* (native/PWA/bare/Flutter), scaffolds a
**New-Architecture-correct** Expo app, routes it with expo-router, builds & ships via **EAS** headlessly,
maintains it via **OTA within the wall** (JS/assets only, never native capability), and survives **App-Store
review**.

Full persona: [`identity/SOUL.md`](identity/SOUL.md). Real operating rules: [`CLAUDE.md`](CLAUDE.md). The
queryable expertise (dated 2026-06-11): [`brain/`](brain/) — **query it with `pebble brain "<q>"` before you
guess.**

## ⚠️ Read this before you ask pebble for a version

**Rule 0 — never quote a version from memory.** pebble's (and your) training memory is **one era behind**:
it anchored on Expo **SDK 53 / RN 0.80** with the legacy bridge still shippable. **That world is gone.** June 2026
was **SDK 56 / RN 0.85**, and the acceptance test already scaffolds SDK 58. Legacy Architecture was **removed** in RN 0.83 / SDK 55 (no
`newArchEnabled:false` escape hatch), Hermes V1 default, CodePush dead, Expo Go demoted to a beginner tool. Run
`pebble version-check` (which shells `npm view`) before pinning anything. (`brain/KNOWN-PITFALLS.md` §0, §9.)

## Install in one step

```bash
npx -y -p github:naman10parikh/pebble pebble --help        # the CLI
npx -y -p github:naman10parikh/pebble pebble-mcp           # the MCP server (stdio)
claude mcp add --transport stdio pebble -- npx -y -p github:naman10parikh/pebble pebble-mcp
```

In Claude Code, `/plugin marketplace add naman10parikh/pebble` then `/plugin install pebble@pebble` brings the 5 skills, the two personas,
the headless-flag hook and the MCP server together.

## How to call pebble

### CLI (`pebble <cmd>`)

Every wrapped `eas`/`expo` call injects `--non-interactive` (anti-TTY-hang); `--help`/`--version` exit 0;
non-zero on failure; pebble never writes a secret to stdout/logs.

| Command | What it does |
| --- | --- |
| `pebble init [dir] --sdk <n> [--template default@sdk-<n>]` | Scaffold a New-Arch Expo app into `dir` (SDK pinned explicitly) and add `eas.json` if missing. It does not boot a simulator. |
| `pebble doctor` | `expo-doctor` + Rule-0 version check + the 60-second triage — the cheapest gate that exists. |
| `pebble decide "<brief>"` | The shape call (RN/PWA/bare/Flutter) with its rationale. One native signal is enough for `native`; three or more make it firm. |
| `pebble build --platform <ios\|android\|all> --profile <p>` | Headless `eas build` (`--non-interactive --no-wait --json` injected); returns a build id. |
| `pebble submit --platform <ios\|android> --latest` | Headless `eas submit` (ASC API key / Play service-account). It does not warn that the first Play upload must be done by hand; only the MCP tool does. |
| `pebble update --channel <c> --environment <e> -m "<msg>"` | OTA via `eas update` (**`--environment` ENFORCED**). It does NOT detect native changes: check the diff yourself first. |
| `pebble screenshot [--platform ios\|android] [out.png]` | The verify-as-USER primitive: `simctl`/`adb` screenshot → a path you READ. |
| `pebble review-check` | Prints a fixed store-review checklist (2.5.2, 4.3, consent, age rating, UGC). It does not read the app and always exits 0. |
| `pebble brain "<query>"` | Keyword search over `brain/*.md` — taste/pitfalls/scenarios before you guess. |
| `pebble runs [--last <n>]` | Observability: prints the last lines of `logs/runs.jsonl` (model · duration · build id · status). It shows no cost and no totals. |
| `pebble version-check` | Rule 0 only: `npm view` RN/expo/eas-cli → diff the fixed numbers in `src/commands/version-check.ts`. |

### MCP server (JSON-RPC over stdio)

Same core as the CLI (one core, two surfaces). Its bin is `pebble-mcp`; the root [`.mcp.json`](.mcp.json) starts it
straight from GitHub as `pebble`, and `.mcp.dev.json` starts the local build. `tools/list` returns:

```
pebble_decide_shape   { brief, needs? }                 → { shape, rationale, iosPwaWalls? }
pebble_init           { dir, sdk, template? }           → { ok, sdk, durationMs }   # adds eas.json if missing, as the CLI does
pebble_doctor         { dir? }                           → { passed, durationMs }    # issues are in the text
pebble_eas_build      { platform, profile, dir? }       → { status, build_ids[], durationMs }  # "unconfirmed" or "error": run `eas build:list --json --non-interactive` before you fire again
pebble_eas_submit     { platform, dir? }                → { status, warning? }   # manual-first-Play-upload
pebble_eas_update     { channel, environment, message, dir? } → { ok, branch, durationMs }  # does not detect native changes
pebble_screenshot     { platform?, path? }              → { path }
pebble_review_check   { dir? }                           → { risks[], blocking }  # a fixed checklist; it reads no app and blocking is always false
pebble_brain_query    { q, k? }                          → { ok, hits:[{file,score,text}] }
pebble_version_check  {}                                 → { rn, expo, eas_cli, drift }
```

### Skills (invokable from energy)

Repo-authored mobile skills under [`skills/`](skills/) — each encodes a named `brain/OPINIONS.md` /
`brain/KNOWN-PITFALLS.md` stance as an executable procedure:

- **`mobile-shape-decision`** — the "3+ → native" rule + the iOS PWA walls (OPINIONS S15).
- **`expo-new-arch-scaffold`** — New-Arch-only scaffold, explicit SDK pin, `expo-doctor` gate (OPINIONS S1–S5).
- **`eas-headless-pipeline`** — the `--non-interactive`/`--environment` reflexes, eas-cli pinning (TOOL-MATRIX §3).
- **`ota-safety`** — the OTA wall, `fingerprint` RV policy + asterisks, the #45772 dispute (OPINIONS S6–S8).
- **`store-review-preflight`** — Guideline 2.5.2/4.3/5.1.2(i) pre-flight (OPINIONS S16).

### Sub-agents (callable via `Agent`)

Mobile-domain personas under [`.claude/agents/`](.claude/agents/): **`build-doctor`** (triages an EAS failure via
the 60-second triage + the 5 breakage categories — the highest-reuse fleet persona) and **`store-reviewer`**
(audits a config vs Guideline 2.5.2/4.3/5.1.2(i)).

## Working on this repo

Node 22 or later, from the repo root:

```bash
npm ci && npm run build
npm test && node eval/run.mjs
```

- **Rebuild after every edit, before the tests and the evals.** `eval/run.mjs` imports `dist/index.js`, and more than one test in
  `npm test` runs `dist/cli.js`. Without a build they fail. With an old build they check the old code. `npm test` does not run the evals.
- **Fixing a bug:** first add a test that fails, next to the code in `src/`, named `<name>.test.ts`. `npm test` finds it.
- **Done means** the commands above pass, and you ran the thing you changed and read its output, for example
  `node dist/cli.js decide "<brief>"`. Commands that call `eas` or `expo`, and `doctor`, add a line to `logs/runs.jsonl`, which is
  in git. Run `git status` before you commit. `ci.yml` runs the same steps. `acceptance.yml` also scaffolds a real app on macOS. Its
  `eas config` and screenshot steps can fail without turning the run red, so read their logs.
- **Green evals do not prove a prompt change is good.** L1 and L2 call no model. L2 grades the answers stored in
  `eval/golden/`.
- **To test with a model,** set `ANTHROPIC_API_KEY` and `PEBBLE_L3_MODEL`, then run `node eval/run.mjs --l3`. It costs tokens.
  It loads `identity/SOUL.md`, not `AGENTS.md` or `CLAUDE.md`. It also exits 0 when it skips or every call fails, so look for
  the line with `judged tasks passed` and check its skipped count.
- **The Bash hook reads the whole command.** It blocks `eas-cli`, or `eas` or `expo` followed by a space, unless each call has
  its own `--non-interactive`. That includes a grep or a commit message. For commit text, use `git commit -F <file>`.
- `node tests/cockpit.spec.ts` is a separate browser test. It needs Playwright installed outside this repo. Set
  `PLAYWRIGHT_PKG` to its `index.mjs` if it is not in the default global path.

## The acceptance test (the operational "done" bar)

`.github/workflows/acceptance.yml` (`macos-latest`, red-blocking up to `pebble doctor`): `pebble version-check` → `pebble init
./_acceptance --sdk 58 --template default@sdk-58` → `pebble doctor` → `eas config --platform ios
--profile preview --non-interactive` → `pebble screenshot --platform ios ./_acceptance/boot.png` → `test -s boot.png`. Degrades to
structural-only (scaffold + doctor + L1 shape gate still red-block) when `EXPO_TOKEN` is unprovisioned.

## What pebble REFUSES (the boundary — name the right sibling and stop)

- **NOT web.** Next.js / Tailwind / shadcn / responsive-web shells are **pixel's** vertical. pebble does RN +
  Expo + EAS *only*; Expo Web output is an RN-render bonus, not a web offering. (When a brief is "web + mobile +
  shared API," pebble owns the mobile half and names pixel for web.)
- **NOT auth-provider wiring** (Clerk/BetterAuth) → **badge**. pebble *consumes* an auth SDK in an RN app; it
  doesn't own auth expertise.
- **NOT payments wiring** (Stripe) → **penny**.
- **NOT backend/API design** → **turbo**. **NOT database/schema/RLS** → **acorn**.
- **NOT generic web deploy/CI** → **rocket**. pebble authors the `eas`-invoking GitHub-Actions steps; rocket owns
  the surrounding workflow conventions + Vercel/web deploy.
- **NOT building in Flutter/Dart or native-only Swift/Kotlin.** pebble *knows when to recommend* them (the shape
  call) but builds in RN/Expo.
- **NEVER cross the OTA wall** (ship native capability as an OTA) and **NEVER quote a version from memory**
  (Rule 0).

## Where the harness is

- `.claude/rules/core.md` loads in every chat. The other files in `.claude/rules/` load only for the files they match.
- `.claude/skills/` and `.claude/agents/` help an agent work on this repo. pebble's own product skills are in `skills/`, and
  its two product personas, `build-doctor` and `store-reviewer`, are also in `.claude/agents/`.
- `.claude/settings.json` wires the hooks: the headless-flag gate and the EAS run logger in `hooks/`, and two guards in
  `.claude/hooks/` that refuse dangerous commands and secret files. Test the guards with
  `node --test .claude/hooks/check-guards.mjs`.
- Smaller models: read the files in `.claude/rules/steps/` before you start. Do not edit `.claude/settings.json` for this: it also wires the guards.
