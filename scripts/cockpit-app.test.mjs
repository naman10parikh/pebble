// scripts/cockpit-app.test.mjs: the cockpit router paints each view once, and only the view on screen.
// Runs the real static/app.js against a tiny fake page: no browser, no server, no network.

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const SOURCE = readFileSync(new URL("../src/cockpit/static/app.js", import.meta.url), "utf8");

const REPLIES = {
  "/api/status": {},
  "/api/brain/list": { notes: [] },
  "/api/runs": { runs: [{ ts: "t1", cmd: "doctor", durationMs: 1, status: "ok" }], aggregate: [] },
  "/api/eval": { l1: null, l2: null, l2tasks: [], golden: [] },
};

class FakeElement {
  nodeType = 1;
  attrs = {};
  dataset = {};
  kids = [];
  listeners = {};
  classList = { add() {}, remove() {}, toggle() {} };
  append(...kids) {
    this.kids.push(...kids);
  }
  replaceChildren(...kids) {
    this.kids = kids;
  }
  get children() {
    return this.kids;
  }
  get firstChild() {
    return this.kids[0];
  }
  setAttribute(name, value) {
    this.attrs[name] = value;
  }
  addEventListener(type, fn) {
    (this.listeners[type] ??= []).push(fn);
  }
  querySelectorAll() {
    return this.kids;
  }
}

const tick = () => new Promise((resolve) => setImmediate(resolve));

/** Start app.js on a fake page. Replies wait until settle(), so a test controls what is still loading. */
async function openCockpit() {
  const byId = {};
  const pending = [];
  let onHash = () => {};
  let hash = "";
  const nav = new FakeElement();
  for (const view of ["brain", "runs", "evals", "ask"]) {
    const button = new FakeElement();
    button.dataset.view = view;
    nav.append(button);
  }
  byId["#nav-rail"] = nav;

  vm.runInNewContext(SOURCE, {
    document: {
      createElement: () => new FakeElement(),
      createTextNode: (text) => ({ nodeType: 3, text }),
      querySelector: (sel) => (byId[sel] ??= new FakeElement()),
      addEventListener() {},
    },
    window: {
      addEventListener(type, fn) {
        if (type === "hashchange") onHash = fn;
      },
    },
    location: {
      get hash() {
        return hash;
      },
      set hash(value) {
        const next = `#${String(value).replace(/^#/, "")}`;
        if (next === hash) return;
        hash = next;
        setImmediate(() => onHash()); // a browser fires hashchange later, not inside the assignment
      },
    },
    fetch: (path) =>
      new Promise((resolve) => {
        pending.push(() => resolve({ ok: true, status: 200, json: async () => REPLIES[path] }));
      }),
  });

  const settle = async () => {
    for (let i = 0; i < 5; i += 1) {
      await tick();
      await tick();
      for (const reply of pending.splice(0)) reply();
    }
    await tick();
  };
  const click = async (view) => {
    const button = nav.kids.find((b) => b.dataset.view === view);
    for (const fn of button.listeners.click) fn();
    await tick();
    await tick();
  };
  const count = (id, node = byId["#app-view"]) =>
    (node.attrs?.id === id ? 1 : 0) + (node.kids ?? []).reduce((sum, kid) => sum + count(id, kid), 0);

  await settle();
  return { click, settle, count };
}

test("one click on Run log paints one run table", async () => {
  const page = await openCockpit();
  await page.click("runs");
  await page.settle();
  assert.equal(page.count("runs-table"), 1);
});

test("evals that finish late do not land in the view the user moved to", async () => {
  const page = await openCockpit();
  await page.click("evals");
  await page.click("runs");
  await page.settle();
  assert.equal(page.count("golden-table"), 0);
  assert.equal(page.count("runs-table"), 1);
});
