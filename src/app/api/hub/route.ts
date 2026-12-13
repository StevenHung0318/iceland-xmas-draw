import { connection } from "next/server";

import { fail, json } from "@/lib/http";
import { getHub } from "@/lib/trip-service";

export async function GET() {
  try {
    await connection();
    return json(await getHub());
  } catch (error) {
    return fail(error);
  }
}
