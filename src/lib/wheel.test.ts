import assert from "node:assert/strict";
import test from "node:test";

import { wheelSlices } from "./wheel";

test("one person is a full circle, not a collapsed arc", () => {
  const [slice] = wheelSlices(1);
  assert.equal(slice.kind, "circle");
  assert.equal(slice.d, "");
  assert.equal(wheelSlices(0)[0].kind, "circle");
});

test("two or more people get distinct high-contrast slices", () => {
  const slices = wheelSlices(5);
  assert.equal(slices.length, 5);
  assert.ok(slices.every((slice) => slice.kind === "arc" && slice.d.includes("A 90 90")));
  assert.equal(new Set(slices.map((slice) => slice.fill)).size, 5);
  const gold = slices.find((slice) => slice.fill === "#e7c87e");
  assert.equal(gold?.ink, "#13221c");
  assert.ok(slices.filter((slice) => slice.fill !== "#e7c87e").every((slice) => slice.ink === "#fffaf0" || slice.ink === "#f7f3e8"));
});
