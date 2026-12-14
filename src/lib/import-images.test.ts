import assert from "node:assert/strict";
import test from "node:test";

import { IMPORT_IMAGE_MAX_CHARS, imageBytes, readImportImages } from "./import-images";

const TINY = "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2w==";

test("import images accept up to three jpeg data urls and nothing else", () => {
  assert.deepEqual(readImportImages(undefined), []);
  assert.deepEqual(readImportImages([TINY]), [TINY]);
  assert.equal(imageBytes(TINY).length > 0, true);
  assert.throws(() => readImportImages([TINY, TINY, TINY, TINY]), /最多 3 張照片/);
  assert.throws(() => readImportImages(["data:image/png;base64,aaaa"]), /照片無法使用/);
  assert.throws(() => readImportImages(["not-an-image"]), /照片無法使用/);
  assert.throws(() => readImportImages("nope"), /照片無法使用/);
  assert.throws(() => readImportImages([TINY + "x".repeat(IMPORT_IMAGE_MAX_CHARS)]), /照片太大/);
});
