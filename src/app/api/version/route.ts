import { connection } from "next/server";

import { json } from "@/lib/http";

export async function GET() {
  await connection();
  return json({ id: process.env.VERCEL_GIT_COMMIT_SHA || process.env.NEXT_PUBLIC_BUILD_ID || "dev" });
}
