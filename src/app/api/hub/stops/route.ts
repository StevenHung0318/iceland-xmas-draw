import { connection } from "next/server";

import { fail, json, readBody } from "@/lib/http";
import { deleteStop, patchStop, postStop } from "@/lib/trip-service";

export async function POST(request: Request) {
  try {
    await connection();
    return json(await postStop(await readBody(request)));
  } catch (error) {
    return fail(error);
  }
}

export async function PATCH(request: Request) {
  try {
    await connection();
    return json(await patchStop(await readBody(request)));
  } catch (error) {
    return fail(error);
  }
}

export async function DELETE(request: Request) {
  try {
    await connection();
    return json(await deleteStop(await readBody(request)));
  } catch (error) {
    return fail(error);
  }
}
