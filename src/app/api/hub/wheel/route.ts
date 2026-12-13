import { connection } from "next/server";

import { fail, json, readBody } from "@/lib/http";
import { postWheel } from "@/lib/trip-service";

export async function POST(request: Request) {
  try {
    await connection();
    return json(await postWheel(await readBody(request)));
  } catch (error) {
    return fail(error);
  }
}
