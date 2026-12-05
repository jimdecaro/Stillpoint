import { describe, expect, it } from "vitest";
import {
  loadBookPosition,
  resumePosition,
  saveBookPosition,
  type StorageLike,
} from "./positions";

function memoryStorage(): StorageLike {
  const values = new Map<string, string>();
  return {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => {
      values.set(key, value);
    },
  };
}

describe("reading positions", () => {
  it("saves and resumes a chapter and word for one book", () => {
    const storage = memoryStorage();
    saveBookPosition("id:frankenstein", { chapter: 4, word: 120 }, storage, 1);
    saveBookPosition("id:other", { chapter: 1, word: 2 }, storage, 2);

    expect(loadBookPosition("id:frankenstein", storage)).toEqual({ chapter: 4, word: 120 });
    expect(resumePosition("id:frankenstein", 30, storage)).toEqual({ chapter: 4, word: 120 });
    expect(resumePosition("id:other", 10, storage)).toEqual({ chapter: 1, word: 2 });
    expect(resumePosition("id:missing", 10, storage)).toEqual({ chapter: 0, word: 0 });
  });

  it("starts over when the saved chapter is no longer in the book", () => {
    const storage = memoryStorage();
    saveBookPosition("id:book", { chapter: 9, word: 4 }, storage, 1);
    expect(resumePosition("id:book", 3, storage)).toEqual({ chapter: 0, word: 0 });
  });

  it("keeps the newest books when the store is full", () => {
    const storage = memoryStorage();
    for (let index = 0; index < 45; index++) {
      saveBookPosition(`id:${index}`, { chapter: index, word: 1 }, storage, index + 1);
    }
    expect(loadBookPosition("id:0", storage)).toBeNull();
    expect(loadBookPosition("id:44", storage)).toEqual({ chapter: 44, word: 1 });
    expect(loadBookPosition("id:10", storage)).toEqual({ chapter: 10, word: 1 });
  });
});
