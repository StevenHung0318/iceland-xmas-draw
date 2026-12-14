/** Ignore a keyboard-sized shrink. A status bar plus the home indicator stays under this. */
export const STANDALONE_GAP_CAP = 120;

/**
 * How much shorter the layout viewport is than the physical screen.
 * iOS 26 standalone reports this as the status-bar height (WebKit 301108).
 * Zero when the viewport already fills the screen, and zero for a keyboard.
 */
export function standaloneGap(screenHeight: number, innerHeight: number, cap = STANDALONE_GAP_CAP): number {
  if (!Number.isFinite(screenHeight) || !Number.isFinite(innerHeight)) return 0;
  const gap = Math.round(screenHeight - innerHeight);
  if (gap <= 0 || gap > cap) return 0;
  return gap;
}

/** Keep the first real gap. After iOS expands the viewport the difference drops to 0. */
export function latchGap(previous: number, next: number): number {
  return Math.max(previous, next);
}
