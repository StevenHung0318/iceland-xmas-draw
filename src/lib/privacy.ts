import type { Note, PublicNotes } from "./hub-types";

export function toPublicNotes(
  notes: Note[],
  open: boolean,
  viewerId: string | null,
  names: Map<string, string>,
): PublicNotes {
  const written = notes.filter((note) => note.body.trim().length > 0);
  const mine = viewerId ? written.filter((note) => note.fromId === viewerId) : [];
  const groupDraft = mine.find((note) => note.toId == null)?.body ?? "";
  const drafts = mine
    .filter((note) => note.toId)
    .map((note) => ({ to: names.get(note.toId ?? "") ?? "", body: note.body }));
  if (!open || !viewerId) {
    return { open: false, writtenCount: written.length, groupDraft, drafts, groupLetters: null, received: null };
  }
  const groupLetters = written
    .filter((note) => note.toId == null)
    .map((note) => ({ from: names.get(note.fromId) ?? "", body: note.body }))
    .sort((a, b) => a.from.localeCompare(b.from, "zh-TW"));
  const received = written
    .filter((note) => note.toId === viewerId)
    .map((note) => ({ from: names.get(note.fromId) ?? "", body: note.body }))
    .sort((a, b) => a.from.localeCompare(b.from, "zh-TW"));
  return { open: true, writtenCount: written.length, groupDraft, drafts, groupLetters, received };
}
