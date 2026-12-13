import path from "node:path";

import { FileStore } from "./file";
import { PostgresStore } from "./postgres";
import { RedisStore } from "./redis";
import type { RoomStore } from "./types";

function redisConfigured(): boolean {
  const rest = (process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN) ||
    (process.env.KV_REST_API_URL && process.env.KV_REST_API_TOKEN);
  return Boolean(rest || process.env.REDIS_URL);
}

export function createStore(): RoomStore {
  const driver = (process.env.STORE_DRIVER || "").trim().toLowerCase();
  if (driver === "postgres" || (!driver && process.env.DATABASE_URL)) {
    const url = process.env.DATABASE_URL;
    if (!url) throw new Error("STORE_DRIVER=postgres requires DATABASE_URL");
    return new PostgresStore(url);
  }
  if (driver === "redis" || (!driver && redisConfigured())) return new RedisStore();
  if (driver && driver !== "file") {
    throw new Error(`Unknown STORE_DRIVER "${driver}". Use file, redis, or postgres.`);
  }
  return new FileStore(process.env.DATA_FILE || path.join(process.cwd(), "data", "store.json"));
}

let singleton: RoomStore | null = null;

export function getStore(): RoomStore {
  if (!singleton) singleton = createStore();
  return singleton;
}
