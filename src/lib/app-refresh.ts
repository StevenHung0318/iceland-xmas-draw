export const STALE_HIDDEN_MS = 30 * 60 * 1000;

export function shouldFullReload(input: {
  standalone: boolean;
  loadedId: string;
  remoteId: string | null;
  hiddenMs: number;
  blocked: boolean;
}): "now" | "defer" | "no" {
  if (!input.standalone) return "no";
  const newer = Boolean(input.remoteId && input.remoteId !== input.loadedId && input.loadedId !== "dev");
  const away = input.hiddenMs > STALE_HIDDEN_MS;
  if (!newer && !away) return "no";
  return input.blocked ? "defer" : "now";
}
