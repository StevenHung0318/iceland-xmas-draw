import { AppError } from "@/lib/errors";
import { ensureEvent, EVENT_CODE } from "@/lib/event";
import { readEventPid } from "@/lib/event-session";
import { fail, json, readBody } from "@/lib/http";
import { saveWish } from "@/lib/service";

export async function PUT(request: Request) {
  try {
    await ensureEvent();
    const pid = await readEventPid();
    if (!pid) throw new AppError("請先登入", 401);
    return json(await saveWish(EVENT_CODE, pid, await readBody(request)));
  } catch (error) {
    return fail(error);
  }
}
