import assert from "node:assert/strict";
import {
  MAX_CUSTOM_CATEGORIES,
  MAX_CUSTOM_CATEGORY_NAME_LENGTH,
  parseCustomCategoryNames,
} from "../src/customCategories.ts";

const parsed = parseCustomCategoryNames(
  "  Fruta tropical, Instrumento musical\nfruta   tropical\nÁrbol  ",
  ["Arbol"],
);

assert.deepEqual(parsed, ["Fruta tropical", "Instrumento musical"]);

const longName = "A".repeat(MAX_CUSTOM_CATEGORY_NAME_LENGTH + 8);
assert.equal(
  parseCustomCategoryNames(longName)[0]?.length,
  MAX_CUSTOM_CATEGORY_NAME_LENGTH,
);

const manyNames = Array.from(
  { length: MAX_CUSTOM_CATEGORIES + 5 },
  (_, index) => `Categoria ${index + 1}`,
).join(",");
assert.equal(parseCustomCategoryNames(manyNames).length, MAX_CUSTOM_CATEGORIES);

console.log("customCategories tests passed");
