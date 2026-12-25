// scaffold-pin.test.ts: --sdk also pins Expo's own templates when they are given by bare name.
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildScaffoldArgs } from "./scaffold.js";

function templateOf(template?: string): string | undefined {
  const args = buildScaffoldArgs("./app", 55, template);
  return args[args.indexOf("--template") + 1];
}

test("a bare Expo template name is pinned to the SDK that was asked for", () => {
  assert.equal(templateOf("blank-typescript"), "blank-typescript@sdk-55");
  assert.equal(templateOf("default"), "default@sdk-55");
});

test("a versioned or third-party template is passed as given", () => {
  assert.equal(templateOf("default@sdk-56"), "default@sdk-56");
  assert.equal(templateOf("obytes"), "obytes");
  assert.equal(templateOf(), "default@sdk-55");
});
