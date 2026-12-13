import assert from "node:assert/strict";
import test from "node:test";

import { pickIndex, pickWinnerId } from "./draw";

test("an injected roll selects that exact person", () => {
  const ids = ["a", "b", "c", "d", "e"];
  assert.equal(pickWinnerId(ids, () => 0), "a");
  assert.equal(pickWinnerId(ids, () => 4), "e");
  assert.equal(pickWinnerId(ids, (max) => max - 1), "e");
});

test("every index is reachable, so the draw is uniform over the selected people", () => {
  const ids = ["a", "b", "c"];
  const seen = ids.map((_, index) => pickWinnerId(ids, () => index));
  assert.deepEqual(seen, ids);
  assert.throws(() => pickWinnerId(["only"]));
  assert.throws(() => pickIndex(3, () => 3));
});

test("the default cryptographic roll hits every seat", () => {
  const counts = [0, 0, 0, 0, 0];
  for (let i = 0; i < 2500; i += 1) counts[pickIndex(5)] += 1;
  for (const count of counts) assert.ok(count > 300, `expected a share of 2500 draws, got ${counts.join(",")}`);
});
