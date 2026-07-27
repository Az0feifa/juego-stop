import { getStore } from "@netlify/blobs";
import type { Config, Context } from "@netlify/functions";
import { createHash, randomBytes, randomInt } from "node:crypto";
import {
  clamp,
  ONLINE_CATEGORY_BANK,
  getAvailableLetters,
  normalizeName,
  pickRandomLetter,
  shuffle,
} from "../../src/gameData";
import {
  MAX_TOTAL_CATEGORIES,
  parseCustomCategoryNames,
} from "../../src/customCategories";
import type {
  Answer,
  Category,
  Round,
  RoundHistoryItem,
  Score,
} from "../../src/types";
import type {
  OnlinePlayer,
  OnlineRoomState,
  OnlineRoomStatus,
  OnlineStateResponse,
} from "../../src/onlineTypes";

interface StoredPlayer extends OnlinePlayer {
  tokenHash: string;
}

interface StoredRoom extends Omit<OnlineRoomState, "players"> {
  hostName: string;
  hostTokenHash: string;
  players: StoredPlayer[];
}

interface AuthResult {
  role: "host" | "player";
  player?: StoredPlayer;
}

const ROOM_MAX_AGE_MS = 2 * 60 * 60 * 1000;
const ROOM_IDLE_MS = 30 * 60 * 1000;
const ROUND_DURATION_MS = 60 * 1000;
const MAX_PLAYERS = 24;
const MAX_NAME_LENGTH = 28;
const MAX_ANSWER_LENGTH = 80;
const MAX_CATEGORIES_PER_ROUND = 10;
const CODE_PATTERN = /^\d{6}$/;
const TOKEN_PATTERN = /^[a-f0-9]{64}$/;
const getRoomStore = () => getStore({ name: "stop-online-rooms", consistency: "strong" });

export const config: Config = {
  path: "/api/game/:action",
  method: ["POST", "OPTIONS"],
};

export default async (request: Request, context: Context) => {
  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204 });
  }

  if (request.method !== "POST") {
    return json({ error: "Método no permitido." }, 405);
  }

  const action = context.params.action ?? "";

  try {
    const body = await readBody(request);

    switch (action) {
      case "create":
        return json(await createRoom(body));
      case "join":
        return json(await joinRoom(body));
      case "state":
        return json(await getRoomState(body));
      case "start":
        return json(await hostAction(body, startRound));
      case "answer":
        return json(await playerAction(body, updateAnswers));
      case "stop":
        return json(await stopRoom(body));
      case "score":
        return json(await hostAction(body, updateScore));
      case "save-round":
        return json(await hostAction(body, saveRound));
      case "next-round":
        return json(await hostAction(body, nextRound));
      case "leave":
        return json(await leaveRoom(body));
      case "finish":
        return json(await finishRoom(body));
      default:
        return json({ error: "Acción no encontrada." }, 404);
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : "Error inesperado.";
    const status = message === "No autorizado." ? 401 : message.includes("no existe") ? 404 : 400;
    return json({ error: message }, status);
  }
};

const json = (payload: unknown, status = 200) =>
  Response.json(payload, {
    status,
    headers: {
      "Cache-Control": "no-store",
    },
  });

const readBody = async (request: Request) => {
  const contentLength = Number(request.headers.get("content-length") ?? 0);

  if (contentLength > 32_000) {
    throw new Error("La solicitud es demasiado grande.");
  }

  const rawBody = await request.text();

  if (rawBody.length > 32_000) {
    throw new Error("La solicitud es demasiado grande.");
  }

  if (!rawBody.trim()) {
    return {};
  }

  try {
    return JSON.parse(rawBody) as Record<string, unknown>;
  } catch {
    throw new Error("JSON inválido.");
  }
};

const roomKey = (code: string) => `room-${code}`;

const token = () => randomBytes(32).toString("hex");

const hashToken = (value: string) => createHash("sha256").update(value).digest("hex");

const nowIso = () => new Date().toISOString();

const expiresAt = () => new Date(Date.now() + ROOM_MAX_AGE_MS).toISOString();

const cleanName = (value: unknown, fallback: string) => {
  const name = normalizeName(String(value ?? "")).slice(0, MAX_NAME_LENGTH);
  return name || fallback;
};

