import assert from "node:assert/strict";
import { answersToDraft } from "../src/answerDrafts.ts";

const submittedAnswers = [
  { categoryId: "cat-nombre", value: "Roberto" },
  { categoryId: "cat-animal", value: "Ratón" },
  { categoryId: "cat-color", value: "" },
];

assert.deepEqual(answersToDraft(submittedAnswers), {
  "cat-nombre": "Roberto",
  "cat-animal": "Ratón",
  "cat-color": "",
});

console.log("answerDrafts tests passed");
