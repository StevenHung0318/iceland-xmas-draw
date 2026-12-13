import Redis from "ioredis";

import { AppError } from "../errors";
import { giftRoomRedisKey, withPrefix } from "../keys";
import type { RoomDoc } from "../types";
import type { RoomStore, VersionedDoc } from "./types";

const INSERT_LUA = `
if redis.call('EXISTS', KEYS[1]) == 1 then return 0 end
redis.call('SET', KEYS[1], ARGV[1])
return 1
`;

const REPLACE_LUA = `
local raw = redis.call('GET', KEYS[1])
if not raw then return 0 end
local ok, doc = pcall(cjson.decode, raw)
if not ok then return 0 end
if tonumber(doc.version) ~= tonumber(ARGV[1]) then return 0 end
redis.call('SET', KEYS[1], ARGV[2])
return 1
`;

type Command = (args: (string | number)[]) => Promise<unknown>;

function roomKey(code: string): string {
  return giftRoomRedisKey(code);
}

function upstash(url: string, token: string): Command {
  return async (args) => {
    const response = await fetch(url, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(args),
    });
    if (!response.ok) throw new Error(`Redis request failed (${response.status})`);
    const data = (await response.json()) as { result?: unknown; error?: string };
    if (data.error) throw new Error(data.error);
    return data.result ?? null;
  };
}

function ioredis(url: string): Command {
  const redis = new Redis(url, { maxRetriesPerRequest: 2, lazyConnect: true, enableReadyCheck: false });
  return async (args) => {
    const [command, ...rest] = args.map(String);
    return redis.call(command, ...rest);
  };
}

export class RedisStore implements RoomStore {
  private readonly command: Command;

  constructor() {
    const restUrl = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
    const restToken = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;
    if (restUrl && restToken) {
      this.command = upstash(restUrl, restToken);
      return;
    }
    if (process.env.REDIS_URL) {
      this.command = ioredis(process.env.REDIS_URL);
      return;
    }
    throw new Error("Redis store needs UPSTASH_REDIS_REST_URL and token, KV_REST_API_URL and token, or REDIS_URL");
  }

  async get(code: string): Promise<RoomDoc | null> {
    const raw = await this.command(["GET", roomKey(code)]);
    if (typeof raw !== "string" || raw.length === 0) return null;
    return JSON.parse(raw) as RoomDoc;
  }

  async insert(doc: RoomDoc): Promise<void> {
    const result = await this.command(["EVAL", INSERT_LUA, 1, roomKey(doc.code), JSON.stringify(doc)]);
    if (Number(result) !== 1) throw new AppError("請再試一次", 409);
  }

  async replace(doc: RoomDoc, previousVersion: number): Promise<boolean> {
    const result = await this.command([
      "EVAL",
      REPLACE_LUA,
      1,
      roomKey(doc.code),
      String(previousVersion),
      JSON.stringify(doc),
    ]);
    return Number(result) === 1;
  }

  async getBlob<T extends VersionedDoc>(key: string): Promise<T | null> {
    const raw = await this.command(["GET", withPrefix(key)]);
    if (typeof raw !== "string" || raw.length === 0) return null;
    return JSON.parse(raw) as T;
  }

  async insertBlob<T extends VersionedDoc>(key: string, doc: T): Promise<void> {
    const result = await this.command(["EVAL", INSERT_LUA, 1, withPrefix(key), JSON.stringify(doc)]);
    if (Number(result) !== 1) throw new AppError("請再試一次", 409);
  }

  async replaceBlob<T extends VersionedDoc>(key: string, doc: T, previousVersion: number): Promise<boolean> {
    const result = await this.command([
      "EVAL",
      REPLACE_LUA,
      1,
      withPrefix(key),
      String(previousVersion),
      JSON.stringify(doc),
    ]);
    return Number(result) === 1;
  }
}
