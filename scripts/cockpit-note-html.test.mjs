// scripts/cockpit-note-html.test.mjs: a brain note is shown as text. It can add no tag and no script link to the page.
// Runs the real static/app.js. The page loads marked from the web, so a stand-in here follows marked 13's rules: it
// passes HTML through and links to any address, unless the options it is given say otherwise.

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const escape = (s) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const unescape = (s) => s.replace(/&#(\d+);/g, (_, code) => String.fromCharCode(code));

class Marked {
  constructor({ tokenizer = {}, renderer = {}, useNewRenderer = false } = {}) {
    Object.assign(this, { tokenizer, renderer, useNewRenderer });
  }
  parse(md) {
    let out = "";
    for (let rest = md; rest !== ""; ) {
      const [raw, label, href] = /^\[([^\]]*)\]\(([^)]*)\)|^<[^>]*>/.exec(rest) ?? [rest[0]];
      if (href !== undefined) out += this.link({ href, tokens: [{ text: label }] });
      else out += raw.length > 1 && this.passesHtml(rest) ? raw : escape(raw);
      rest = rest.slice(raw.length);
    }
    return out;
  }
  // A replaced html() or tag() answers false for "use your own way", undefined for "no tag here".
  passesHtml(rest) {
    const { html = () => false, tag = () => false } = this.tokenizer;
    return html(rest) === false || tag(rest) === false;
  }
  link(token) {
    assert.ok(this.useNewRenderer || !this.renderer.link, "marked 13 would call link(href, title, text)");
    const parser = { parseInline: (tokens) => tokens.map((t) => escape(t.text)).join("") };
    const replaced = this.renderer.link?.call({ parser }, token) ?? false;
    return replaced === false ? `<a href="${escape(token.href)}">${parser.parseInline(token.tokens)}</a>` : replaced;
  }
}

/** The page's own renderMarkdown, with marked or, as when the web is away, without it. */
function renderer(marked) {
  const page = vm.createContext({
    document: {
      createElement: () => ({ nodeType: 1, setAttribute() {}, append(node) { this.text = node.text; } }),
      createTextNode: (text) => ({ nodeType: 3, text }),
    },
    window: { marked },
    fetch: () => new Promise(() => {}), // the page waits for its first answer and paints nothing
  });
  vm.runInContext(readFileSync(new URL("../src/cockpit/static/app.js", import.meta.url), "utf8"), page);
  return page.renderMarkdown;
}

let seed = 20261228;
const rnd = (n) => (seed = (seed * 48271) % 2147483647) % n; // seeded, so a failure repeats
const PIECES = [
  "<img src=x onerror=alert(1)>", "<script>", "</script>", "<svg onload=alert(1)>", "<!-- x -->", '" onclick="alert(1)',
  "[a](javascript:alert)", "[a](JavaScript:alert)", "[a]( javascript:alert)", "[a](data:text/html,x)", "[a](vbscript:x)",
  "[a](https://a.example/'\"<b>)", "[a](#top)", "&lt;b&gt;", "&#39;", "[", "](", ")", "<", ">", "`", "```", "*", "- ", "# ",
  "\n", "\n\n", " ", "a", "é", "👧", "\0", "\\",
];
const NOTES = Array.from({ length: 1500 }, () =>
  Array.from({ length: 1 + rnd(12) }, () => PIECES[rnd(PIECES.length)]).join(""),
);

test("1,500 generated notes add only links to the web, mail or this app", () => {
  const renderMarkdown = renderer({ Marked, parse: (md) => new Marked().parse(md) });
  const OWN = /<a href="(?:https?:\/\/|mailto:|[/#])[^"]*">|<\/a>/gi;
  for (const note of NOTES) {
    assert.doesNotMatch(renderMarkdown(note).innerHTML.replace(OWN, ""), /[<>"']/, JSON.stringify(note));
  }
  const safe = renderMarkdown("<b>x</b> [a](https://a.example) [b](javascript:x)").innerHTML;
  assert.equal(unescape(safe), '<b>x</b> <a href="https://a.example">a</a> b');
});

test("without marked, a note is the text of one element", () => {
  const renderMarkdown = renderer(undefined);
  for (const note of NOTES) {
    const node = renderMarkdown(note);
    assert.equal(node.text, note);
    assert.equal(node.innerHTML, undefined);
  }
});

test("a picture in a note never makes the page call another address", () => {
  const page = readFileSync(new URL("../src/cockpit/static/index.html", import.meta.url), "utf8");
  const policy = page.indexOf(`<meta http-equiv="Content-Security-Policy" content="img-src 'self' data:">`);
  assert.ok(policy > 0 && policy < page.indexOf("<link"), "the rule stands before anything the page loads");
});

test("a script from the web runs only as the exact file we chose", () => {
  const page = readFileSync(new URL("../src/cockpit/static/index.html", import.meta.url), "utf8");
  const fromWeb = page.match(/<script[^>]*https:[^>]*>/g) ?? [];
  assert.equal(fromWeb.length, 1);
  for (const tag of fromWeb) assert.match(tag, /@\d+\.\d+\.\d+\/\S+ integrity="sha256-[^"]{44}" crossorigin="anonymous"/);
});
