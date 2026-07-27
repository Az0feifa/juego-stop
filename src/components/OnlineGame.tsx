import { useEffect, useMemo, useRef, useState } from "react";
import {
  createOnlineRoom,
  finishOnlineRoom,
  getOnlineState,
  joinOnlineRoom,
  leaveOnlineRoom,
  nextOnlineRound,
  saveOnlineRound,
  setOnlineScore,
  startOnlineRound,
  stopOnlineRound,
  submitOnlineAnswers,
  OnlineApiError,
} from "../onlineApi";
import { DEFAULT_CATEGORIES, ONLINE_CATEGORY_BANK } from "../gameData";
import { answersToDraft } from "../answerDrafts";
import {
  MAX_CUSTOM_CATEGORIES,
  MAX_TOTAL_CATEGORIES,
  parseCustomCategoryNames,
} from "../customCategories";
import type { OnlineRoomState, OnlineSession } from "../onlineTypes";
import type { Category, Score } from "../types";

const SESSION_KEY = "stop-online-session-v1";
const ROUND_DURATION_MS = 60 * 1000;

interface OnlineGameProps {
  onBackHome: () => void;
}

export default function OnlineGame({ onBackHome }: OnlineGameProps) {
  const [session, setSession] = useState<OnlineSession | null>(() => loadSession());
  const [room, setRoom] = useState<OnlineRoomState | null>(null);
  const [hostName, setHostName] = useState("Anfitrión");
  const [playerName, setPlayerName] = useState("");
  const [joinCode, setJoinCode] = useState("");
  const [targetPlayerCount, setTargetPlayerCount] = useState(4);
  const [categoriesPerRound, setCategoriesPerRound] = useState(7);
  const [selectedCategoryIds, setSelectedCategoryIds] = useState(
    DEFAULT_CATEGORIES.map((category) => category.id),
  );
  const [customCategoryInput, setCustomCategoryInput] = useState("");
  const [hostParticipates, setHostParticipates] = useState(true);
  const [includeDifficultLetters, setIncludeDifficultLetters] = useState(false);
  const [draftAnswers, setDraftAnswers] = useState<Record<string, string>>({});
  const [message, setMessage] = useState("");
  const [isBusy, setIsBusy] = useState(false);
  const [isScoring, setIsScoring] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const actionVersionRef = useRef(0);
  const autoStoppedRoundRef = useRef<string | null>(null);
  const pendingScoreCountRef = useRef(0);
  const scoreQueueRef = useRef<Promise<void>>(Promise.resolve());

  useEffect(() => {
    if (!session) {
      window.localStorage.removeItem(SESSION_KEY);
      return;
    }

    window.localStorage.setItem(SESSION_KEY, JSON.stringify(session));
  }, [session]);

  useEffect(() => {
    if (!session) {
      return;
    }

    let isMounted = true;

    const sync = async () => {
      const actionVersion = actionVersionRef.current;

      try {
        const response = await getOnlineState(session);
        if (isMounted && actionVersion === actionVersionRef.current) {
          setRoom(response.room);
          setMessage("");
        }
      } catch (error) {
        if (isMounted && actionVersion === actionVersionRef.current) {
          const apiError = error as OnlineApiError;
          setMessage(apiError.message || "La sala ya no está disponible.");
          setSession(null);
          setRoom(null);
        }
      }
    };

    void sync();
    const intervalId = window.setInterval(sync, 1500);

    return () => {
      isMounted = false;
      window.clearInterval(intervalId);
    };
  }, [session]);

  useEffect(() => {
    const intervalId = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(intervalId);
  }, []);

  const currentPlayer = useMemo(
    () => room?.players.find((player) => player.id === session?.playerId),
    [room?.players, session?.playerId],
  );

  const customCategoryNames = useMemo(
    () =>
      parseCustomCategoryNames(
        customCategoryInput,
        ONLINE_CATEGORY_BANK.map((category) => category.name),
      ).slice(0, Math.max(0, MAX_TOTAL_CATEGORIES - selectedCategoryIds.length)),
    [customCategoryInput, selectedCategoryIds.length],
  );
  const selectedCategoryCount =
    selectedCategoryIds.length + customCategoryNames.length;

  const roundCategories = useMemo(() => {
    if (!room?.currentRound) {
      return [];
    }

    const categoryById = new Map(room.categories.map((category) => [category.id, category]));
    return room.currentRound.categoryIds
      .map((categoryId) => categoryById.get(categoryId))
      .filter((category): category is Category => Boolean(category));
  }, [room?.categories, room?.currentRound]);

  useEffect(() => {
    if (!room?.currentRound || !session?.playerId) {
      return;
    }

    const ownAnswers = room.currentRound.answers.filter(
      (answer) => answer.playerId === session.playerId,
    );
    setDraftAnswers(answersToDraft(ownAnswers));
  }, [room?.currentRound?.id, session?.playerId, session?.role]);

  useEffect(() => {
    if (!room) {
      return;
    }

    window.scrollTo({ top: 0, behavior: "smooth" });
  }, [room?.status, room?.currentRound?.id]);

  const roundStartedAt = room?.currentRound
    ? new Date(room.currentRound.startedAt ?? room.updatedAt).getTime()
    : null;
  const roundSecondsLeft =
    room?.status === "round" && roundStartedAt
      ? Math.max(0, Math.ceil((ROUND_DURATION_MS - (now - roundStartedAt)) / 1000))
      : 0;

  const runAction = async (action: () => Promise<void>) => {
    actionVersionRef.current += 1;
    setIsBusy(true);
    setMessage("");
    try {
      await action();
    } catch (error) {
      const apiError = error as OnlineApiError;
      setMessage(apiError.message || "No se pudo completar la acción.");
    } finally {
      setIsBusy(false);
      actionVersionRef.current += 1;
    }
  };

  const handleCreateRoom = () =>
    runAction(async () => {
      if (selectedCategoryCount === 0) {
        setMessage("Selecciona al menos una categoría.");
        return;
      }

      const response = await createOnlineRoom(
        hostName,
        Math.min(categoriesPerRound, selectedCategoryCount),
        targetPlayerCount,
        includeDifficultLetters,
        selectedCategoryIds,
        customCategoryNames,
        hostParticipates,
      );
      setSession(response.session);
      setRoom(response.room);
    });

  const handleJoinRoom = () =>
    runAction(async () => {
      const response = await joinOnlineRoom(joinCode, playerName);
      setSession(response.session);
      setRoom(response.room);
    });

  const handleStartRound = () =>
    session &&
    runAction(async () => {
      const response = await startOnlineRound(session);
      setRoom(response.room);
    });

  const handleSubmitAnswers = () =>
    session &&
    runAction(async () => {
      const submittedAnswers = roundCategories.map((category) => ({
        categoryId: category.id,
        value: draftAnswers[category.id] ?? "",
      }));
      const response = await submitOnlineAnswers(
        session,
        submittedAnswers,
      );
      setRoom(response.room);
      setDraftAnswers(answersToDraft(submittedAnswers));
      setMessage("Respuestas guardadas.");
    });

  const handleStopRound = () =>
    session &&
    runAction(async () => {
      if (currentPlayer) {
        await submitOnlineAnswers(
          session,
          roundCategories.map((category) => ({
            categoryId: category.id,
            value: draftAnswers[category.id] ?? "",
          })),
        );
      }
      const response = await stopOnlineRound(session);
      setRoom(response.room);
    });

  useEffect(() => {
    if (
      !session ||
      room?.status !== "round" ||
      !room.currentRound ||
      roundSecondsLeft > 0 ||
      autoStoppedRoundRef.current === room.currentRound.id
    ) {
      return;
    }

    autoStoppedRoundRef.current = room.currentRound.id;
    void handleStopRound();
  }, [room?.status, room?.currentRound?.id, roundSecondsLeft, session?.code]);

  const handleSetScore = (score: Score) => {
    if (!session) {
      return;
    }

    pendingScoreCountRef.current += 1;
    setIsScoring(true);

    scoreQueueRef.current = scoreQueueRef.current
      .catch(() => undefined)
      .then(async () => {
        actionVersionRef.current += 1;
        setMessage("");

        try {
          const response = await setOnlineScore(session, score);
          setRoom(response.room);
        } catch (error) {
          const apiError = error as OnlineApiError;
          setMessage(apiError.message || "No se pudo asignar el puntaje.");
        } finally {
          actionVersionRef.current += 1;
          pendingScoreCountRef.current -= 1;

          if (pendingScoreCountRef.current === 0) {
            setIsScoring(false);
          }
        }
      });
  };

  const handleSaveRound = () =>
    session &&
    runAction(async () => {
      const response = await saveOnlineRound(session);
      setRoom(response.room);
    });

  const handleNextRound = () =>
    session &&
    runAction(async () => {
      const response = await nextOnlineRound(session);
      setRoom(response.room);
    });

  const handleFinish = () =>
    session &&
    runAction(async () => {
      await finishOnlineRoom(session);
      setSession(null);
      setRoom(null);
      setMessage("La sala terminó y fue eliminada.");
    });

  const handleLeave = () =>
    session &&
    runAction(async () => {
      await leaveOnlineRoom(session);
      setSession(null);
      setRoom(null);
      setMessage("Saliste de la sala.");
    });

  const toggleCategory = (categoryId: string) => {
    setSelectedCategoryIds((current) =>
      current.includes(categoryId)
        ? current.filter((currentId) => currentId !== categoryId)
        : [...current, categoryId],
    );
  };

  const selectDefaultCategories = () => {
    setSelectedCategoryIds(DEFAULT_CATEGORIES.map((category) => category.id));
    setCategoriesPerRound((current) => Math.min(current, DEFAULT_CATEGORIES.length));
  };

  const selectAllCategories = () => {
    setSelectedCategoryIds(ONLINE_CATEGORY_BANK.map((category) => category.id));
  };

  const removeCustomCategory = (nameToRemove: string) => {
    setCustomCategoryInput(
      customCategoryNames
        .filter((name) => name !== nameToRemove)
        .join("\n"),
    );
  };

  if (!session || !room) {
    return (
      <main className="online-shell">
        <section className="online-hero">
          <button className="ghost-button online-back" type="button" onClick={onBackHome}>
            Inicio
          </button>
          <div className="online-hero-copy">
            <div className="brand-mark online">S</div>
            <h1>STOP Live</h1>
            <p>Crea una sala, comparte el código y juega en tiempo real.</p>
          </div>

          <div className="online-panels">
            <article className="online-panel pop-card">
              <span className="panel-number">01</span>
              <h2>Crear sala</h2>
              <label>
                Nombre del anfitrión
                <input
                  value={hostName}
                  maxLength={28}
                  onChange={(event) => setHostName(event.target.value)}
                />
              </label>
              <label>
                Cantidad de jugadores
                <input
                  type="number"
                  min={2}
                  max={24}
                  value={targetPlayerCount}
                  onChange={(event) => setTargetPlayerCount(Number(event.target.value))}
                />
              </label>
              <div className="host-mode-picker">
                <span>Rol del anfitrión</span>
                <label className="toggle-line">
                  <input
                    type="radio"
                    name="host-mode"
                    checked={hostParticipates}
                    onChange={() => setHostParticipates(true)}
                  />
                  Juez y jugador
                </label>
                <label className="toggle-line">
                  <input
                    type="radio"
                    name="host-mode"
                    checked={!hostParticipates}
                    onChange={() => setHostParticipates(false)}
                  />
                  Solo juez
                </label>
              </div>
              <label>
                Categorías por ronda
                <input
                  type="number"
                  min={1}
                  max={Math.min(10, Math.max(selectedCategoryCount, 1))}
                  value={categoriesPerRound}
                  onChange={(event) => setCategoriesPerRound(Number(event.target.value))}
                />
              </label>
              <div className="category-picker">
                <div className="category-picker-head">
                  <span>Categorías de la partida</span>
                  <strong>{selectedCategoryCount}</strong>
                </div>
                <div className="category-picker-actions">
                  <button className="ghost-button" type="button" onClick={selectDefaultCategories}>
                    Clásicas
                  </button>
                  <button className="ghost-button" type="button" onClick={selectAllCategories}>
                    Todas
                  </button>
                </div>
                <div className="category-pick-grid">
                  {ONLINE_CATEGORY_BANK.map((category) => (
                    <label className="category-check" key={category.id}>
                      <input
                        type="checkbox"
                        checked={selectedCategoryIds.includes(category.id)}
                        onChange={() => toggleCategory(category.id)}
                      />
                      {category.name}
                    </label>
                  ))}
                </div>
                <label className="custom-category-editor">
                  <span>Tus categorías</span>
                  <textarea
                    value={customCategoryInput}
                    rows={3}
                    maxLength={MAX_CUSTOM_CATEGORIES * 42}
                    onChange={(event) => setCustomCategoryInput(event.target.value)}
                    placeholder="Ej.: Superhéroe, canción, objeto de oficina"
                  />
                  <small>Sepáralas con comas o saltos de línea.</small>
                </label>
                {customCategoryNames.length > 0 && (
                  <div className="custom-category-list" aria-label="Categorías personalizadas">
                    {customCategoryNames.map((name) => (
                      <span key={name}>
                        {name}
                        <button
                          type="button"
                          onClick={() => removeCustomCategory(name)}
                          aria-label={`Eliminar ${name}`}
                          title={`Eliminar ${name}`}
                        >
                          ×
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>
              <label className="toggle-line">
                <input
                  type="checkbox"
                  checked={includeDifficultLetters}
                  onChange={(event) => setIncludeDifficultLetters(event.target.checked)}
                />
                Incluir K, W y X
              </label>
              <button className="primary-button oversized" type="button" onClick={handleCreateRoom} disabled={isBusy}>
                Crear código
              </button>
            </article>

            <article className="online-panel pop-card accent-card">
              <span className="panel-number">02</span>
              <h2>Unirse</h2>
              <label>
                Código de 6 dígitos
                <input
                  inputMode="numeric"
                  maxLength={6}
                  value={joinCode}
                  onChange={(event) => setJoinCode(event.target.value.replace(/\D/g, ""))}
                  placeholder="123456"
                />
              </label>
              <label>
                Tu nombre
                <input
                  maxLength={28}
                  value={playerName}
                  onChange={(event) => setPlayerName(event.target.value)}
                  placeholder="Nombre"
                />
              </label>
              <button className="secondary-button oversized" type="button" onClick={handleJoinRoom} disabled={isBusy}>
                Entrar
              </button>
            </article>
          </div>
          {message ? <p className="online-message">{message}</p> : null}
        </section>
      </main>
    );
  }

  const isHost = session.role === "host";

  return (
    <main className="online-shell">
      <header className="online-topbar">
        <div>
          <span className="eyebrow">Sala online</span>
          <h1>{room.status === "lobby" ? "Esperando jugadores" : `Ronda ${room.currentRound?.number ?? room.history.length}`}</h1>
        </div>
        <div className="online-code-chip">{room.code}</div>
      </header>

      {message ? <p className="online-message">{message}</p> : null}

      {room.status === "lobby" ? (
        <section className="online-lobby">
          <article className="game-code-card">
            <span>Código de partida</span>
            <strong>{room.code}</strong>
            <p>
              {room.players.filter((player) => player.active).length}/{room.targetPlayerCount} jugadores listos.
            </p>
          </article>
          <PlayerWall players={room.players} />
          <footer className="online-actions">
            {isHost ? (
              <>
                <button className="primary-button oversized" type="button" onClick={handleStartRound} disabled={isBusy || room.players.filter((player) => player.active).length < room.targetPlayerCount}>
                  Iniciar ronda
                </button>
                <button className="danger-button" type="button" onClick={handleFinish} disabled={isBusy}>
                  Cerrar sala
                </button>
              </>
            ) : (
              <button className="ghost-button" type="button" onClick={handleLeave} disabled={isBusy}>
                Salir
              </button>
            )}
          </footer>
        </section>
      ) : null}

      {room.status === "round" && room.currentRound ? (
        <section className="online-round-grid">
          <article className="online-letter-card">
            <span>Letra</span>
            <strong>{room.currentRound.letter}</strong>
            <p>{currentPlayer?.name ?? "Juez"}</p>
            <div className="round-timer" aria-label="Tiempo restante">
              <span>Tiempo</span>
              <strong>{roundSecondsLeft}s</strong>
            </div>
          </article>

          {currentPlayer ? (
            <article className="player-answer-board">
              <h2>Tus respuestas</h2>
              <div className="online-answer-grid">
                {roundCategories.map((category) => (
                  <label className="answer-tile" key={category.id}>
                    {category.name}
                    <input
                      value={draftAnswers[category.id] ?? ""}
                      onChange={(event) =>
                        setDraftAnswers((current) => ({
                          ...current,
                          [category.id]: event.target.value,
                        }))
                      }
                      placeholder="Respuesta"
                    />
                  </label>
                ))}
              </div>
              <div className="online-actions">
                <button className="secondary-button" type="button" onClick={handleSubmitAnswers} disabled={isBusy}>
                  Guardar
                </button>
                <button className="stop-button online-stop" type="button" onClick={handleStopRound} disabled={isBusy}>
                  STOP
                </button>
              </div>
            </article>
          ) : null}

          {isHost ? (
            <HostProgress
              room={room}
              categories={roundCategories}
              onFinish={handleFinish}
              onStopRound={!currentPlayer ? handleStopRound : undefined}
              isBusy={isBusy}
            />
          ) : null}
        </section>
      ) : null}

      {room.status === "review" && room.currentRound ? (
        <OnlineReview
          room={room}
          categories={roundCategories}
          isHost={isHost}
          onSetScore={handleSetScore}
          onSaveRound={handleSaveRound}
          onNextRound={handleNextRound}
          onFinish={handleFinish}
          isBusy={isBusy}
          isScoring={isScoring}
        />
      ) : null}

      {room.status === "scoreboard" ? (
        <OnlineScoreboard
          room={room}
          isHost={isHost}
          onNextRound={handleNextRound}
          onFinish={isHost ? handleFinish : handleLeave}
          isBusy={isBusy}
        />
      ) : null}
    </main>
  );
}

function PlayerWall({ players }: { players: OnlineRoomState["players"] }) {
  return (
    <article className="player-wall">
      <div className="section-heading">
        <div>
          <p className="eyebrow">Jugadores conectados</p>
      <h2>{players.filter((player) => player.active).length} en sala</h2>
        </div>
      </div>
      <div className="player-bubbles">
        {players.filter((player) => player.active).map((player) => (
          <span key={player.id}>{player.name}</span>
        ))}
      </div>
    </article>
  );
}

function HostProgress({
  room,
  categories,
  onFinish,
  onStopRound,
  isBusy,
}: {
  room: OnlineRoomState;
  categories: Category[];
  onFinish: () => void;
  onStopRound?: () => void;
  isBusy: boolean;
}) {
  const round = room.currentRound;

  if (!round) {
    return null;
  }

  return (
    <article className="host-progress">
      <h2>Progreso en vivo</h2>
      <div className="progress-list">
        {room.players.filter((player) => player.active).map((player) => {
          const completed = categories.filter((category) =>
            round.answers.some(
              (answer) =>
                answer.playerId === player.id &&
                answer.categoryId === category.id &&
                answer.value.trim(),
            ),
          ).length;
          return (
            <div className="progress-row" key={player.id}>
              <span>{player.name}</span>
              <div>
                <i style={{ width: `${(completed / Math.max(categories.length, 1)) * 100}%` }} />
              </div>
              <strong>
                {completed}/{categories.length}
              </strong>
            </div>
          );
        })}
      </div>
      <div className="online-actions">
        {onStopRound ? (
          <button className="stop-button online-stop" type="button" onClick={onStopRound} disabled={isBusy}>
            Revisar respuestas
          </button>
        ) : null}
        <button className="danger-button" type="button" onClick={onFinish} disabled={isBusy}>
          Cerrar y borrar sala
        </button>
      </div>
    </article>
  );
}

function OnlineReview({
  room,
  categories,
  isHost,
  onSetScore,
  onSaveRound,
  onNextRound,
  onFinish,
  isBusy,
  isScoring,
}: {
  room: OnlineRoomState;
  categories: Category[];
  isHost: boolean;
  onSetScore: (score: Score) => void;
  onSaveRound: () => void;
  onNextRound: () => void;
  onFinish: () => void;
  isBusy: boolean;
  isScoring: boolean;
}) {
  const round = room.currentRound;
  const stoppedBy = room.players.find((player) => player.id === round?.stoppedByPlayerId);

  if (!round) {
    return null;
  }

  return (
    <section className="online-review">
      <div className="stop-banner">
        <strong>{stoppedBy?.name ?? "El juez"}</strong> detuvo la ronda. El anfitrión asigna los puntos.
      </div>

      <div className="review-list">
        {room.players.filter((player) => player.active).map((player) => (
          <article className="review-player" key={player.id}>
            <div className="review-player-head">
              <h2>{player.name}</h2>
              <strong>
                {round.scores
                  .filter((score) => score.playerId === player.id)
                  .reduce((total, score) => total + score.points, 0)}{" "}
                pts
              </strong>
            </div>
            <div className="score-grid">
              {categories.map((category) => {
                const answer =
                  round.answers.find(
                    (candidate) =>
                      candidate.playerId === player.id &&
                      candidate.categoryId === category.id,
                  )?.value || "Sin respuesta";
                const currentScore =
                  round.scores.find(
                    (score) =>
                      score.playerId === player.id &&
                      score.categoryId === category.id,
                  )?.points ?? 0;

                return (
                  <div className="score-card" key={category.id}>
                    <div>
                      <span>{category.name}</span>
                      <p>{answer}</p>
                    </div>
                    {isHost ? (
                      <div className="quick-score">
                        {[100, 50, 0].map((points) => (
                          <button
                            className={currentScore === points ? "selected" : ""}
                            type="button"
                            key={points}
                            onClick={() =>
                              onSetScore({
                                playerId: player.id,
                                categoryId: category.id,
                                points: points as Score["points"],
                              })
                            }
                            disabled={isBusy}
                          >
                            {points}
                          </button>
                        ))}
                      </div>
                    ) : (
                      <strong className={`score-badge score-${currentScore}`}>
                        {currentScore}
                      </strong>
                    )}
                  </div>
                );
              })}
            </div>
          </article>
        ))}
      </div>

      {isHost ? (
          <footer className="online-actions floating-actions">
            <button className="secondary-button" type="button" onClick={onSaveRound} disabled={isBusy || isScoring}>
              Guardar marcador
            </button>
            <button className="primary-button" type="button" onClick={onNextRound} disabled={isBusy || isScoring}>
              Nueva ronda
            </button>
            <button className="danger-button" type="button" onClick={onFinish} disabled={isBusy || isScoring}>
              Terminar
            </button>
          </footer>
      ) : (
        <article className="waiting-card">
          <h2>Revisión en curso</h2>
          <p>El anfitrión está asignando los puntos.</p>
        </article>
      )}
    </section>
  );
}

function OnlineScoreboard({
  room,
  isHost,
  onNextRound,
  onFinish,
  isBusy,
}: {
  room: OnlineRoomState;
  isHost: boolean;
  onNextRound: () => void;
  onFinish: () => void;
  isBusy: boolean;
}) {
  const sortedPlayers = [...room.players]
    .filter((player) => player.active)
    .sort((a, b) => (room.totalScores[b.id] ?? 0) - (room.totalScores[a.id] ?? 0));

  return (
    <section className="online-scoreboard">
      <article className="leaderboard">
        {sortedPlayers.map((player, index) => (
          <div className="leader-row" key={player.id}>
            <span className="rank">#{index + 1}</span>
            <strong>{player.name}</strong>
            <span>{room.totalScores[player.id] ?? 0} pts</span>
          </div>
        ))}
      </article>
      <article className="history-panel">
        <div className="section-heading">
          <div>
            <p className="eyebrow">Historial</p>
            <h2>{room.history.length} rondas</h2>
          </div>
        </div>
        <div className="history-list">
          {[...room.history].reverse().map((item) => (
            <div className="history-item" key={item.id}>
              <div>
                <strong>
                  Ronda {item.number} · {item.letter}
                </strong>
              </div>
              <p className="history-categories">{item.categoryNames.join(" · ")}</p>
            </div>
          ))}
        </div>
      </article>
      <footer className="online-actions floating-actions">
        {isHost ? (
          <button className="primary-button" type="button" onClick={onNextRound} disabled={isBusy}>
            Nueva ronda
          </button>
        ) : null}
        <button className="danger-button" type="button" onClick={onFinish} disabled={isBusy}>
          {isHost ? "Terminar y borrar" : "Salir"}
        </button>
      </footer>
    </section>
  );
}

function loadSession(): OnlineSession | null {
  try {
    const rawSession = window.localStorage.getItem(SESSION_KEY);
    return rawSession ? (JSON.parse(rawSession) as OnlineSession) : null;
  } catch {
    return null;
  }
}
