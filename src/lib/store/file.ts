import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";

import { AppError } from "../errors";
import { withPrefix } from "../keys";
import type { RoomDoc } from "../types";
import type { RoomStore, VersionedDoc } from "./types";

type FileShape = {
  rooms: Record<string, RoomDoc>;
  blobs?: Record<string, VersionedDoc>;
};

/** Single-process JSON file. Atomic rename avoids torn writes. Use Redis or Postgres for more than one server. */
export class FileStore implements RoomStore {
  private queue: Promise<unknown> = Promise.resolve();

  constructor(private readonly file: string) {}

  async get(code: string): Promise<RoomDoc | null> {
    const data = await this.read();
    return data.rooms[withPrefix(code)] ?? null;
  }

  async insert(doc: RoomDoc): Promise<void> {
    await this.locked(async () => {
      const data = await this.read();
      const key = withPrefix(doc.code);
      if (data.rooms[key]) throw new AppError("請再試一次", 409);
      data.rooms[key] = doc;
      await this.write(data);
    });
  }

  async replace(doc: RoomDoc, previousVersion: number): Promise<boolean> {
    return this.locked(async () => {
      const data = await this.read();
      const key = withPrefix(doc.code);
      const current = data.rooms[key];
      if (!current || current.version !== previousVersion) return false;
      data.rooms[key] = doc;
      await this.write(data);
      return true;
    });
  }

  async getBlob<T extends VersionedDoc>(key: string): Promise<T | null> {
    const data = await this.read();
    return (data.blobs?.[withPrefix(key)] as T | undefined) ?? null;
  }

  async insertBlob<T extends VersionedDoc>(key: string, doc: T): Promise<void> {
    await this.locked(async () => {
      const data = await this.read();
      data.blobs ??= {};
      const stored = withPrefix(key);
      if (data.blobs[stored]) throw new AppError("請再試一次", 409);
      data.blobs[stored] = doc;
      await this.write(data);
    });
  }

  async replaceBlob<T extends VersionedDoc>(key: string, doc: T, previousVersion: number): Promise<boolean> {
    return this.locked(async () => {
      const data = await this.read();
      data.blobs ??= {};
      const stored = withPrefix(key);
      const current = data.blobs[stored];
      if (!current || current.version !== previousVersion) return false;
      data.blobs[stored] = doc;
      await this.write(data);
      return true;
    });
  }

  private locked<T>(fn: () => Promise<T>): Promise<T> {
    const run = this.queue.then(fn, fn);
    this.queue = run.then(
      () => undefined,
      () => undefined,
    );
    return run;
  }

  private async read(): Promise<FileShape> {
    try {
      const raw = await readFile(this.file, "utf8");
      const parsed = JSON.parse(raw) as FileShape;
      if (!parsed || typeof parsed !== "object" || !parsed.rooms) return { rooms: {} };
      return parsed;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return { rooms: {} };
      throw error;
    }
  }

  private async write(data: FileShape): Promise<void> {
    await mkdir(path.dirname(this.file), { recursive: true });
    const tmp = `${this.file}.${process.pid}.tmp`;
    await writeFile(tmp, JSON.stringify(data));
    await rename(tmp, this.file);
  }
}