const cleanSelectedCategories = (value: unknown) => {
  const requestedIds = Array.isArray(value)
    ? value.map((categoryId) => String(categoryId))
    : ONLINE_CATEGORY_BANK.map((category) => category.id);
  const requestedIdSet = new Set(requestedIds);
  const selectedCategories = ONLINE_CATEGORY_BANK.filter((category) =>
    requestedIdSet.has(category.id),
  );

  return selectedCategories;
};

const cleanCustomCategories = (value: unknown): Category[] => {
  const rawNames = Array.isArray(value)
    ? value.map((name) => String(name)).join("\n")
    : "";
  const names = parseCustomCategoryNames(
    rawNames,
    ONLINE_CATEGORY_BANK.map((category) => category.name),
  );

  return names.map((name) => ({
    id: `custom-${randomBytes(8).toString("hex")}`,
    name,
  }));
};

const cleanCode = (value: unknown) => {
  const code = String(value ?? "").replace(/\D/g, "").slice(0, 6);

  if (!CODE_PATTERN.test(code)) {
    throw new Error("Código inválido.");
  }

  return code;
};

const cleanToken = (value: unknown) => {
  const authToken = String(value ?? "");

  if (!TOKEN_PATTERN.test(authToken)) {
    throw new Error("No autorizado.");
  }

  return authToken;
};

const readRoom = async (code: string) => {
  const store = getRoomStore();
  const room = await store.get(roomKey(code), { type: "json" });

  if (!room) {
    throw new Error("La sala no existe o ya terminó.");
  }

  const storedRoom = room as StoredRoom;

  if (isExpired(storedRoom)) {
    await store.delete(roomKey(code));
    throw new Error("La sala no existe o ya terminó.");
  }

  return storedRoom;
};

const writeRoom = async (room: StoredRoom) => {
  const store = getRoomStore();
  const nextRoom = {
    ...room,
    updatedAt: nowIso(),
    expiresAt: expiresAt(),
  };
  await store.setJSON(roomKey(nextRoom.code), nextRoom);
  return nextRoom;
};

const isExpired = (room: StoredRoom) => {
  const updatedAt = new Date(room.updatedAt).getTime();
  const expires = new Date(room.expiresAt).getTime();
  return Date.now() - updatedAt > ROOM_IDLE_MS || Date.now() > expires;
};

const getRoundStartTime = (room: StoredRoom) =>
  new Date(room.currentRound?.startedAt ?? room.updatedAt).getTime();

const shouldAutoStopRound = (room: StoredRoom) =>
  room.status === "round" &&
  Boolean(room.currentRound) &&
  Date.now() - getRoundStartTime(room) >= ROUND_DURATION_MS;

const autoStopRound = (room: StoredRoom): StoredRoom => {
  if (!shouldAutoStopRound(room) || !room.currentRound) {
    return room;
  }

  return {
    ...room,
    status: "review" as OnlineRoomStatus,
    currentRound: {
      ...room.currentRound,
      stoppedByPlayerId: room.currentRound.stoppedByPlayerId,
    },
  };
};

const sanitizeRoom = (room: StoredRoom, auth: AuthResult): OnlineRoomState => {
  const isHost = auth.role === "host";
  const playerId = auth.player?.id;
  const canSeeAllAnswers = isHost || room.status !== "round";

  return {
    ...room,
    players: room.players.map(({ tokenHash: _tokenHash, ...player }) => player),
    currentRound: room.currentRound
      ? {
          ...room.currentRound,
          answers: canSeeAllAnswers
            ? room.currentRound.answers
            : room.currentRound.answers.filter((answer) => answer.playerId === playerId),
        }
      : null,
  };
};

const authenticate = (room: StoredRoom, rawToken: unknown): AuthResult => {
  const authToken = cleanToken(rawToken);
  const tokenHash = hashToken(authToken);

  if (tokenHash === room.hostTokenHash) {
    const hostPlayer = room.players.find(
      (candidate) => candidate.active && candidate.tokenHash === tokenHash,
    );
    return { role: "host", player: hostPlayer };
  }

  const player = room.players.find(
    (candidate) => candidate.active && candidate.tokenHash === tokenHash,
  );

  if (!player) {
    throw new Error("No autorizado.");
  }

  return { role: "player", player };
};

