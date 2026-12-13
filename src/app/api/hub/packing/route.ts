import { connection } from "next/server";

import { fail, json, readBody } from "@/lib/http";
import { deletePacking, postPacking } from "@/lib/trip-service";

export async function POST(request: Request) {
  try {
    await connection();
    return json(await postPacking(await readBody(request)));
  } catch (error) {
    return fail(error);
  }
}

export async function DELETE(request: Request) {
  try {
    await connection();
    return json(await deletePacking(await readBody(request)));
  } catch (error) {
    return fail(error);
  }
}
