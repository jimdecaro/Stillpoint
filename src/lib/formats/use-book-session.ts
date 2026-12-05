"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { clampIndex } from "@/lib/playback";
import { documentTitle } from "@/lib/tokenize";
import { classifyFile } from "./classify";
import { bookPercent, activeTocIndex } from "./navigate";
import { resumePosition, saveBookPosition } from "./positions";
import { formatForFile } from "./registry";
import {
  openAt,
  readChapter,
  retainChapters,
  stepSentence,
  stepWord,
  type ChapterCache,
  type ReadingPlace,
} from "./session";
import type { LoadedChapter, OpenBook } from "./types";

const EMPTY_ANCHORS: Record<string, number> = {};

export type OpenedPlace = ReadingPlace & { book: OpenBook };

export function useBookSession() {
  const cacheRef = useRef<ChapterCache>(new Map());
  const generation = useRef(0);
  const bookRef = useRef<OpenBook | null>(null);
  const chapterRef = useRef(0);
  const wordRef = useRef(0);
  const loadedRef = useRef<LoadedChapter | null>(null);

  const [book, setBook] = useState<OpenBook | null>(null);
  const [chapterIndex, setChapterIndex] = useState(0);
  const [word, setWordState] = useState(0);
  const [loaded, setLoaded] = useState<LoadedChapter | null>(null);
  const [opening, setOpening] = useState(false);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    bookRef.current = book;
    chapterRef.current = chapterIndex;
    wordRef.current = word;
    loadedRef.current = loaded;
  }, [book, chapterIndex, word, loaded]);

  const apply = useCallback((place: ReadingPlace) => {
    setLoaded(place.loaded);
    setChapterIndex(place.chapter);
    setWordState(place.word);
  }, []);

  const open = useCallback(async (file: { name: string; type?: string }, data: ArrayBuffer) => {
    const format = formatForFile(file);
    if (!format) throw new Error("Unsupported book");
    const gen = ++generation.current;
    setOpening(true);
    try {
      const opened = await format.open(data);
      if (generation.current !== gen) return null;
      const cache: ChapterCache = new Map();
      const place = await openAt(
        opened,
        cache,
        resumePosition(opened.key, opened.chapters.length, window.localStorage),
      );
      if (generation.current !== gen) return null;
      cacheRef.current = cache;
      bookRef.current = opened;
      setBook(opened);
      apply(place);
      setOpening(false);
      return { book: opened, ...place };
    } catch (error) {
      if (generation.current === gen) setOpening(false);
      throw error;
    }
  }, [apply]);

  const clear = useCallback(() => {
    generation.current += 1;
    cacheRef.current = new Map();
    bookRef.current = null;
    setBook(null);
    setLoaded(null);
    setChapterIndex(0);
    setWordState(0);
    setOpening(false);
    setLoading(false);
  }, []);

  const goTo = useCallback(async (index: number, target: number | { anchor: string }) => {
    const current = bookRef.current;
    if (!current) return null;
    if (index < 0 || index >= current.chapters.length) return null;
    const gen = ++generation.current;
    setLoading(true);
    try {
      const chapter = await readChapter(current, cacheRef.current, index);
      if (generation.current !== gen) return null;
      const at = typeof target === "number" ? target : (chapter.anchors[target.anchor] ?? 0);
      const place = {
        chapter: index,
        word: clampIndex(at, chapter.model.words.length),
        loaded: chapter,
      };
      apply(place);
      setLoading(false);
      return place;
    } catch (error) {
      if (generation.current === gen) setLoading(false);
      throw error;
    }
  }, [apply]);

  const step = useCallback(async (delta: number) => {
    const current = bookRef.current;
    if (!current) return null;
    const gen = ++generation.current;
    const place = await stepWord(
      current,
      cacheRef.current,
      chapterRef.current,
      wordRef.current,
      delta,
    );
    if (generation.current !== gen) return null;
    apply(place);
    return place;
  }, [apply]);

  const sentence = useCallback(async (direction: -1 | 1) => {
    const current = bookRef.current;
    if (!current) return null;
    const gen = ++generation.current;
    const place = await stepSentence(
      current,
      cacheRef.current,
      chapterRef.current,
      wordRef.current,
      direction,
    );
    if (generation.current !== gen) return null;
    apply(place);
    return place;
  }, [apply]);

  const setWord = useCallback((next: number) => {
    generation.current += 1;
    const count = loadedRef.current?.model.words.length ?? 0;
    setWordState(count > 0 ? clampIndex(next, count) : Math.max(0, Math.trunc(next) || 0));
  }, []);

  useEffect(() => {
    if (!book || !loaded || loaded.index !== chapterIndex) return;
    const index = chapterIndex;
    let cancelled = false;
    void (async () => {
      try {
        const next = index + 1;
        if (next < book.chapters.length && !cacheRef.current.has(next)) {
          await readChapter(book, cacheRef.current, next);
        }
        retainChapters(cacheRef.current, cancelled ? chapterRef.current : index);
      } catch {
        // The next chapter can fail without stopping the one on screen.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [book, chapterIndex, loaded]);

  useEffect(() => {
    if (!book) return;
    const snapshot = { chapter: chapterIndex, word };
    const handle = window.setTimeout(() => {
      saveBookPosition(book.key, snapshot, window.localStorage);
    }, 250);
    return () => window.clearTimeout(handle);
  }, [book, chapterIndex, word]);

  useEffect(() => {
    if (!book) return;
    const save = () => {
      saveBookPosition(
        book.key,
        { chapter: chapterRef.current, word: wordRef.current },
        window.localStorage,
      );
    };
    window.addEventListener("pagehide", save);
    return () => window.removeEventListener("pagehide", save);
  }, [book]);

  const anchors = loaded?.anchors ?? EMPTY_ANCHORS;
  const percent = useMemo(() => {
    if (!book) return 0;
    return bookPercent(
      book.chapters.map((chapter) => chapter.size),
      chapterIndex,
      word,
      loaded?.model.words.length ?? 0,
    );
  }, [book, chapterIndex, word, loaded]);

  const activeToc = book ? activeTocIndex(book.toc, chapterIndex, word, anchors) : -1;

  const chapterTitle = useMemo(() => {
    if (!book) return "";
    const active = activeTocIndex(book.toc, chapterIndex, word, anchors);
    if (active >= 0) return book.toc[active].title;
    if (loaded?.model) {
      const heading = documentTitle(loaded.model, "");
      if (heading) return heading;
    }
    return book.chapters[chapterIndex]?.title || `Chapter ${chapterIndex + 1}`;
  }, [book, chapterIndex, word, anchors, loaded]);

  return {
    book,
    model: loaded?.model ?? null,
    anchors,
    chapterIndex,
    word,
    opening,
    loading,
    percent,
    chapterTitle,
    activeToc,
    open,
    clear,
    goTo,
    step,
    sentence,
    setWord,
  };
}

export function isEpubFile(file: { name: string; type?: string }): boolean {
  return classifyFile(file) === "epub";
}
