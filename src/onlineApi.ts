import type {
  OnlineAnswerPatch,
  OnlineCreateResponse,
  OnlineJoinResponse,
  OnlineMutationResponse,
  OnlineSession,
  OnlineStateResponse,
} from "./onlineTypes";

const API_BASE = "/api/game";
const CONFLICT_MESSAGE =
  "La sala cambió mientras realizabas la acción. Intenta de nuevo.";

export class OnlineApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "OnlineApiError";
    this.status = status;
  }
}

const requestGame = async <T,>(action: string, payload: unknown): Promise<T> => {
  const response = await fetch(`${API_BASE}/${action}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  });

  const data = (await response.json().catch(() => null)) as
    | { error?: string }
    | T
    | null;

  const errorMessage =
    data && typeof data === "object" && "error" in data ? data.error : undefined;

  if (!response.ok) {
    throw new OnlineApiError(
      errorMessage
        ? String(errorMessage)
        : response.status === 409
          ? CONFLICT_MESSAGE
          : "No se pudo completar la acción.",
      response.status,
    );
  }

  return data as T;
};

export const createOnlineRoom = (
  hostName: string,
  categoriesPerRound: number,
  targetPlayerCount: number,
  includeDifficultLetters: boolean,
  categoryIds: string[],
  customCategoryNames: string[],
  hostParticipates: boolean,
) =>
  requestGame<OnlineCreateResponse>("create", {
    hostName,
    categoriesPerRound,
    targetPlayerCount,
    includeDifficultLetters,
    categoryIds,
    customCategoryNames,
    hostParticipates,
  });

export const joinOnlineRoom = (code: string, name: string) =>
  requestGame<OnlineJoinResponse>("join", {
    code,
    name,
  });

export const getOnlineState = (session: OnlineSession) =>
  requestGame<OnlineStateResponse>("state", session);

export const startOnlineRound = (session: OnlineSession) =>
  requestGame<OnlineMutationResponse>("start", session);

export const submitOnlineAnswers = (
  session: OnlineSession,
  answers: OnlineAnswerPatch[],
) =>
  requestGame<OnlineMutationResponse>("answer", {
    ...session,
    answers,
  });

export const stopOnlineRound = (session: OnlineSession) =>
  requestGame<OnlineMutationResponse>("stop", session);

export const setOnlineScore = (
  session: OnlineSession,
  score: { playerId: string; categoryId: string; points: 0 | 50 | 100 },
) =>
  requestGame<OnlineMutationResponse>("score", {
    ...session,
    score,
  });

export const saveOnlineRound = (session: OnlineSession) =>
  requestGame<OnlineMutationResponse>("save-round", session);

export const nextOnlineRound = (session: OnlineSession) =>
  requestGame<OnlineMutationResponse>("next-round", session);

export const leaveOnlineRoom = (session: OnlineSession) =>
  requestGame<OnlineMutationResponse>("leave", session);

export const finishOnlineRoom = (session: OnlineSession) =>
  requestGame<{ deleted: true }>("finish", session);
