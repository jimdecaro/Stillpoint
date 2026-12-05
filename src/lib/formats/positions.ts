export const BOOK_POSITIONS_KEY = "stillpoint.books.v1";

const MAX_POSITIONS = 40;

export type StorageLike = {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
};

export type BookPosition = {
  chapter: number;
  word: number;
};

type StoredPosition = BookPosition & { updated: number };

function readAll(storage: StorageLike): Record<string, StoredPosition> {
  const raw = storage.getItem(BOOK_POSITIONS_KEY);
  if (!raw) return {};
  const parsed = JSON.parse(raw) as unknown;
  if (!parsed || typeof parsed !== "object") return {};
  return parsed as Record<string, StoredPosition>;
}

export function loadBookPosition(
  bookKey: string,
  storage: StorageLike,
): BookPosition | null {
  try {
    const entry = readAll(storage)[bookKey];
    if (!entry) return null;
    if (typeof entry.chapter !== "number" || typeof entry.word !== "number") return null;
    if (!Number.isFinite(entry.chapter) || !Number.isFinite(entry.word)) return null;
    if (entry.chapter < 0 || entry.word < 0) return null;
    return { chapter: Math.floor(entry.chapter), word: Math.floor(entry.word) };
  } catch {
    return null;
  }
}

export function saveBookPosition(
  bookKey: string,
  position: BookPosition,
  storage: StorageLike,
  now: number = Date.now(),
) {
  try {
    const parsed = readAll(storage);
    parsed[bookKey] = {
      chapter: Math.max(0, Math.floor(position.chapter)),
      word: Math.max(0, Math.floor(position.word)),
      updated: now,
    };
    const entries = Object.entries(parsed)
      .sort((a, b) => (b[1]?.updated ?? 0) - (a[1]?.updated ?? 0))
      .slice(0, MAX_POSITIONS);
    storage.setItem(BOOK_POSITIONS_KEY, JSON.stringify(Object.fromEntries(entries)));
  } catch {
    // A full or blocked localStorage should not stop reading.
  }
}

/** Saved place for this book, or the start when nothing usable is stored. */
export function resumePosition(
  bookKey: string,
  chapterCount: number,
  storage: StorageLike,
): BookPosition {
  const saved = loadBookPosition(bookKey, storage);
  if (!saved || chapterCount <= 0) return { chapter: 0, word: 0 };
  if (saved.chapter >= chapterCount) return { chapter: 0, word: 0 };
  return saved;
}
