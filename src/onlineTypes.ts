import type { Answer, Category, Round, RoundHistoryItem } from "./types";

export type OnlineRole = "host" | "player";
export type OnlineRoomStatus = "lobby" | "round" | "review" | "scoreboard";

export interface OnlinePlayer {
  id: string;
  name: string;
  active: boolean;
  joinedAt: string;
  lastSeenAt: string;
}

export interface OnlineRoomState {
  code: string;
  status: OnlineRoomStatus;
  players: OnlinePlayer[];
  hostParticipates: boolean;
  targetPlayerCount: number;
  categories: Category[];
  categoriesPerRound: number;
  includeDifficultLetters: boolean;
  usedLetters: string[];
  usedCategoryIds: string[];
  currentRound: Round | null;
  history: RoundHistoryItem[];
  totalScores: Record<string, number>;
  createdAt: string;
  updatedAt: string;
  expiresAt: string;
}

export interface OnlineSession {
  role: OnlineRole;
  code: string;
  token: string;
  playerId?: string;
}

export interface OnlineCreateResponse {
  session: OnlineSession;
  room: OnlineRoomState;
}

export interface OnlineJoinResponse {
  session: OnlineSession;
  room: OnlineRoomState;
}

export interface OnlineStateResponse {
  role: OnlineRole;
  playerId?: string;
  room: OnlineRoomState;
}

export interface OnlineMutationResponse {
  room: OnlineRoomState;
}

export interface OnlineAnswerPatch {
  categoryId: string;
  value: string;
}

export interface OnlineRoundPayload {
  answers: Answer[];
}
