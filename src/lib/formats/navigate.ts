import type { TocEntry } from "./types";

export function bookPercent(
  sizes: number[],
  chapter: number,
  word: number,
  wordCount: number,
): number {
  if (sizes.length === 0) return 0;
  const weights = sizes.map((size) => (Number.isFinite(size) && size > 0 ? size : 1));
  const total = weights.reduce((sum, size) => sum + size, 0);
  const index = Math.min(Math.max(0, Math.trunc(chapter)), weights.length - 1);
  let before = 0;
  for (let i = 0; i < index; i++) before += weights[i];
  const span = weights[index] ?? 1;
  const fraction =
    wordCount <= 1
      ? word > 0
        ? 1
        : 0
      : Math.min(1, Math.max(0, word / (wordCount - 1)));
  return Math.round(((before + span * fraction) / total) * 100);
}

/** The contents entry that matches the word currently on screen. */
export function activeTocIndex(
  toc: TocEntry[],
  chapter: number,
  word: number,
  anchors: Record<string, number>,
): number {
  let best = -1;
  let bestAt = -1;
  toc.forEach((entry, index) => {
    if (entry.chapter !== chapter) return;
    const at = entry.fragment ? (anchors[entry.fragment] ?? 0) : 0;
    if (word >= at && at >= bestAt) {
      best = index;
      bestAt = at;
    }
  });
  return best;
}
