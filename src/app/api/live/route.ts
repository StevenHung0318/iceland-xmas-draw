import { connection } from "next/server";

import { json } from "@/lib/http";
import { fallbackLive, getDayLive, getLiveReport } from "@/lib/live";

export async function GET(request: Request) {
  try {
    await connection();
    const url = new URL(request.url);
    const date = url.searchParams.get("date");
    if (date && /^\d{4}-\d{2}-\d{2}$/.test(date)) {
      return json(await getDayLive(date, url.searchParams.get("place")));
    }
    return json(await getLiveReport());
  } catch (error) {
    console.error(error instanceof Error ? error.message : "live");
    return json(fallbackLive());
  }
}
