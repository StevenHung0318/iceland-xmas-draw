import { connection } from "next/server";

import { readEventPid } from "@/lib/event-session";
import { fail, json } from "@/lib/http";
import { getEvent } from "@/lib/service";

export async function GET() {
  try {
    await connection();
    return json(await getEvent(await readEventPid()));
  } catch (error) {
    return fail(error);
  }
}
