import assert from "node:assert/strict";
import test from "node:test";

import { latchGap, standaloneGap } from "./standalone-gap";

test("a short standalone viewport is the status-bar gap, not a keyboard", () => {
  assert.equal(standaloneGap(852, 793), 59);
  assert.equal(standaloneGap(852, 852), 0);
  assert.equal(standaloneGap(852, 400), 0);
  assert.equal(standaloneGap(Number.NaN, 800), 0);
});

test("the gap stays latched after the viewport grows back", () => {
  assert.equal(latchGap(0, 59), 59);
  assert.equal(latchGap(59, 0), 59);
  assert.equal(latchGap(59, 47), 59);
});
