"use client";

import { useEffect, useId, useRef, useState } from "react";
import { List } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export type ChapterMenuEntry = {
  key: string;
  title: string;
  depth: number;
  chapter: number;
  fragment: string | null;
};

export function ChapterMenu({
  entries,
  activeIndex,
  onSelect,
  variant = "dropdown",
  testId = "chapter-menu",
}: {
  entries: ChapterMenuEntry[];
  activeIndex: number;
  onSelect: (entry: ChapterMenuEntry) => void;
  variant?: "dropdown" | "inline";
  testId?: string;
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const listId = useId();

  useEffect(() => {
    if (!open) return;
    const list = rootRef.current?.querySelector("[role='listbox']");
    list?.querySelector<HTMLElement>("[aria-selected='true']")?.scrollIntoView({
      block: "nearest",
    });
  }, [open]);

  useEffect(() => {
    if (!open || variant === "inline") return;
    const onPointer = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("pointerdown", onPointer);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("pointerdown", onPointer);
      window.removeEventListener("keydown", onKey);
    };
  }, [open, variant]);

  if (entries.length === 0) return null;

  const list = (
    <ul
      id={listId}
      role="listbox"
      aria-label="Chapters"
      className={cn(
        "overflow-y-auto rounded-xl border bg-popover p-1 text-sm shadow-lg",
        variant === "dropdown"
          ? "absolute top-full right-0 z-40 mt-1 max-h-80 w-72"
          : "mt-2 max-h-48 w-full",
      )}
    >
      {entries.map((entry, index) => {
        const selected = index === activeIndex;
        return (
          <li key={entry.key}>
            <button
              type="button"
              role="option"
              aria-selected={selected}
              className={cn(
                "word-hit w-full rounded-lg py-2 pr-3 text-left",
                selected ? "bg-muted font-medium" : "hover:bg-muted/70",
              )}
              style={{ paddingLeft: `${0.75 + entry.depth * 0.75}rem` }}
              onClick={() => {
                onSelect(entry);
                setOpen(false);
              }}
            >
              {entry.title}
            </button>
          </li>
        );
      })}
    </ul>
  );

  return (
    <div ref={rootRef} className={cn("relative", variant === "inline" && "w-full")}>
      <Button
        type="button"
        variant="outline"
        size="sm"
        className={variant === "inline" ? "w-full" : undefined}
        aria-expanded={open}
        aria-controls={listId}
        data-testid={testId}
        onClick={() => setOpen((current) => !current)}
      >
        <List />
        Chapters
      </Button>
      {open ? list : null}
    </div>
  );
}
