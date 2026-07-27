interface DraftAnswer {
  categoryId: string;
  value: string;
}

export const answersToDraft = (answers: readonly DraftAnswer[]) =>
  Object.fromEntries(
    answers.map((answer) => [answer.categoryId, answer.value]),
  );