const touchAuth = (room: StoredRoom, auth: AuthResult) => {
  if (auth.player) {
    auth.player.lastSeenAt = nowIso();
  }
};

const createRoom = async (body: Record<string, unknown>) => {
  await cleanupExpiredRooms();
  const store = getRoomStore();

  const hostToken = token();
  const hostName = cleanName(body.hostName, "Anfitrión");
  const categoriesPerRound = clamp(
    Number(body.categoriesPerRound ?? 7),
    1,
    MAX_CATEGORIES_PER_ROUND,
  );
  const targetPlayerCount = clamp(Number(body.targetPlayerCount ?? 4), 2, MAX_PLAYERS);
  const includeDifficultLetters = Boolean(body.includeDifficultLetters);
  const hostParticipates = body.hostParticipates !== false;
  const selectedCategories = [
    ...cleanSelectedCategories(body.categoryIds),
    ...cleanCustomCategories(body.customCategoryNames),
  ].slice(0, MAX_TOTAL_CATEGORIES);

  if (selectedCategories.length === 0) {
    throw new Error("Selecciona al menos una categoría.");
  }

  for (let attempt = 0; attempt < 40; attempt += 1) {
    const code = String(randomInt(100000, 1000000));
    const existingRoom = await store.get(roomKey(code), { type: "json" });

    if (existingRoom) {
      continue;
    }

    const createdAt = nowIso();
    const hostPlayer: StoredPlayer = {
      id: `player-${randomBytes(8).toString("hex")}`,
      name: hostName,
      tokenHash: hashToken(hostToken),
      active: true,
      joinedAt: createdAt,
      lastSeenAt: createdAt,
    };
    const room: StoredRoom = {
      code,
      hostName,
      hostTokenHash: hashToken(hostToken),
      status: "lobby",
      players: hostParticipates ? [hostPlayer] : [],
      hostParticipates,
      targetPlayerCount,
      categories: selectedCategories,
      categoriesPerRound: clamp(categoriesPerRound, 1, selectedCategories.length),
      includeDifficultLetters,
      usedLetters: [],
      usedCategoryIds: [],
      currentRound: null,
      history: [],
      totalScores: {},
      createdAt,
      updatedAt: createdAt,
      expiresAt: expiresAt(),
    };

    await store.setJSON(roomKey(code), room);

    return {
      session: {
        role: "host",
        code,
        token: hostToken,
        playerId: hostParticipates ? hostPlayer.id : undefined,
      },
      room: sanitizeRoom(room, {
        role: "host",
        player: hostParticipates ? hostPlayer : undefined,
      }),
    };
  }

  throw new Error("No se pudo crear un código disponible.");
};

const joinRoom = async (body: Record<string, unknown>) => {
  const code = cleanCode(body.code);
  const room = await readRoom(code);

  if (room.status !== "lobby") {
    throw new Error("La partida ya comenzó.");
  }

  const activePlayers = room.players.filter((player) => player.active);

  if (activePlayers.length >= room.targetPlayerCount || activePlayers.length >= MAX_PLAYERS) {
    throw new Error("La sala está llena.");
  }

  const playerName = cleanName(body.name, `Jugador ${activePlayers.length + 1}`);
  const duplicatedName = activePlayers.some(
    (player) => normalizeName(player.name).toLowerCase() === playerName.toLowerCase(),
  );

  if (duplicatedName) {
    throw new Error("Ese nombre ya está en la sala.");
  }

  const playerToken = token();
  const player: StoredPlayer = {
    id: `player-${randomBytes(8).toString("hex")}`,
    name: playerName,
    tokenHash: hashToken(playerToken),
    active: true,
    joinedAt: nowIso(),
    lastSeenAt: nowIso(),
  };

  const nextRoom = await writeRoom({
    ...room,
    players: [...room.players, player],
  });

  return {
    session: { role: "player", code, token: playerToken, playerId: player.id },
    room: sanitizeRoom(nextRoom, { role: "player", player }),
  };
};

