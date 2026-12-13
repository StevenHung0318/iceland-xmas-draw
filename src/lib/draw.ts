import { randomInt } from "node:crypto";

/**
 * Uniform index on `[0, count)`. `crypto.randomInt(count)` is unbiased,
 * so every person in a draw has the same probability.
 */
export function pickIndex(count: number, roll: (max: number) => number = (max) => randomInt(max)): number {
  if (!Number.isInteger(count) || count < 1) throw new Error("need at least one");
  const index = roll(count);
  if (!Number.isInteger(index) || index < 0 || index >= count) throw new Error("roll out of range");
  return index;
}

export function pickWinnerId(memberIds: readonly string[], roll?: (max: number) => number): string {
  if (memberIds.length < 2) throw new Error("need at least two");
  const id = memberIds[pickIndex(memberIds.length, roll)];
  if (!id) throw new Error("empty");
  return id;
}
