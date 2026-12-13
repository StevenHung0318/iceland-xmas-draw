import { connection } from "next/server";

import { fail, json, readBody } from "@/lib/http";
import { deleteMemory, postMemory } from "@/lib/trip-service";

export async function POST(request: Request) {
  try {
    await connection();
    return json(await postMemory(await readBody(request)));
  } catch (error) {
    return fail(error);
  }
}

export async function DELETE(request: Request) {
  try {
    await connection();
    return json(await deleteMemory(await readBody(request)));
  } catch (error) {
    return fail(error);
  }
}