const getRoomState = async (body: Record<string, unknown>): Promise<OnlineStateResponse> => {
  const code = cleanCode(body.code);
  const room = await readRoom(code);
  const auth = authenticate(room, body.token);
  const nextRoom = autoStopRound(room);
  const resolvedRoom = nextRoom === room ? room : await writeRoom(nextRoom);

  return {
    role: auth.role,
    playerId: auth.player?.id,
    room: sanitizeRoom(resolvedRoom, auth),
  };
};

const hostAction = async (
  body: Record<string, unknown>,
  mutator: (room: StoredRoom, body: Record<string, unknown>) => StoredRoom | Promise<StoredRoom>,
) => {
  const code = cleanCode(body.code);
  const room = autoStopRound(await readRoom(code));
  const auth = authenticate(room, body.token);

  if (auth.role !== "host") {
    throw new Error("No autorizado.");
  }

  const nextRoom = await writeRoom(await mutator(room, body));
  return { room: sanitizeRoom(nextRoom, auth) };
};

const playerAction = async (
  body: Record<string, unknown>,
  mutator: (
    room: StoredRoom,
    player: StoredPlayer,
    body: Record<string, unknown>,
  ) => StoredRoom | Promise<StoredRoom>,
) => {
  const code = cleanCode(body.code);
  const room = autoStopRound(await readRoom(code));
  const auth = authenticate(room, body.token);

  if (!auth.player) {
    throw new Error("No autorizado.");
  }

  touchAuth(room, auth);
  const nextRoom = await writeRoom(await mutator(room, auth.player, body));
  return { room: sanitizeRoom(nextRoom, auth) };
};

const startRound = (room: StoredRoom) => {
  const activePlayerCount = room.players.filter((player) => player.active).length;

  if (activePlayerCount < room.targetPlayerCount) {
    throw new Error(`Faltan jugadores: ${activePlayerCount}/${room.targetPlayerCount}.`);
  }

  const { round, usedLetters, usedCategoryIds } = makeRound(room, 1, [], []);

  return {
    ...room,
    status: "round" as OnlineRoomStatus,
    usedLetters,
    usedCategoryIds,
    currentRound: round,
    history: [],
    totalScores: {},
  };
};

const updateAnswers = (
  room: StoredRoom,
  player: StoredPlayer,
  body: Record<string, unknown>,
) => {
  if (room.status !== "round" || !room.currentRound) {
    throw new Error("La ronda no está activa.");
  }

  const incomingAnswers = Array.isArray(body.answers) ? body.answers : [];
  const allowedCategories = new Set(room.currentRound.categoryIds);
  const nextAnswers = [...room.currentRound.answers];

  incomingAnswers.forEach((answer) => {
    const categoryId = String((answer as { categoryId?: unknown }).categoryId ?? "");

    if (!allowedCategories.has(categoryId)) {
      return;
    }

    const value = normalizeName(String((answer as { value?: unknown }).value ?? "")).slice(
      0,
      MAX_ANSWER_LENGTH,
    );
    const existingIndex = nextAnswers.findIndex(
      (candidate) =>
        candidate.playerId === player.id && candidate.categoryId === categoryId,
    );

    if (existingIndex >= 0) {
      nextAnswers[existingIndex] = { playerId: player.id, categoryId, value };
    } else {
      nextAnswers.push({ playerId: player.id, categoryId, value });
    }
  });

  return {
    ...room,
    currentRound: {
      ...room.currentRound,
      answers: nextAnswers,
    },
  };
};

const stopRound = (room: StoredRoom, player: StoredPlayer) => {
  if (room.status !== "round" || !room.currentRound) {
    throw new Error("La ronda no está activa.");
  }

  return {
    ...room,
    status: "review" as OnlineRoomStatus,
    currentRound: {
      ...room.currentRound,
      stoppedByPlayerId: room.currentRound.stoppedByPlayerId ?? player.id,
    },
  };
};

