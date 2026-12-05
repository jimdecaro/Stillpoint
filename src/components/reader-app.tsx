"use client";

import { useEffect, useMemo, useRef, useState, type DragEvent } from "react";
import { Moon, Sun } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ChapterMenu, type ChapterMenuEntry } from "@/components/chapter-menu";
import { ControlBar } from "@/components/control-bar";
import { DocumentView } from "@/components/document-view";
import { PasteDialog } from "@/components/paste-dialog";
import { RsvpModal } from "@/components/rsvp-modal";
import {
  EPUB_BYTE_LIMIT,
  TEXT_BYTE_LIMIT,
  classifyFile,
  unsupportedMessage,
} from "@/lib/formats/classify";
import { useBookSession } from "@/lib/formats/use-book-session";
import { ProtectedBookError } from "@/lib/formats/types";
import { clampIndex, clampWpm, wordDelayMs } from "@/lib/playback";
import { SAMPLE_MARKDOWN, SAMPLE_NAME } from "@/lib/sample";
import { loadSnapshot, saveSnapshot, type Theme } from "@/lib/storage";
import { documentTitle, tokenizeMarkdown, type DocumentModel } from "@/lib/tokenize";

const EMPTY_MODEL: DocumentModel = { blocks: [], words: [] };

export function ReaderApp() {
  const initial = useMemo(() => loadSnapshot(), []);
  const session = useBookSession();
  const book = session.book;
  const [markdown, setMarkdown] = useState(initial.markdown);
  const [name, setName] = useState(initial.name);
  const [markdownIndex, setMarkdownIndex] = useState(initial.index);
  const [wpm, setWpm] = useState(initial.wpm);
  const [smart, setSmart] = useState(initial.smart);
  const [theme, setTheme] = useState<Theme>(initial.theme);
  const [headingColor, setHeadingColor] = useState(initial.headingColor);
  const [playing, setPlaying] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [pasteOpen, setPasteOpen] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const dragDepth = useRef(0);
  const positionRef = useRef(0);
  const skipCloseScroll = useRef(true);
  const markdownPlace = useRef({
    markdown: initial.markdown,
    name: initial.name,
    index: initial.index,
  });
  const stepRef = useRef(session.step);
  const sentenceRef = useRef(session.sentence);
  const setBookWordRef = useRef(session.setWord);
  const goToRef = useRef(session.goTo);
  const bookRef = useRef(book);

  useEffect(() => {
    stepRef.current = session.step;
    sentenceRef.current = session.sentence;
    setBookWordRef.current = session.setWord;
    goToRef.current = session.goTo;
    bookRef.current = book;
  });

  const markdownModel = useMemo(() => tokenizeMarkdown(markdown), [markdown]);
  const model = book ? (session.model ?? EMPTY_MODEL) : markdownModel;
  const position = book ? session.word : clampIndex(markdownIndex, markdownModel.words.length);
  const title = documentTitle(markdownModel, name);
  const hasMore = Boolean(book && session.chapterIndex < book.chapters.length - 1);
  const ended = book
    ? !hasMore && model.words.length > 0 && position >= model.words.length - 1
    : model.words.length > 1 && position >= model.words.length - 1;
  const progressLabel = book ? `${session.chapterTitle} · ${session.percent}%` : undefined;
  const chapterEntries: ChapterMenuEntry[] = book
    ? book.toc.map((entry, index) => ({
        key: `${index}-${entry.chapter}-${entry.fragment ?? ""}`,
        title: entry.title,
        depth: entry.depth,
        chapter: entry.chapter,
        fragment: entry.fragment,
      }))
    : [];

  useEffect(() => {
    positionRef.current = position;
  }, [position]);

  useEffect(() => {
    document.documentElement.classList.toggle("dark", theme === "dark");
  }, [theme]);

  useEffect(() => {
    if (!book) return;
    saveSnapshot({
      markdown: markdownPlace.current.markdown,
      name: markdownPlace.current.name,
      index: markdownPlace.current.index,
      wpm,
      smart,
      theme,
      headingColor,
    });
  }, [book, wpm, smart, theme, headingColor]);

  useEffect(() => {
    if (book || playing) return;
    markdownPlace.current = { markdown, name, index: position };
    saveSnapshot({ markdown, name, index: position, wpm, smart, theme, headingColor });
  }, [book, playing, markdown, name, position, wpm, smart, theme, headingColor]);

  useEffect(() => {
    if (book) return;
    saveSnapshot({
      markdown,
      name,
      index: positionRef.current,
      wpm,
      smart,
      theme,
      headingColor,
    });
  }, [book, wpm, markdown, name, smart, theme, headingColor]);

  useEffect(() => {
    if (book) return;
    const save = () => {
      saveSnapshot({
        markdown,
        name,
        index: positionRef.current,
        wpm,
        smart,
        theme,
        headingColor,
      });
    };
    window.addEventListener("pagehide", save);
    return () => window.removeEventListener("pagehide", save);
  }, [book, markdown, name, wpm, smart, theme, headingColor]);

  useEffect(() => {
    if (!playing || !modalOpen) return;
    if (book && (session.loading || session.opening)) return;
    const words = model.words;
    if (words.length === 0) return;
    const more = Boolean(book && session.chapterIndex < book.chapters.length - 1);
    if (position >= words.length - 1) {
      if (!more) return;
      const delay = wordDelayMs(words[position], wpm, smart);
      const timer = window.setTimeout(() => {
        void stepRef.current(1);
      }, delay);
      return () => window.clearTimeout(timer);
    }
    const delay = wordDelayMs(words[position], wpm, smart);
    const timer = window.setTimeout(() => {
      const next = position + 1;
      if (book) setBookWordRef.current(next);
      else setMarkdownIndex(next);
      if (next >= words.length - 1 && !more) setPlaying(false);
    }, delay);
    return () => window.clearTimeout(timer);
  }, [
    playing,
    modalOpen,
    position,
    wpm,
    smart,
    model.words,
    book,
    session.chapterIndex,
    session.loading,
    session.opening,
  ]);

  useEffect(() => {
    const scrollToWord = (behavior: ScrollBehavior) => {
      document
        .querySelector(`[data-word-id="${positionRef.current}"]`)
        ?.scrollIntoView({ block: "center", behavior });
    };

    if (modalOpen) {
      skipCloseScroll.current = false;
      return;
    }
    if (skipCloseScroll.current) {
      if (positionRef.current > 0) scrollToWord("auto");
      return;
    }
    scrollToWord("smooth");
  }, [modalOpen]);

  function loadDocument(text: string, sourceName: string) {
    session.clear();
    setMarkdown(text);
    setName(sourceName);
    setMarkdownIndex(0);
    setPlaying(false);
    setModalOpen(false);
    setError(null);
  }

  async function loadFile(file: File) {
    const kind = classifyFile(file);
    if (kind === "unsupported") {
      setError(unsupportedMessage(file.name));
      return;
    }
    if (kind === "unknown") {
      setError("Open a .md, .markdown, .txt, or .epub file.");
      return;
    }
    if (kind === "epub") {
      if (file.size > EPUB_BYTE_LIMIT) {
        setError("That book is too large to open here.");
        return;
      }
      setError(null);
      setPlaying(false);
      setModalOpen(false);
      try {
        const data = await file.arrayBuffer();
        const opened = await session.open({ name: file.name, type: file.type }, data);
        if (!opened) return;
        setName(opened.book.title);
        const count = opened.loaded.model.words.length;
        const continues = opened.chapter < opened.book.chapters.length - 1;
        setModalOpen(true);
        setPlaying(count > 1 || (count === 1 && continues));
      } catch (caught) {
        setError(
          caught instanceof ProtectedBookError
            ? caught.message
            : "That EPUB couldn't be opened. The file may be damaged.",
        );
      }
      return;
    }

    if (file.size > TEXT_BYTE_LIMIT) {
      setError("That file is too large to read here.");
      return;
    }

    const reader = new FileReader();
    reader.onload = () => loadDocument(String(reader.result ?? ""), file.name);
    reader.onerror = () => setError("Couldn't read that file.");
    reader.readAsText(file);
  }

  function play() {
    const words = model.words;
    const more = Boolean(book && session.chapterIndex < book.chapters.length - 1);
    if (words.length === 0) {
      if (more) void stepRef.current(1);
      return;
    }
    if (words.length === 1 && !more) {
      if (book) session.setWord(0);
      else setMarkdownIndex(0);
      setModalOpen(true);
      setPlaying(false);
      return;
    }
    if (!more && position >= words.length - 1) {
      if (book) void goToRef.current(0, 0);
      else setMarkdownIndex(0);
    }
    setModalOpen(true);
    setPlaying(true);
  }

  function seek(next: number) {
    if (book) {
      const clamped = clampIndex(next, model.words.length);
      session.setWord(clamped);
      if (!hasMore && model.words.length > 0 && clamped >= model.words.length - 1) {
        setPlaying(false);
      }
      return;
    }
    const clamped = clampIndex(next, model.words.length);
    setMarkdownIndex(clamped);
    if (clamped >= model.words.length - 1) setPlaying(false);
  }

  function togglePlayback() {
    if (playing) {
      setPlaying(false);
      return;
    }
    play();
  }

  function closePlayer() {
    setPlaying(false);
    setModalOpen(false);
  }

  async function transport(action: "word" | "chunk" | "sentence", direction: -1 | 1) {
    const current = bookRef.current;
    if (!current) return;
    const place =
      action === "sentence"
        ? await sentenceRef.current(direction)
        : await stepRef.current(action === "chunk" ? direction * 10 : direction);
    const latest = bookRef.current;
    if (!place || !latest) return;
    const more = place.chapter < latest.chapters.length - 1;
    const count = place.loaded.model.words.length;
    if (!more && count > 0 && place.word >= count - 1) setPlaying(false);
  }

  function chooseChapter(entry: ChapterMenuEntry) {
    void goToRef.current(entry.chapter, entry.fragment ? { anchor: entry.fragment } : 0);
  }

  function hasFiles(event: DragEvent) {
    return Array.from(event.dataTransfer.types).includes("Files");
  }

  const chapterMenu = book ? (
    <ChapterMenu
      entries={chapterEntries}
      activeIndex={session.activeToc}
      onSelect={chooseChapter}
      variant="dropdown"
    />
  ) : null;

  return (
    <div
      className="flex h-dvh flex-col"
      onDragEnter={(event) => {
        if (!hasFiles(event)) return;
        event.preventDefault();
        dragDepth.current += 1;
        setDragging(true);
      }}
      onDragOver={(event) => {
        if (!hasFiles(event)) return;
        event.preventDefault();
      }}
      onDragLeave={(event) => {
        if (!hasFiles(event)) return;
        dragDepth.current = Math.max(0, dragDepth.current - 1);
        if (dragDepth.current === 0) setDragging(false);
      }}
      onDrop={(event) => {
        if (!hasFiles(event)) return;
        event.preventDefault();
        dragDepth.current = 0;
        setDragging(false);
        const file = event.dataTransfer.files?.[0];
        if (file) void loadFile(file);
      }}
    >
      <header className="z-30 shrink-0 border-b bg-background/85 backdrop-blur">
        <div className="mx-auto flex max-w-3xl flex-wrap items-center gap-3 px-4 py-3">
          <div className="mr-auto min-w-0">
            <div className="flex items-center gap-2">
              <span className="grid size-7 place-items-center rounded-md bg-foreground font-display text-base leading-none text-pivot">
                S
              </span>
              <p className="font-semibold tracking-tight">Stillpoint</p>
            </div>
            <p
              className="mt-0.5 truncate text-xs text-muted-foreground"
              data-testid={book ? "book-progress" : undefined}
            >
              {book
                ? `${book.title} · ${progressLabel}`
                : `${title} · ${name} · ${model.words.length.toLocaleString()} words`}
            </p>
          </div>
          <div className="flex items-center gap-1">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => loadDocument(SAMPLE_MARKDOWN, SAMPLE_NAME)}
            >
              Sample
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => fileRef.current?.click()}
            >
              Open
            </Button>
            {chapterMenu}
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setPasteOpen(true)}
            >
              Paste
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label={theme === "dark" ? "Switch to light theme" : "Switch to dark theme"}
              onClick={() => setTheme((current) => (current === "dark" ? "light" : "dark"))}
            >
              {theme === "dark" ? <Sun /> : <Moon />}
            </Button>
          </div>
        </div>
      </header>

      <input
        ref={fileRef}
        type="file"
        accept=".md,.markdown,.txt,.epub,text/markdown,text/plain,application/epub+zip"
        className="hidden"
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) void loadFile(file);
          event.target.value = "";
        }}
      />

      {session.opening || (book && session.loading) ? (
        <p role="status" className="mx-auto w-full max-w-3xl px-4 pt-3 text-sm text-muted-foreground">
          {session.opening ? "Opening book…" : "Loading chapter…"}
        </p>
      ) : null}

      {error && (
        <div
          role="alert"
          className="mx-auto mt-4 flex w-[min(100%-2rem,42rem)] items-start justify-between gap-3 rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm"
        >
          <p>{error}</p>
          <button
            type="button"
            className="word-hit shrink-0 underline"
            onClick={() => setError(null)}
          >
            Dismiss
          </button>
        </div>
      )}

      <main className="min-h-0 flex-1 overflow-y-auto">
        <DocumentView
          blocks={model.blocks}
          words={model.words}
          activeId={playing ? -1 : position}
          onSeek={seek}
          empty={
            book ? (
              <div className="mx-auto max-w-md py-16 text-center">
                <h2 className="font-display text-3xl font-semibold tracking-tight">
                  Nothing to read in this chapter
                </h2>
                <p className="mt-3 text-muted-foreground">
                  Pick another chapter, or press Play to move on.
                </p>
              </div>
            ) : (
              <div className="mx-auto max-w-md py-16 text-center">
                <h2 className="font-display text-3xl font-semibold tracking-tight">
                  Nothing on the page
                </h2>
                <p className="mt-3 text-muted-foreground">
                  Open a Markdown or EPUB file, paste text, or load the sample to try the reader.
                </p>
                <div className="mt-6 flex flex-wrap justify-center gap-2">
                  <Button type="button" onClick={() => fileRef.current?.click()}>
                    Open
                  </Button>
                  <Button type="button" variant="outline" onClick={() => setPasteOpen(true)}>
                    Paste
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => loadDocument(SAMPLE_MARKDOWN, SAMPLE_NAME)}
                  >
                    Sample
                  </Button>
                </div>
              </div>
            )
          }
        />
      </main>

      <ControlBar
        words={model.words}
        position={position}
        wpm={wpm}
        smart={smart}
        onPlay={play}
        onSeek={seek}
        onWpm={(next) => setWpm(clampWpm(next))}
        headingColor={headingColor}
        onHeadingColor={setHeadingColor}
        progressLabel={progressLabel}
        ended={ended}
      />

      <RsvpModal
        open={modalOpen}
        words={model.words}
        position={position}
        wpm={wpm}
        playing={playing}
        smart={smart}
        onOpenChange={(next) => {
          if (!next) closePlayer();
        }}
        onToggle={togglePlayback}
        onSeek={seek}
        onWpm={(next) => setWpm(clampWpm(next))}
        onSmart={setSmart}
        headingColor={headingColor}
        onHeadingColor={setHeadingColor}
        hasMore={hasMore}
        progressLabel={progressLabel}
        endMessage={
          book ? "End of the book. Play starts again from the first word." : undefined
        }
        chapterMenu={
          book ? (
            <ChapterMenu
              entries={chapterEntries}
              activeIndex={session.activeToc}
              onSelect={chooseChapter}
              variant="inline"
              testId="rsvp-chapter-menu"
            />
          ) : null
        }
        onTransport={book ? (action, direction) => void transport(action, direction) : undefined}
      />

      <PasteDialog
        open={pasteOpen}
        onOpenChange={setPasteOpen}
        onLoad={(text) => loadDocument(text, "Pasted text")}
      />

      {dragging && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-background/80 p-6 backdrop-blur-sm">
          <div className="rounded-2xl border-2 border-dashed border-pivot px-10 py-8 text-center">
            <p className="font-display text-2xl">Drop a Markdown or EPUB file</p>
            <p className="mt-2 text-sm text-muted-foreground">.md, .markdown, .txt, or .epub</p>
          </div>
        </div>
      )}
    </div>
  );
}
