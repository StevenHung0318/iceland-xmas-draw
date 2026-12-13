import { connection } from "next/server";

import { AppError } from "@/lib/errors";
import { fail, json } from "@/lib/http";
import { seedPreview } from "@/lib/preview-seed";

export async function POST() {
  try {
    await connection();
    if (!process.env.REDIS_KEY_PREFIX) throw new AppError("找不到", 403);
    return json(await seedPreview());
  } catch (error) {
    return fail(error);
  }
}