const stopRoom = async (body: Record<string, unknown>) => {
  const code = cleanCode(body.code);
  const room = autoStopRound(await readRoom(code));
  const auth = authenticate(room, body.token);

  if (room.status === "review" && room.currentRound) {
    const nextRoom = await writeRoom(room);
    return { room: sanitizeRoom(nextRoom, auth) };
  }

  if (auth.player) {
    touchAuth(room, auth);
    const nextRoom = await writeRoom(stopRound(room, auth.player));
    return { room: sanitizeRoom(nextRoom, auth) };
  }

  if (auth.role !== "host") {
    throw new Error("No autorizado.");
  }

  if (room.status !== "round" || !room.currentRound) {
    throw new Error("La ronda no está activa.");
  }

  const nextRoom = await writeRoom({
    ...room,
    status: "review" as OnlineRoomStatus,
    currentRound: {
      ...room.currentRound,
      stoppedByPlayerId: room.currentRound.stoppedByPlayerId,
    },
  });
  return { room: sanitizeRoom(nextRoom, auth) };
};

const updateScore = (room: StoredRoom, body: Record<string, unknown>) => {
  if (room.status !== "review" || !room.currentRound) {
    throw new Error("La ronda no está en revisión.");
  }

  const score = body.score as Partial<Score> | undefined;
  const playerId = String(score?.playerId ?? "");
  const categoryId = String(score?.categoryId ?? "");
  const points = Number(score?.points);

  if (![0, 50, 100].includes(points)) {
    throw new Error("Puntuación inválida.");
  }

  if (!room.players.some((player) => player.id === playerId && player.active)) {
    throw new Error("Jugador inválido.");
  }

  if (!room.currentRound.categoryIds.includes(categoryId)) {
    throw new Error("Categoría inválida.");
  }

  return {
    ...room,
    currentRound: {
      ...room.currentRound,
      scores: upsertScore(room.currentRound.scores, {
        playerId,
        categoryId,
        points: points as Score["points"],
      }),
    },
  };
};

const saveRound = (room: StoredRoom) => {
  if (!room.currentRound) {
    throw new Error("No hay ronda activa.");
  }

  return {
    ...saveRoundIntoRoom(room),
    status: "scoreboard" as OnlineRoomStatus,
  };
};

const nextRound = (room: StoredRoom) => {
  const savedRoom = room.currentRound ? saveRoundIntoRoom(room) : room;
  const { round, usedLetters, usedCategoryIds } = makeRound(
    savedRoom,
    savedRoom.history.length + 1,
    savedRoom.usedLetters,
    savedRoom.usedCategoryIds,
  );

  return {
    ...savedRoom,
    status: "round" as OnlineRoomStatus,
    usedLetters,
    usedCategoryIds,
    currentRound: round,
  };
};

const leaveRoom = async (body: Record<string, unknown>) => {
  const code = cleanCode(body.code);
  const room = await readRoom(code);
  const auth = authenticate(room, body.token);
  const store = getRoomStore();

  if (auth.role === "host") {
    await store.delete(roomKey(code));
    return { deleted: true };
  }

  const players = room.players.map((player) =>
    player.id === auth.player?.id ? { ...player, active: false, lastSeenAt: nowIso() } : player,
  );

  if (!players.some((player) => player.active)) {
    await store.delete(roomKey(code));
    return { deleted: true };
  }

  const nextRoom = await writeRoom({ ...room, players });
  return { room: sanitizeRoom(nextRoom, auth) };
};

const finishRoom = async (body: Record<string, unknown>) => {
  const code = cleanCode(body.code);
  const room = await readRoom(code);
  const auth = authenticate(room, body.token);

  if (auth.role !== "host") {
    throw new Error("No autorizado.");
  }

  const store = getRoomStore();
  await store.delete(roomKey(code));
  return { deleted: true };
};

const makeRound = (
  room: StoredRoom,
  roundNumber: number,
  previousLetters: string[],
  previousCategoryIds: string[],
) => {
  const letter = pickRandomLetter(previousLetters, room.includeDifficultLetters);
  const availableBeforePick = getAvailableLetters(previousLetters, room.includeDifficultLetters);
  const usedLetters =
    availableBeforePick.length === 1 && availableBeforePick[0] === letter
      ? [letter]
      : [...previousLetters.filter((used) => used !== letter), letter];
  const categorySelection = pickRoundCategories(
    room.categories,
    room.categoriesPerRound,
    previousCategoryIds,
  );
  const roundCategories = room.categories.filter((category) =>
    categorySelection.categoryIds.includes(category.id),
  );

  return {
    usedLetters,
    usedCategoryIds: categorySelection.usedCategoryIds,
    round: {
      id: `round-${randomBytes(8).toString("hex")}`,
      number: roundNumber,
      letter,
      startedAt: nowIso(),
      categoryIds: categorySelection.categoryIds,
      answers: createBlankAnswers(room.players, roundCategories),
      scores: createBlankScores(room.players, roundCategories),
      saved: false,
    } satisfies Round,
  };
};

