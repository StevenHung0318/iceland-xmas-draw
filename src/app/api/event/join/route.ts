import { cookies } from "next/headers";
import type { NextRequest } from "next/server";

import { EVENT_CODE, ensureEvent } from "@/lib/event";
import { fail, isSecureRequest, json, readBody } from "@/lib/http";
import { writeSessionCookie } from "@/lib/session";
import { joinRoom } from "@/lib/service";

export async function POST(request: NextRequest) {
  try {
    await ensureEvent();
    const body = await readBody(request);
    const { room, participantId } = await joinRoom(EVENT_CODE, body.nickname, body.pin);
    const jar = await cookies();
    writeSessionCookie(jar, EVENT_CODE, participantId, isSecureRequest(request));
    return json(room);
  } catch (error) {
    return fail(error);
  }
}
