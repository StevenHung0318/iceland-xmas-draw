/** Keep new `photos` arrays and older single `photoDataUrl` records readable. */
export function collectMemoryPhotos(memory: { photos?: unknown; photoDataUrl?: unknown }): string[] {
  const photos = Array.isArray(memory.photos)
    ? memory.photos.filter((item): item is string => typeof item === "string" && item.length > 0).slice(0, 6)
    : [];
  if (photos.length > 0) return photos;
  if (typeof memory.photoDataUrl === "string" && memory.photoDataUrl.length > 0) return [memory.photoDataUrl];
  return [];
}
