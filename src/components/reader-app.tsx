"use client";

import { useEffect, useMemo, useRef, useState, type DragEvent } from "react";
import { Moon, Sun } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ControlBar } from "@/components/control-bar";
import { DocumentView } from "@/components/document-view";
import { PasteDialog } from "@/components/paste-dialog";
import { RsvpModal } from "@/components/rsvp-modal";
import {
  clampIndex,
  clampWpm,
  wordDelayMs,
} from "@/lib/playback";
import { SAMPLE_MARKDOWN, SAMPLE_NAME } from "@/lib/sample";
import { loadSnapshot, saveSnapshot, type Theme } from "@/lib/storage";
import { documentTitle, tokenizeMarkdown } from "@/lib/tokenize";

export function ReaderApp() {
  const initial = useMemo(() => loadSnapshot(), []);
  const [markdown, setMarkdown] = useState(initial.markdown);
  const [name, setName] = useState(initial.name);
  const [index, setIndex] = useState(initial.index);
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

  const model = useMemo(() => tokenizeMarkdown(markdown), [markdown]);
  const position = clampIndex(index, model.words.length);
  const title = documentTitle(model, name);

  useEffect(() => {
    positionRef.current = position;
  }, [position]);

  useEffect(() => {
    document.documentElement.classList.toggle("dark", theme === "dark");
  }, [theme]);

  useEffect(() => {
    if (playing) return;
    saveSnapshot({ markdown, name, index: position, wpm, smart, theme, headingColor });
  }, [markdown, name, position, wpm, smart, theme, headingColor, playing]);

  useEffect(() => {
    saveSnapshot({
      markdown,
      name,
      index: positionRef.current,
      wpm,
      smart,
      theme,
      headingColor,
    });
  }, [wpm, markdown, name, smart, theme, headingColor]);

  useEffect(() => {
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
  }, [markdown, name, wpm, smart, theme, headingColor]);

  useEffect(() => {
    if (!playing || !modalOpen) return;
    const words = model.words;
    if (words.length === 0 || position >= words.length - 1) return;
    const delay = wordDelayMs(words[position], wpm, smart);
    const timer = window.setTimeout(() => {
      const next = position + 1;
      setIndex(next);
      if (next >= words.length - 1) setPlaying(false);
    }, delay);
    return () => window.clearTimeout(timer);
  }, [playing, modalOpen, position, wpm, smart, model.words]);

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
    setMarkdown(text);
    setName(sourceName);
    setIndex(0);
    setPlaying(false);
    setModalOpen(false);
    setError(null);
  }

  function loadFile(file: File) {
    const lower = file.name.toLowerCase();
    const allowed =
      lower.endsWith(".md") ||
      lower.endsWith(".markdown") ||
      lower.endsWith(".txt") ||
      file.type.startsWith("text/");
    if (!allowed) {
      setError("Open a .md, .markdown, or .txt file.");
      return;
    }
    if (file.size > 1_500_000) {
      setError("That file is too large to read here.");
      return;
    }

    const reader = new FileReader();
    reader.onload = () => loadDocument(String(reader.result ?? ""), file.name);
    reader.onerror = () => setError("Couldn't read that file.");
    reader.readAsText(file);
  }

  function play() {
    if (model.words.length === 0) return;
    if (model.words.length === 1) {
      setIndex(0);
      setModalOpen(true);
      setPlaying(false);
      return;
    }
    if (position >= model.words.length - 1) setIndex(0);
    setModalOpen(true);
    setPlaying(true);
  }

  function seek(next: number) {
    const clamped = clampIndex(next, model.words.length);
    setIndex(clamped);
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

  function hasFiles(event: DragEvent) {
    return Array.from(event.dataTransfer.types).includes("Files");
  }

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
        if (file) loadFile(file);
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
            <p className="mt-0.5 truncate text-xs text-muted-foreground">
              {title} · {name} · {model.words.length.toLocaleString()} words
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
        accept=".md,.markdown,.txt,text/markdown,text/plain"
        className="hidden"
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) loadFile(file);
          event.target.value = "";
        }}
      />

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
            <div className="mx-auto max-w-md py-16 text-center">
              <h2 className="font-display text-3xl font-semibold tracking-tight">
                Nothing on the page
              </h2>
              <p className="mt-3 text-muted-foreground">
                Open a Markdown file, paste text, or load the sample to try the reader.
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
      />

      <PasteDialog
        open={pasteOpen}
        onOpenChange={setPasteOpen}
        onLoad={(text) => loadDocument(text, "Pasted text")}
      />

      {dragging && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-background/80 p-6 backdrop-blur-sm">
          <div className="rounded-2xl border-2 border-dashed border-pivot px-10 py-8 text-center">
            <p className="font-display text-2xl">Drop a Markdown file</p>
            <p className="mt-2 text-sm text-muted-foreground">.md, .markdown, or .txt</p>
          </div>
        </div>
      )}
    </div>
  );
}
