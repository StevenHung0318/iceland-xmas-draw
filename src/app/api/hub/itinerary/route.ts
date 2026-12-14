import { connection } from "next/server";

import { fail, json, readBody } from "@/lib/http";
import { applyItinerary, previewItinerary, undoItinerary } from "@/lib/trip-service";

export const maxDuration = 60;

export async function POST(request: Request) {
  try {
    await connection();
    const body = await readBody(request);
    if (body.op === "undo") return json(await undoItinerary());
    if (body.op === "apply") return json(await applyItinerary(body));
    return json(await previewItinerary(body, request.signal));
  } catch (error) {
    return fail(error);
  }
}
