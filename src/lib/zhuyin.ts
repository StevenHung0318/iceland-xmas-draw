/** 聲母：每個字的注音字首。 */
export const INITIALS = ["ㄅ", "ㄆ", "ㄇ", "ㄈ", "ㄉ", "ㄊ", "ㄋ", "ㄌ", "ㄍ", "ㄎ", "ㄏ", "ㄐ", "ㄑ", "ㄒ", "ㄓ", "ㄔ", "ㄕ", "ㄖ", "ㄗ", "ㄘ", "ㄙ"] as const;

/** 零聲母時，用注音的第一個符號（例如「愛」是ㄞ、「衣」是ㄧ）。 */
export const ZERO_INITIALS = ["ㄧ", "ㄨ", "ㄩ", "ㄚ", "ㄛ", "ㄜ", "ㄝ", "ㄞ", "ㄟ", "ㄠ", "ㄡ", "ㄢ", "ㄣ", "ㄤ", "ㄥ", "ㄦ"] as const;

const ALLOWED = new Set<string>([...INITIALS, ...ZERO_INITIALS]);

export const MAX_ZHUYIN = 12;

export function isZhuyinInitial(symbol: string): boolean {
  return ALLOWED.has(symbol);
}

export function normalizeZhuyin(input: unknown): string | null {
  if (typeof input !== "string") return null;
  const chars = [...input.replace(/\s+/g, "")];
  if (chars.length < 1 || chars.length > MAX_ZHUYIN) return null;
  if (!chars.every((char) => ALLOWED.has(char))) return null;
  return chars.join("");
}

export function zhuyinMessage(input: string): string | null {
  const compact = input.replace(/\s+/g, "");
  if (!compact) return "請輸入想要禮物的注音字首";
  const chars = [...compact];
  if (chars.some((char) => /[ˊˇˋ˙ˉ]/.test(char))) return "只要每個字的字首，不用聲調";
  if (chars.length > MAX_ZHUYIN) return `最多 ${MAX_ZHUYIN} 個字`;
  if (chars.some((char) => !ALLOWED.has(char))) return "請只用注音字首，例如 ㄒㄊㄒㄍ";
  return null;
}
