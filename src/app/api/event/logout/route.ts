import { cookies } from "next/headers";
import type { NextRequest } from "next/server";

import { EVENT_CODE } from "@/lib/event";
import { fail, isSecureRequest, json } from "@/lib/http";
import { clearSessionCookie } from "@/lib/session";

export async function POST(request: NextRequest) {
  try {
    const jar = await cookies();
    clearSessionCookie(jar, EVENT_CODE, isSecureRequest(request));
    return json({ ok: true });
  } catch (error) {
    return fail(error);
  }
}
