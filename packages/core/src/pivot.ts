/**
 * The pivot is the letter closest to the middle of a word.
 * An even count has two equally central letters; the earlier one wins,
 * so the anchor never sits past the midpoint.
 * Surrounding punctuation stays on the word for display, but only letters
 * and numbers vote for which character is the pivot.
 * Indexes are Unicode code points, not UTF-16 units.
 */

const CORE = /^[\p{L}\p{N}]$/u;

export type PivotSplit = {
  index: number;
  before: string;
  pivot: string;
  after: string;
};

export function pivotIndex(text: string): number {
  const chars = Array.from(text);
  if (chars.length === 0) return 0;

  const core: number[] = [];
  for (let i = 0; i < chars.length; i++) {
    if (CORE.test(chars[i])) core.push(i);
  }

  if (core.length === 0) {
    return Math.floor((chars.length - 1) / 2);
  }

  return core[Math.floor((core.length - 1) / 2)];
}

export function splitAtPivot(text: string): PivotSplit {
  const chars = Array.from(text);
  if (chars.length === 0) {
    return { index: 0, before: "", pivot: "", after: "" };
  }

  const index = pivotIndex(text);
  return {
    index,
    before: chars.slice(0, index).join(""),
    pivot: chars[index] ?? "",
    after: chars.slice(index + 1).join(""),
  };
}
