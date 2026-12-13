import { connection } from "next/server";

import { fail, json, readBody } from "@/lib/http";
import { putFx } from "@/lib/trip-service";

export async function PUT(request: Request) {
  try {
    await connection();
    return json(await putFx(await readBody(request)));
  } catch (error) {
    return fail(error);
  }
}
