import test from "node:test";
import assert from "node:assert/strict";
import { pages, validate, checkPages, checkSize, MiB } from "./src/shared.js";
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