const pickRoundCategories = (
  categories: Category[],
  categoriesPerRound: number,
  usedCategoryIds: string[],
) => {
  const categoryIds = categories.map((category) => category.id);
  const count = clamp(categoriesPerRound, 1, Math.max(categoryIds.length, 1));

  if (categoryIds.length <= count) {
    return { categoryIds, usedCategoryIds: categoryIds };
  }

  const unusedIds = categoryIds.filter((categoryId) => !usedCategoryIds.includes(categoryId));

  if (unusedIds.length >= count) {
    const selectedIds = shuffle(unusedIds).slice(0, count);
    return { categoryIds: selectedIds, usedCategoryIds: [...usedCategoryIds, ...selectedIds] };
  }

  const refillIds = categoryIds.filter((categoryId) => !unusedIds.includes(categoryId));
  const selectedIds = [
    ...unusedIds,
    ...shuffle(refillIds).slice(0, count - unusedIds.length),
  ];

  return { categoryIds: selectedIds, usedCategoryIds: selectedIds };
};

const createBlankAnswers = (players: OnlinePlayer[], categories: Category[]): Answer[] =>
  players.flatMap((player) =>
    categories.map((category) => ({
      playerId: player.id,
      categoryId: category.id,
      value: "",
    })),
  );

const createBlankScores = (players: OnlinePlayer[], categories: Category[]): Score[] =>
  players.flatMap((player) =>
    categories.map((category) => ({
      playerId: player.id,
      categoryId: category.id,
      points: 0,
    })),
  );

const upsertScore = (scores: Score[], nextScore: Score) => {
  const existingIndex = scores.findIndex(
    (score) =>
      score.playerId === nextScore.playerId && score.categoryId === nextScore.categoryId,
  );

  if (existingIndex === -1) {
    return [...scores, nextScore];
  }

  return scores.map((score, index) => (index === existingIndex ? nextScore : score));
};

const saveRoundIntoRoom = (room: StoredRoom) => {
  if (!room.currentRound || room.currentRound.saved) {
    return room;
  }

  const pointsByPlayerId = room.players.reduce<Record<string, number>>((totals, player) => {
    totals[player.id] = room.currentRound!.scores
      .filter((score) => score.playerId === player.id)
      .reduce((total, score) => total + score.points, 0);
    return totals;
  }, {});
  const highestScore = Math.max(0, ...Object.values(pointsByPlayerId));
  const winnerPlayerIds =
    highestScore === 0
      ? []
      : room.players
          .filter((player) => pointsByPlayerId[player.id] === highestScore)
          .map((player) => player.id);
  const categoryNames = room.currentRound.categoryIds
    .map((categoryId) => room.categories.find((category) => category.id === categoryId)?.name)
    .filter((name): name is string => Boolean(name));
  const historyItem: RoundHistoryItem = {
    id: room.currentRound.id,
    number: room.currentRound.number,
    letter: room.currentRound.letter,
    categoryNames,
    winnerPlayerIds,
    pointsByPlayerId,
  };
  const totalScores = { ...room.totalScores };

  Object.entries(pointsByPlayerId).forEach(([playerId, points]) => {
    totalScores[playerId] = (totalScores[playerId] ?? 0) + points;
  });

  return {
    ...room,
    currentRound: { ...room.currentRound, saved: true },
    history: [...room.history, historyItem],
    totalScores,
  };
};

const cleanupExpiredRooms = async () => {
  const store = getRoomStore();
  const { blobs } = await store.list({ prefix: "room-" });
  await Promise.all(
    blobs.map(async (blob) => {
      const room = await store.get(blob.key, { type: "json" });
      if (room && isExpired(room as StoredRoom)) {
        await store.delete(blob.key);
      }
    }),
  );
};
