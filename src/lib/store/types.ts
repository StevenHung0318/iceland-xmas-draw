import type { RoomDoc } from "../types";

export type VersionedDoc = { version: number };

export interface RoomStore {
  get(code: string): Promise<RoomDoc | null>;
  insert(doc: RoomDoc): Promise<void>;
  /** Persist `doc` only when the stored version is still `previousVersion`. */
  replace(doc: RoomDoc, previousVersion: number): Promise<boolean>;
  getBlob<T extends VersionedDoc>(key: string): Promise<T | null>;
  insertBlob<T extends VersionedDoc>(key: string, doc: T): Promise<void>;
  replaceBlob<T extends VersionedDoc>(key: string, doc: T, previousVersion: number): Promise<boolean>;
}
