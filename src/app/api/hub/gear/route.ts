import { connection } from "next/server";

import { fail, json, readBody } from "@/lib/http";
import { deleteGear, postGear } from "@/lib/trip-service";

export async function POST(request: Request) {
  try {
    await connection();
    return json(await postGear(await readBody(request)));
  } catch (error) {
    return fail(error);
  }
}

export async function DELETE(request: Request) {
  try {
    await connection();
    return json(await deleteGear(await readBody(request)));
  } catch (error) {
    return fail(error);
  }
}
