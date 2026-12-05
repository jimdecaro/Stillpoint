/**
 * @vitest-environment jsdom
 */
import { describe, expect, it } from "vitest";
import { chapterDocument } from "./html-to-document";
import { openAt, retainChapters, stepSentence, stepWord, type ChapterCache } from "./session";
import type { OpenBook } from "./types";

function bookFromParagraphs(chapters: string[][]): OpenBook {
  return {
    format: "epub",
    key: "id:fake",
    title: "Fake",
    chapters: chapters.map((_, index) => ({
      index,
      path: `c${index}.xhtml`,
      href: `c${index}.xhtml`,
      title: `Chapter ${index + 1}`,
      size: 100 * (index + 1),
    })),
    toc: chapters.map((_, index) => ({
      title: `Chapter ${index + 1}`,
      chapter: index,
      fragment: null,
      depth: 0,
    })),
    async loadChapter(index) {
      const body = chapters[index].map((paragraph) => `<p>${paragraph}</p>`).join("");
      const parsed = chapterDocument(`<html><body>${body}</body></html>`);
      return { index, model: parsed.model, anchors: parsed.anchors };
    },
  };
}

describe("chapter navigation", () => {
  const book = bookFromParagraphs([
    ["One two three four five."],
    ["Six seven eight."],
  ]);

  it("steps forward and back across chapter boundaries", async () => {
    const cache: ChapterCache = new Map();
    const forward = await stepWord(book, cache, 0, 4, 1);
    expect(forward.chapter).toBe(1);
    expect(forward.loaded.model.words[forward.word].text).toBe("Six");

    const back = await stepWord(book, cache, 1, 0, -1);
    expect(back.chapter).toBe(0);
    expect(back.loaded.model.words[back.word].text).toBe("five.");

    const rewind = await stepWord(book, cache, 0, 1, -10);
    expect(rewind).toMatchObject({ chapter: 0, word: 0 });

    const skip = await stepWord(book, cache, 0, 3, 10);
    expect(skip.chapter).toBe(1);
    expect(skip.loaded.model.words[skip.word].text).toBe("eight.");
  });

  it("moves a sentence across chapters and skips an empty chapter", async () => {
    const cache: ChapterCache = new Map();
    const next = await stepSentence(book, cache, 0, 4, 1);
    expect(next.chapter).toBe(1);
    expect(next.loaded.model.words[next.word].text).toBe("Six");

    const previous = await stepSentence(book, cache, 1, 0, -1);
    expect(previous.chapter).toBe(0);
    expect(previous.loaded.model.words[previous.word].text).toBe("One");

    const gapped = bookFromParagraphs([["Alpha."], [], ["Beta."]]);
    const jumped = await stepWord(gapped, new Map(), 0, 0, 1);
    expect(jumped.chapter).toBe(2);
    expect(jumped.loaded.model.words[jumped.word].text).toBe("Beta.");

    const leading = bookFromParagraphs([[], ["Alpha ends. Beta ends."]]);
    const stayed = await stepWord(leading, new Map(), 1, 0, -1);
    expect(stayed.chapter).toBe(1);
    expect(stayed.loaded.model.words[stayed.word].text).toBe("Alpha");
    const sentence = await stepSentence(leading, new Map(), 1, 0, -1);
    expect(sentence.chapter).toBe(1);
    expect(sentence.loaded.model.words[sentence.word].text).toBe("Alpha");
  });

  it("resumes a saved place and clamps a word past the end of the chapter", async () => {
    const resumed = await openAt(book, new Map(), { chapter: 1, word: 1 });
    expect(resumed.chapter).toBe(1);
    expect(resumed.loaded.model.words[resumed.word].text).toBe("seven");

    const clamped = await openAt(book, new Map(), { chapter: 1, word: 99 });
    expect(clamped.word).toBe(clamped.loaded.model.words.length - 1);
    expect(clamped.loaded.model.words[clamped.word].text).toBe("eight.");

    const missing = await openAt(book, new Map(), { chapter: 8, word: 3 });
    expect(missing).toMatchObject({ chapter: 0, word: 0 });
  });

  it("keeps only the current chapter and the next one", () => {
    const cache: ChapterCache = new Map();
    cache.set(0, { index: 0, model: { blocks: [], words: [] }, anchors: {} });
    cache.set(1, { index: 1, model: { blocks: [], words: [] }, anchors: {} });
    cache.set(2, { index: 2, model: { blocks: [], words: [] }, anchors: {} });
    retainChapters(cache, 1);
    expect([...cache.keys()].sort()).toEqual([1, 2]);
  });
});
