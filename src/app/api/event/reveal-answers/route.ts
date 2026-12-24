import { AppError } from "@/lib/errors";
import { ensureEvent, EVENT_CODE } from "@/lib/event";
import { readEventPid } from "@/lib/event-session";
import { fail, json, readBody } from "@/lib/http";
import { revealAnswers } from "@/lib/service";

export async function POST(request: Request) {
  try {
    await ensureEvent();
    const pid = await readEventPid();
    if (!pid) throw new AppError("請先登入", 401);
    const body = await readBody(request);
    return json(await revealAnswers(EVENT_CODE, pid, body.confirm, body.acknowledge));
  } catch (error) {
    return fail(error);
  }
}
