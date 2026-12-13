import { AppError } from "./errors";

export function normalizeCode(input: string): string {
  const code = input.trim().toUpperCase();
  if (!/^[A-Z0-9]{6}$/.test(code)) throw new AppError("找不到這個房間", 404);
  return code;
}

export function normalizeNickname(input: unknown): string {
  if (typeof input !== "string") throw new AppError("請填暱稱", 400);
  const name = input.trim().normalize("NFC").replace(/\s+/g, " ");
  if (name.length < 1 || name.length > 16) throw new AppError("暱稱請在 1 到 16 字", 400);
  if (/[\u0000-\u001f\u007f]/.test(name)) throw new AppError("暱稱有不能使用的字元", 400);
  return name;
}

export function sameName(a: string, b: string): boolean {
  return a.normalize("NFC").toLocaleLowerCase("zh-TW") === b.normalize("NFC").toLocaleLowerCase("zh-TW");
}

export function requirePin(input: unknown): string {
  if (typeof input !== "string" || !/^\d{4}$/.test(input)) {
    throw new AppError("密碼需為 4 位數字", 400);
  }
  return input;
}

export function requireCapacity(input: unknown): number {
  const value = typeof input === "number" ? input : typeof input === "string" ? Number(input) : Number.NaN;
  if (!Number.isInteger(value) || value < 3 || value > 20) {
    throw new AppError("參加人數請設在 3 到 20 人", 400);
  }
  return value;
}

export function requireText(input: unknown, min: number, max: number, message: string): string {
  if (typeof input !== "string") throw new AppError(message, 400);
  const text = input.trim().replace(/\s+/g, " ");
  if (text.length < min || text.length > max) throw new AppError(message, 400);
  return text;
}

export function optionalText(input: unknown, max: number, message: string): string | null {
  if (input == null) return null;
  if (typeof input !== "string") throw new AppError(message, 400);
  const text = input.trim().replace(/\s+/g, " ");
  if (!text) return null;
  if (text.length > max) throw new AppError(message, 400);
  return text;
}

export function optionalDate(input: unknown): string | null {
  if (input == null || input === "") return null;
  if (typeof input !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(input)) {
    throw new AppError("日期格式不正確", 400);
  }
  const [year, month, day] = input.split("-").map(Number);
  const parsed = new Date(Date.UTC(year, month - 1, day));
  if (parsed.getUTCFullYear() !== year || parsed.getUTCMonth() !== month - 1 || parsed.getUTCDate() !== day) {
    throw new AppError("日期不存在", 400);
  }
  if (year < 2024 || year > 2100) throw new AppError("請選一個合理的交換日期", 400);
  return input;
}
