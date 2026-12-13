import { cookies } from "next/headers";

import { EVENT_CODE } from "./event";
import { openSession, sessionCookieName } from "./session";

export async function readEventPid(): Promise<string | null> {
  const jar = await cookies();
  return openSession(jar.get(sessionCookieName(EVENT_CODE))?.value, EVENT_CODE)?.pid ?? null;
}
