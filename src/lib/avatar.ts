const PALETTE = ["#9a3412", "#14532d", "#1e3a5f", "#7c2d12", "#3f6212", "#134e4a", "#854d0e"];

export function personColor(name: string): string {
  let hash = 0;
  for (const char of name) hash = (hash * 33 + char.charCodeAt(0)) >>> 0;
  return PALETTE[hash % PALETTE.length] ?? PALETTE[0];
}

export function personInitial(name: string): string {
  return [...name][0] ?? "?";
}

function dataUrlBytes(value: string): number | null {
  const match = value.match(/^data:image\/(jpeg|webp);base64,([A-Za-z0-9+/=]+)$/);
  if (!match) return null;
  return Math.floor((match[2]?.length ?? 0) * 0.75);
}

/** Square avatar data URLs stay small enough for the shared trip document. */
export function isAvatarData(value: string): boolean {
  const bytes = dataUrlBytes(value);
  return bytes !== null && bytes > 32 && bytes <= 40_000;
}

export function isMemoryPhoto(value: string): boolean {
  const bytes = dataUrlBytes(value);
  return bytes !== null && bytes > 32 && bytes <= 200_000;
}
