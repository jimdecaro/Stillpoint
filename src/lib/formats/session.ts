import { clampIndex, forwardSentence, rewindSentence, sentenceStart } from "@/lib/playback";
import type { BookPosition } from "./positions";
import type { LoadedChapter, OpenBook } from "./types";

export type ChapterCache = Map<number, LoadedChapter>;

export type ReadingPlace = {
  chapter: number;
  word: number;
  loaded: LoadedChapter;
};

export async function readChapter(
  book: OpenBook,
  cache: ChapterCache,
  index: number,
): Promise<LoadedChapter> {
  const hit = cache.get(index);
  if (hit) return hit;
  const loaded = await book.loadChapter(index);
  cache.set(index, loaded);
  return loaded;
}

/** Keep the chapter on screen and the following one. Drop everything else. */
export function retainChapters(cache: ChapterCache, current: number) {
  const keep = new Set([current, current + 1]);
  for (const key of cache.keys()) {
    if (!keep.has(key)) cache.delete(key);
  }
}

export async function openAt(
  book: OpenBook,
  cache: ChapterCache,
  place: BookPosition,
): Promise<ReadingPlace> {
  const last = Math.max(0, book.chapters.length - 1);
  let chapter = place.chapter >= 0 && place.chapter <= last ? place.chapter : 0;
  let loaded = await readChapter(book, cache, chapter);
  const savedWord = chapter === place.chapter ? place.word : 0;
  let guard = 0;
  while (
    loaded.model.words.length === 0 &&
    chapter < last &&
    guard++ < book.chapters.length
  ) {
    chapter += 1;
    loaded = await readChapter(book, cache, chapter);
  }
  const word =
    chapter === place.chapter ? clampIndex(savedWord, loaded.model.words.length) : 0;
  return { chapter, word, loaded };
}

export async function stepWord(
  book: OpenBook,
  cache: ChapterCache,
  chapter: number,
  word: number,
  delta: number,
): Promise<ReadingPlace> {
  const limit = book.chapters.length;
  if (limit === 0) throw new Error("This book has no chapters.");

  let current = Math.min(Math.max(0, chapter), limit - 1);
  let index = word + delta;

  for (let guard = 0; guard < limit * 2 + 2; guard++) {
    const loaded = await readChapter(book, cache, current);
    const count = loaded.model.words.length;

    if (index < 0) {
      if (current === 0) {
        if (count === 0) {
          for (let next = 1; next < limit; next++) {
            const candidate = await readChapter(book, cache, next);
            if (candidate.model.words.length > 0) {
              return { chapter: next, word: 0, loaded: candidate };
            }
          }
        }
        return { chapter: 0, word: 0, loaded };
      }
      current -= 1;
      const previous = await readChapter(book, cache, current);
      index += previous.model.words.length;
      continue;
    }

    if (count === 0 || index >= count) {
      if (current >= limit - 1) {
        return { chapter: current, word: Math.max(0, count - 1), loaded };
      }
      index -= count;
      current += 1;
      continue;
    }

    return { chapter: current, word: index, loaded };
  }

  const fallback = await readChapter(book, cache, 0);
  return { chapter: 0, word: 0, loaded: fallback };
}

export async function stepSentence(
  book: OpenBook,
  cache: ChapterCache,
  chapter: number,
  word: number,
  direction: -1 | 1,
): Promise<ReadingPlace> {
  const limit = book.chapters.length;
  if (limit === 0) throw new Error("This book has no chapters.");
  const current = Math.min(Math.max(0, chapter), limit - 1);
  const loaded = await readChapter(book, cache, current);
  const words = loaded.model.words;

  if (words.length === 0) {
    if (direction < 0) {
      if (current === 0) return stepWord(book, cache, 0, 0, -1);
      return stepSentence(book, cache, current - 1, Number.POSITIVE_INFINITY, -1);
    }
    return stepWord(book, cache, current, 0, 1);
  }

  if (direction > 0) {
    const cursor = Math.min(Math.max(0, word), words.length - 1);
    const next = forwardSentence(words, cursor);
    if (next > cursor) return { chapter: current, word: next, loaded };
    if (current >= limit - 1) {
      return { chapter: current, word: words.length - 1, loaded };
    }
    return stepWord(book, cache, current + 1, 0, 0);
  }

  if (word >= words.length) {
    return {
      chapter: current,
      word: sentenceStart(words, words.length - 1),
      loaded,
    };
  }
  if (word > 0) {
    return {
      chapter: current,
      word: rewindSentence(words, word),
      loaded,
    };
  }
  if (current === 0) return { chapter: 0, word: 0, loaded };
  return stepSentence(book, cache, current - 1, Number.POSITIVE_INFINITY, -1);
}
