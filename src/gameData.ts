import type { Category } from "./types";

export const DEFAULT_CATEGORIES: Category[] = [
  { id: "cat-nombre", name: "Nombre" },
  { id: "cat-apellido", name: "Apellido" },
  { id: "cat-animal", name: "Animal" },
  { id: "cat-ciudad-pais", name: "Ciudad o País" },
  { id: "cat-comida", name: "Comida" },
  { id: "cat-color", name: "Color" },
  { id: "cat-cosa", name: "Cosa" },
];

export const ONLINE_CATEGORY_BANK: Category[] = [
  ...DEFAULT_CATEGORIES,
  { id: "cat-profesion", name: "Profesión" },
  { id: "cat-pelicula", name: "Película o Serie" },
  { id: "cat-marca", name: "Marca" },
  { id: "cat-deporte", name: "Deporte" },
  { id: "cat-flor-planta", name: "Flor o Planta" },
  { id: "cat-cancion", name: "Canción" },
  { id: "cat-famoso", name: "Famoso" },
  { id: "cat-app", name: "App o web" },
  { id: "cat-videojuego", name: "Videojuego" },
  { id: "cat-lugar", name: "Lugar turístico" },
  { id: "cat-personaje", name: "Personaje" },
  { id: "cat-oficio", name: "Oficio" },
  { id: "cat-objeto-casa", name: "Objeto de casa" },
  { id: "cat-bebida", name: "Bebida" },
];

export const SPANISH_LETTERS = [
  "A",
  "B",
  "C",
  "D",
  "E",
  "F",
  "G",
  "H",
  "I",
  "J",
  "K",
  "L",
  "M",
  "N",
  "Ñ",
  "O",
  "P",
  "Q",
  "R",
  "S",
  "T",
  "U",
  "V",
  "W",
  "X",
  "Y",
  "Z",
];

export const DIFFICULT_LETTERS = new Set(["K", "W", "X"]);

export const normalizeName = (value: string) => value.trim().replace(/\s+/g, " ");

export const clamp = (value: number, min: number, max: number) =>
  Math.min(Math.max(value, min), max);

export const getAvailableLetters = (
  usedLetters: string[],
  includeDifficultLetters: boolean,
) => {
  const allowedLetters = SPANISH_LETTERS.filter(
    (letter) => includeDifficultLetters || !DIFFICULT_LETTERS.has(letter),
  );
  const remaining = allowedLetters.filter((letter) => !usedLetters.includes(letter));
  return remaining.length > 0 ? remaining : allowedLetters;
};

export const pickRandomLetter = (
  usedLetters: string[],
  includeDifficultLetters: boolean,
) => {
  const letters = getAvailableLetters(usedLetters, includeDifficultLetters);
  return letters[Math.floor(Math.random() * letters.length)];
};

export const shuffle = <T,>(items: T[]) => {
  const nextItems = [...items];

  for (let index = nextItems.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(Math.random() * (index + 1));
    [nextItems[index], nextItems[swapIndex]] = [nextItems[swapIndex], nextItems[index]];
  }

  return nextItems;
};
