export type RoomStatus = "lobby" | "drawn" | "revealed";

export type Participant = {
  id: string;
  nickname: string;
  pinHash: string;
  createdAt: string;
  failedAttempts: number;
  lockedUntil: string | null;
};

export type Wish = {
  participantId: string;
  zhuyin: string;
  hint: string;
  answer: string | null;
  updatedAt: string;
};

export type Assignment = {
  drawerId: string;
  authorId: string;
  slipNo: number;
};

export type RoomDoc = {
  version: number;
  code: string;
  title: string;
  capacity: number;
  budget: string | null;
  exchangeDate: string | null;
  hostId: string;
  status: RoomStatus;
  createdAt: string;
  drawnAt: string | null;
  revealedAt: string | null;
    answersRevealedAt: string | null;
  participants: Participant[];
  wishes: Wish[];
  assignments: Assignment[];
};

export type OwnWish = {
  zhuyin: string;
  hint: string;
  answer: string | null;
};

export type PublicParticipant = {
  nickname: string;
  isHost: boolean;
  submitted: boolean;
  isYou: boolean;
};

/** Visible only to the person who drew the slip. Author and answer stay off until reveal. */
export type PublicSlip = {
  zhuyin: string;
  hint: string;
  authorNickname?: string;
    answersRevealed: boolean;
  answer?: string | null;
};

export type PublicPair = {
  giver: string;
  receiver: string;
  zhuyin: string;
  hint: string;
  answer: string | null;
};

export type PublicYou = {
  nickname: string;
  isHost: boolean;
  submitted: boolean;
  wish: OwnWish | null;
};

export type PublicRoom = {
  code: string;
  title: string;
  capacity: number;
  budget: string | null;
  exchangeDate: string | null;
  status: RoomStatus;
  answersRevealed: boolean;
  joinedCount: number;
  submittedCount: number;
  participants: PublicParticipant[];
  you: PublicYou | null;
  mySlip: PublicSlip | null;
  board: PublicPair[] | null;
};
