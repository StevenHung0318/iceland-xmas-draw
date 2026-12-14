export const IMPORT_IMAGE_LIMIT = 3;
/** Base64 data URLs. Three of these stay under the request body limit. */
export const IMPORT_IMAGE_MAX_CHARS = 900_000;

const JPEG = /^data:image\/jpeg;base64,[a-z0-9+/=\s]+$/i;

export function readImportImages(input: unknown): string[] {
  if (input == null) return [];
  if (!Array.isArray(input)) throw new Error("照片無法使用");
  if (input.length > IMPORT_IMAGE_LIMIT) throw new Error("最多 3 張照片");
  return input.map((item) => {
    if (typeof item !== "string" || !item.startsWith("data:image/")) throw new Error("照片無法使用");
    if (item.length > IMPORT_IMAGE_MAX_CHARS) throw new Error("照片太大，請少傳一點");
    if (!JPEG.test(item)) throw new Error("照片無法使用");
    return item.replace(/\s/g, "");
  });
}

export function imageBytes(dataUrl: string): Uint8Array {
  const base64 = dataUrl.slice(dataUrl.indexOf(",") + 1);
  return Uint8Array.from(Buffer.from(base64, "base64"));
}
