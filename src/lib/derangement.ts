import { randomInt } from "node:crypto";

import type { Assignment } from "./types";

/**
 * Uniform shuffle. `randomInt` is unbiased, and Fisher–Yates then covers
 * every permutation exactly once.
 */
export function shuffle<T>(items: readonly T[]): T[] {
  const copy = items.slice();
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = randomInt(0, i + 1);
    const current = copy[i] as T;
    copy[i] = copy[j] as T;
    copy[j] = current;
  }
  return copy;
}

/**
 * Uniform over the set of derangements. Rejection sampling of uniform
 * permutations is uniform on the permutations that have no fixed point.
 * For n >= 3 a derangement exists, and the success rate is about 1/e.
 */
export function randomDerangement(n: number): number[] {
  if (!Number.isInteger(n) || n < 2) {
    throw new Error("A derangement needs at least 2 items");
  }
  const base = Array.from({ length: n }, (_, index) => index);
  for (let attempt = 0; attempt < 10000; attempt += 1) {
    const perm = shuffle(base);
    let fixed = false;
    for (let i = 0; i < n; i += 1) {
      if (perm[i] === i) {
        fixed = true;
        break;
      }
    }
    if (!fixed) return perm;
  }
  throw new Error("Could not sample a derangement");
}

/** Drawer receives the author's slip. Slip numbers are shuffled separately so they don't follow join order. */
export function assignDraw(ids: readonly string[]): Assignment[] {
  const count = ids.length;
  if (count < 3) throw new Error("A draw needs at least 3 people");
  const perm = randomDerangement(count);
  const slipNos = shuffle(Array.from({ length: count }, (_, index) => index + 1));
  return ids.map((drawerId, index) => {
    const authorIndex = perm[index] as number;
    return {
      drawerId,
      authorId: ids[authorIndex] as string,
      slipNo: slipNos[authorIndex] as number,
    };
  });
}
