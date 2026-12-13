import { Pool, type PoolConfig } from "pg";

import { AppError } from "../errors";
import { withPrefix } from "../keys";
import type { RoomDoc } from "../types";
import type { RoomStore, VersionedDoc } from "./types";

const ROOMS_DDL = `
CREATE TABLE IF NOT EXISTS santa_rooms (
  code TEXT PRIMARY KEY,
  version INTEGER NOT NULL,
  data JSONB NOT NULL
)`;

const BLOBS_DDL = `
CREATE TABLE IF NOT EXISTS santa_blobs (
  key TEXT PRIMARY KEY,
  version INTEGER NOT NULL,
  data JSONB NOT NULL
)`;

function sslOption(connectionString: string): PoolConfig["ssl"] {
  if (process.env.PGSSL === "disable" || /sslmode=disable/.test(connectionString)) return undefined;
  if (process.env.PGSSL === "require" || /sslmode=require/.test(connectionString)) {
    return { rejectUnauthorized: false };
  }
  return undefined;
}

export class PostgresStore implements RoomStore {
  private readonly pool: Pool;
  private readonly ready: Promise<void>;

  constructor(connectionString: string) {
    this.pool = new Pool({
      connectionString,
      max: 3,
      ssl: sslOption(connectionString),
    });
    this.ready = this.pool.query(ROOMS_DDL).then(() => this.pool.query(BLOBS_DDL)).then(() => undefined);
  }

  async get(code: string): Promise<RoomDoc | null> {
    await this.ready;
    const result = await this.pool.query<{ data: RoomDoc }>("SELECT data FROM santa_rooms WHERE code = $1", [withPrefix(code)]);
    return result.rows[0]?.data ?? null;
  }

  async insert(doc: RoomDoc): Promise<void> {
    await this.ready;
    const result = await this.pool.query(
      "INSERT INTO santa_rooms (code, version, data) VALUES ($1, $2, $3::jsonb) ON CONFLICT DO NOTHING RETURNING code",
      [withPrefix(doc.code), doc.version, JSON.stringify(doc)],
    );
    if ((result.rowCount ?? 0) !== 1) throw new AppError("請再試一次", 409);
  }

  async replace(doc: RoomDoc, previousVersion: number): Promise<boolean> {
    await this.ready;
    const result = await this.pool.query(
      "UPDATE santa_rooms SET version = $2, data = $3::jsonb WHERE code = $1 AND version = $4",
      [withPrefix(doc.code), doc.version, JSON.stringify(doc), previousVersion],
    );
    return (result.rowCount ?? 0) === 1;
  }

  async getBlob<T extends VersionedDoc>(key: string): Promise<T | null> {
    await this.ready;
    const result = await this.pool.query<{ data: T }>("SELECT data FROM santa_blobs WHERE key = $1", [withPrefix(key)]);
    return result.rows[0]?.data ?? null;
  }

  async insertBlob<T extends VersionedDoc>(key: string, doc: T): Promise<void> {
    await this.ready;
    const result = await this.pool.query(
      "INSERT INTO santa_blobs (key, version, data) VALUES ($1, $2, $3::jsonb) ON CONFLICT DO NOTHING RETURNING key",
      [withPrefix(key), doc.version, JSON.stringify(doc)],
    );
    if ((result.rowCount ?? 0) !== 1) throw new AppError("請再試一次", 409);
  }

  async replaceBlob<T extends VersionedDoc>(key: string, doc: T, previousVersion: number): Promise<boolean> {
    await this.ready;
    const result = await this.pool.query(
      "UPDATE santa_blobs SET version = $2, data = $3::jsonb WHERE key = $1 AND version = $4",
      [withPrefix(key), doc.version, JSON.stringify(doc), previousVersion],
    );
    return (result.rowCount ?? 0) === 1;
  }
}
