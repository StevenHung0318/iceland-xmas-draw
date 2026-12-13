import assert from "node:assert/strict";
import test from "node:test";

import { collectMemoryPhotos } from "./photos";

test("legacy single photo records still surface as a photo list", () => {
  assert.deepEqual(collectMemoryPhotos({ photoDataUrl: "data:image/jpeg;base64,abc" }), ["data:image/jpeg;base64,abc"]);
  assert.deepEqual(collectMemoryPhotos({ photos: ["a", "b"], photoDataUrl: "old" }), ["a", "b"]);
  assert.deepEqual(collectMemoryPhotos({ photos: ["", "keep"] }), ["keep"]);
  assert.equal(collectMemoryPhotos({ photos: ["1", "2", "3", "4", "5", "6", "7"] }).length, 6);
});
