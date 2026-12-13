import { connection } from "next/server";

import { json } from "@/lib/http";
import { fallbackLive, getLiveReport } from "@/lib/live";

export async function GET() {
  try {
    await connection();
    return json(await getLiveReport(), 200, 3600);
  } catch (error) {
    console.error(error instanceof Error ? error.message : "live");
    return json(fallbackLive());
  }
}
