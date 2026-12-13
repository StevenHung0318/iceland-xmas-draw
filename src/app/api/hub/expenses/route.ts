import { connection } from "next/server";

import { fail, json, readBody } from "@/lib/http";
import { deleteExpense, patchExpense, postExpense } from "@/lib/trip-service";

export async function POST(request: Request) {
  try {
    await connection();
    return json(await postExpense(await readBody(request)));
  } catch (error) {
    return fail(error);
  }
}

export async function PATCH(request: Request) {
  try {
    await connection();
    return json(await patchExpense(await readBody(request)));
  } catch (error) {
    return fail(error);
  }
}

export async function DELETE(request: Request) {
  try {
    await connection();
    return json(await deleteExpense(await readBody(request)));
  } catch (error) {
    return fail(error);
  }
}
