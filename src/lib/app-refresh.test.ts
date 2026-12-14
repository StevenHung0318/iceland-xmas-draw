import assert from "node:assert/strict";
import test from "node:test";

import { STALE_HIDDEN_MS, shouldFullReload } from "./app-refresh";

const base = {
  standalone: true,
  loadedId: "abc",
  remoteId: "abc",
  hiddenMs: 0,
  blocked: false,
};

test("home-screen reload waits for a newer build or a long hide, and defers while a form is open", () => {
  assert.equal(shouldFullReload(base), "no");
  assert.equal(shouldFullReload({ ...base, standalone: false, remoteId: "def" }), "no");
  assert.equal(shouldFullReload({ ...base, loadedId: "dev", remoteId: "def" }), "no");
  assert.equal(shouldFullReload({ ...base, remoteId: "def" }), "now");
  assert.equal(shouldFullReload({ ...base, remoteId: "def", blocked: true }), "defer");
  assert.equal(shouldFullReload({ ...base, hiddenMs: STALE_HIDDEN_MS }), "no");
  assert.equal(shouldFullReload({ ...base, hiddenMs: STALE_HIDDEN_MS + 1 }), "now");
  assert.equal(shouldFullReload({ ...base, hiddenMs: STALE_HIDDEN_MS + 1, blocked: true }), "defer");
  assert.equal(shouldFullReload({ ...base, remoteId: null, hiddenMs: STALE_HIDDEN_MS + 1 }), "now");
});
