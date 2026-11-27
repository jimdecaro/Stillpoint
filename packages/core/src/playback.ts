import type { WordToken } from "./tokenize";

export const MIN_WPM = 150;
export const MAX_WPM = 1000;
export const DEFAULT_WPM = 300;
export const WPM_STEP = 25;

export function clampWpm(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_WPM;
  const stepped = Math.round(value / WPM_STEP) * WPM_STEP;
  return Math.min(MAX_WPM, Math.max(MIN_WPM, stepped));
}

export function clampIndex(index: number, length: number): number {
  if (length <= 0) return 0;
  if (!Number.isFinite(index)) return 0;
  return Math.min(length - 1, Math.max(0, Math.trunc(index)));
}

export function shiftIndex(index: number, delta: number, length: number): number {
  return clampIndex(index + delta, length);
}

export function readSlider(value: number | readonly number[]): number {
  return typeof value === "number" ? value : (value[0] ?? 0);
}

function isBoundary(word: WordToken): boolean {
  return word.sentenceEnd || word.blockEnd;
}

export function sentenceStart(words: WordToken[], index: number): number {
  if (words.length === 0) return 0;
  let cursor = clampIndex(index, words.length);
  while (cursor > 0 && !isBoundary(words[cursor - 1])) cursor -= 1;
  return cursor;
}

/** Jump to the start of this sentence, or the previous one if already there. */
export function rewindSentence(words: WordToken[], index: number): number {
  const start = sentenceStart(words, index);
  if (index > start) return start;
  if (start <= 0) return 0;
  return sentenceStart(words, start - 1);
}

/** Jump to the first word after the next sentence or block boundary. */
export function forwardSentence(words: WordToken[], index: number): number {
  if (words.length === 0) return 0;
  const cursor = clampIndex(index, words.length);
  for (let i = cursor; i < words.length - 1; i++) {
    if (isBoundary(words[i])) return i + 1;
  }
  return words.length - 1;
}

export type PauseFlags = {
  punctuation: boolean;
  longWord: boolean;
};

/**
 * `true` enables every smart pause. `false` disables them.
 * A partial object turns each family on unless it is explicitly false,
 * so existing callers that pass a boolean keep the same timing.
 */
export function pauseFlags(smart: boolean | Partial<PauseFlags> = true): PauseFlags {
  if (smart === false) return { punctuation: false, longWord: false };
  if (smart === true) return { punctuation: true, longWord: true };
  return {
    punctuation: smart.punctuation !== false,
    longWord: smart.longWord !== false,
  };
}

export function wordDelayMs(
  word: WordToken,
  wpm: number,
  smart: boolean | Partial<PauseFlags> = true,
): number {
  const safe = Math.min(MAX_WPM, Math.max(MIN_WPM, wpm || DEFAULT_WPM));
  const base = 60000 / safe;
  const flags = pauseFlags(smart);
  if (!flags.punctuation && !flags.longWord) return base;

  let multiplier = 1;
  if (flags.longWord) {
    let letters = 0;
    for (const char of word.text) {
      if (/\p{L}/u.test(char)) letters += 1;
    }
    if (letters >= 13) multiplier = Math.max(multiplier, 1.6);
    else if (letters >= 8) multiplier = Math.max(multiplier, 1.35);
  }
  if (flags.punctuation) {
    if (word.format.heading) multiplier = Math.max(multiplier, 1.25);
    if (word.clauseEnd) multiplier = Math.max(multiplier, 1.75);
    if (word.sentenceEnd) multiplier = Math.max(multiplier, 2.25);
    if (word.blockEnd) {
      multiplier = Math.max(multiplier, word.format.heading ? 2.8 : 2.5);
    }
  }
  return base * multiplier;
}

export function remainingMs(
  words: WordToken[],
  index: number,
  wpm: number,
  smart: boolean | Partial<PauseFlags> = true,
): number {
  let total = 0;
  for (let i = clampIndex(index, words.length); i < words.length; i++) {
    total += wordDelayMs(words[i], wpm, smart);
  }
  return total;
}

export function formatClock(ms: number): string {
  const total = Math.max(0, Math.round(ms / 1000));
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${minutes}:${seconds.toString().padStart(2, "0")}`;
}
