// Keyword-based matcher that powers questionnaire auto-fill from the reusable
// answer library — the same scoring the seed uses, shared with the UI.

export type LibraryEntry = {
  id: string;
  category: string;
  question: string;
  answer: string;
  keywords: string | null;
};

export function matchLibrary(question: string, entries: LibraryEntry[]) {
  const ql = question.toLowerCase();
  let best: { entry: LibraryEntry; score: number } | null = null;
  for (const e of entries) {
    const terms = (e.keywords ?? "").split(/\s+/).filter(Boolean);
    const score = terms.reduce((n, t) => (ql.includes(t) ? n + 1 : n), 0);
    if (score > 0 && (!best || score > best.score)) best = { entry: e, score };
  }
  return best;
}
