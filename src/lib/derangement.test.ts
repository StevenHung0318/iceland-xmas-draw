import assert from "node:assert/strict";
import test from "node:test";

import { assignDraw, randomDerangement } from "./derangement";

test("derangements never include a fixed point", () => {
  for (const n of [2, 3, 5, 8]) {
    for (let sample = 0; sample < 200; sample += 1) {
      const perm = randomDerangement(n);
      assert.equal(perm.length, n);
      assert.equal(new Set(perm).size, n);
      assert.equal(perm.some((value, index) => value === index), false);
    }
  }
});

test("n=5 derangements are close to uniform", () => {
  const trials = 12000;
  const counts = new Map<string, number>();
  for (let sample = 0; sample < trials; sample += 1) {
    const key = randomDerangement(5).join("");
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  assert.equal(counts.size, 44);
  for (const count of counts.values()) {
    assert.ok(count > 180, `a derangement appeared only ${count} times`);
    assert.ok(count < 420, `a derangement appeared ${count} times`);
  }
});

test("assignDraw is a strict derangement with shuffled slip numbers", () => {
  const ids = ["a", "b", "c", "d", "e"];
  const slipAtAuthor = new Map<string, Set<number>>();
  for (const id of ids) slipAtAuthor.set(id, new Set());
  for (let sample = 0; sample < 300; sample += 1) {
    const draw = assignDraw(ids);
    assert.equal(draw.length, ids.length);
    const drawers = draw.map((item) => item.drawerId).sort();
    const authors = draw.map((item) => item.authorId).sort();
    assert.deepEqual(drawers, [...ids].sort());
    assert.deepEqual(authors, [...ids].sort());
    const numbers = draw.map((item) => item.slipNo).sort((a, b) => a - b);
    assert.deepEqual(numbers, [1, 2, 3, 4, 5]);
    for (const item of draw) {
      assert.notEqual(item.drawerId, item.authorId);
      slipAtAuthor.get(item.authorId)?.add(item.slipNo);
    }
  }
  for (const numbers of slipAtAuthor.values()) {
    assert.ok(numbers.size > 1);
  }
});
