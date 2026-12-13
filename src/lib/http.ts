import type { NextRequest } from "next/server";

import { AppError, isAppError } from "./errors";

export function json(data: unknown, status = 200, cacheSeconds = 0) {
  return Response.json(data, {
    status,
    headers: { "Cache-Control": cacheSeconds > 0 ? `private, max-age=${cacheSeconds}` : "no-store" },
  });
}

export function fail(error: unknown) {
  if (isAppError(error)) return json({ error: error.message }, error.status);
  console.error(error instanceof Error ? error.message : "unknown error");
  return json({ error: "系統忙碌，請稍後再試" }, 500);
}

export async function readBody(request: Request): Promise<Record<string, unknown>> {
  try {
    const data: unknown = await request.json();
    if (!data || typeof data !== "object" || Array.isArray(data)) {
      throw new AppError("送出的資料無法讀取", 400);
    }
    return data as Record<string, unknown>;
  } catch (error) {
    if (isAppError(error)) throw error;
    throw new AppError("送出的資料無法讀取", 400);
  }
}

export function isSecureRequest(request: NextRequest): boolean {
  const forwarded = request.headers.get("x-forwarded-proto");
  if (forwarded) return forwarded.split(",")[0]?.trim() === "https";
  return request.nextUrl.protocol === "https:";
}
