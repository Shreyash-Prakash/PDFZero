import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { pages, validate, checkPages, checkSize, MiB } from "./src/shared.js";
import { contentSecurityPolicy, securityHeaders } from "./security-headers.js";
test("page order and ranges", () => {
  for (const [v, r] of [
    ["", [0, 1, 2]],
    ["3,1-2", [2, 0, 1]],
    ["1-3", [0, 1, 2]],
    ["2", [1]],
  ])
    assert.deepEqual(pages(v, 3), r);
  for (const v of ["0", "4", "3-2", "1,1", "1-3,2", "a", "1,"])
    assert.throws(() => pages(v, 3));
});
test("job limits", () => {
  const file = { name: "test.PDF", size: 50 * MiB };
  validate([file, file]);
  assert.throws(() => validate([file, file, file]));
  assert.throws(() => validate([{ ...file, size: 0 }]));
  assert.throws(() => validate([file], true));
  assert.throws(() => validate(Array(101).fill({ ...file, size: 1 })));
  checkPages(1500);
  assert.throws(() => checkPages(1501));
  assert.throws(() => checkPages(0));
  checkSize(128 * MiB);
  assert.throws(() => checkSize(128 * MiB + 1));
});
test("deployment security headers match the shared local server policy", () => {
  const config = JSON.parse(readFileSync(new URL("./vercel.json", import.meta.url), "utf8"));
  const routeHeaders = config.headers.find((rule) => rule.source === "/(.*)").headers;
  const deployed = Object.fromEntries(routeHeaders.map(({ key, value }) => [key, value]));
  for (const [name, value] of Object.entries(securityHeaders))
    assert.equal(deployed[name], value, name + " must match the local server policy");
  assert.equal(deployed["Strict-Transport-Security"], "max-age=31536000");
  assert.match(contentSecurityPolicy, /frame-ancestors 'none'/);
  assert.match(contentSecurityPolicy, /object-src 'none'/);
  assert.match(contentSecurityPolicy, /script-src-attr 'none'/);
  assert.doesNotMatch(contentSecurityPolicy, /'unsafe-inline'|'unsafe-eval'/);
});
