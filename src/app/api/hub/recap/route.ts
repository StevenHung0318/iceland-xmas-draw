import { connection } from "next/server";

import { fail, json } from "@/lib/http";
import { getRecap } from "@/lib/trip-service";

export async function GET() {
  try {
    await connection();
    return json(await getRecap());
  } catch (error) {
    return fail(error);
  }
}
