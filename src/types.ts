export interface Player {
  id: string;
  name: string;
}

export interface Category {
  id: string;
  name: string;
}

export interface Answer {
  playerId: string;
  categoryId: string;
  value: string;
}

export interface Score {
  playerId: string;
  categoryId: string;
  points: 0 | 50 | 100;
}

export interface Round {
  id: string;
  number: number;
  letter: string;
  startedAt: string;
  categoryIds: string[];
  answers: Answer[];
  scores: Score[];
  stoppedByPlayerId?: string;
  saved: boolean;
}

export interface RoundHistoryItem {
  id: string;
  number: number;
  letter: string;
  categoryNames: string[];
  winnerPlayerIds: string[];
  pointsByPlayerId: Record<string, number>;
}
