import type { PublicPair, PublicRoom, PublicSlip, RoomDoc } from "./types";

/**
 * The only room payload that may leave the server.
 * Before reveal, a viewer receives their own slip's zhuyin and hint —
 * never the author, the answer, the slip number, or anyone else's assignment.
 */
export function toPublicRoom(doc: RoomDoc, viewerId: string | null): PublicRoom {
  const you = viewerId ? doc.participants.find((person) => person.id === viewerId) ?? null : null;
  const submitted = new Set(doc.wishes.map((wish) => wish.participantId));
  const ownWish = you ? doc.wishes.find((wish) => wish.participantId === you.id) ?? null : null;

  return {
    code: doc.code,
    title: doc.title,
    capacity: doc.capacity,
    budget: doc.budget,
    exchangeDate: doc.exchangeDate,
    status: doc.status,
    answersRevealed: Boolean(doc.answersRevealedAt),
    joinedCount: doc.participants.length,
    submittedCount: doc.wishes.length,
    participants: doc.participants.map((person) => ({
      nickname: person.nickname,
      isHost: doc.hostId !== "" && person.id === doc.hostId,
      submitted: submitted.has(person.id),
      isYou: you?.id === person.id,
    })),
    you: you
      ? {
          nickname: you.nickname,
          isHost: doc.hostId !== "" && you.id === doc.hostId,
          submitted: submitted.has(you.id),
          wish:
            doc.status === "lobby" && ownWish
              ? { zhuyin: ownWish.zhuyin, hint: ownWish.hint, answer: ownWish.answer }
              : null,
        }
      : null,
    mySlip: slipFor(doc, you?.id ?? null),
    board: doc.status === "revealed" && you ? boardFor(doc) : null,
  };
}

function slipFor(doc: RoomDoc, viewerId: string | null): PublicSlip | null {
  if (!viewerId || doc.status === "lobby") return null;
  const assignment = doc.assignments.find((item) => item.drawerId === viewerId);
  if (!assignment) return null;
  const wish = doc.wishes.find((item) => item.participantId === assignment.authorId);
  if (!wish) return null;
  if (doc.status === "revealed") {
    const author = doc.participants.find((person) => person.id === assignment.authorId);
    return {
      zhuyin: wish.zhuyin,
      hint: wish.hint,
      authorNickname: author?.nickname ?? "",
      ...(doc.answersRevealedAt ? { answer: wish.answer } : {}),
    };
  }
  return {
    zhuyin: wish.zhuyin,
    hint: wish.hint,
  };
}

function boardFor(doc: RoomDoc): PublicPair[] {
  return doc.assignments
    .map((assignment) => {
      const giver = doc.participants.find((person) => person.id === assignment.drawerId);
      const receiver = doc.participants.find((person) => person.id === assignment.authorId);
      const wish = doc.wishes.find((item) => item.participantId === assignment.authorId);
      return {
        giver: giver?.nickname ?? "",
        receiver: receiver?.nickname ?? "",
        zhuyin: wish?.zhuyin ?? "",
        hint: wish?.hint ?? "",
        answer: doc.answersRevealedAt ? wish?.answer ?? null : null,
      };
    })
    .sort((a, b) => a.giver.localeCompare(b.giver, "zh-TW"));
}
