"use client";

import type { MouseEvent } from "react";
import { cn } from "@/lib/utils";
import { headingColorById } from "@/lib/heading-colors";
import { rsvpDisplaySize } from "@/lib/rsvp-display";
import type { WordFormat, WordToken } from "@/lib/tokenize";

function sharedClass(format: WordFormat): string {
  return cn(
    format.bold ? "font-bold" : format.heading ? "font-semibold" : "font-medium",
    format.italic && "italic",
    format.strike && "line-through decoration-[0.08em]",
    format.code && "bg-transparent font-mono not-italic",
  );
}

export function RsvpWord({
  word,
  playing,
  onToggle,
  headingColor,
}: {
  word: WordToken;
  playing: boolean;
  onToggle: () => void;
  headingColor: string;
}) {
  const style = sharedClass(word.format);
  const size = rsvpDisplaySize(Array.from(word.text).length);
  const accent = headingColorById(headingColor).hex;
  const heading = word.format.heading > 0;
  const toggleFromPointer = (event: MouseEvent<HTMLButtonElement>) => {
    // Keyboard activation also clicks the button. Space is already handled
    // globally, so a detail of 0 would pause and immediately resume.
    if (event.detail === 0) return;
    onToggle();
  };
  return (
    <button
      type="button"
      className="word-hit w-full cursor-pointer text-inherit"
      data-testid="rsvp-stage"
      aria-label={playing ? "Pause reading" : "Play reading"}
      aria-pressed={playing}
      onClick={toggleFromPointer}
    >
    <div className="w-full" data-testid="rsvp-word" data-word={word.text}>
      <div className="relative h-8 shrink-0">
        {heading && (
          <span
            data-testid="heading-badge"
            className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full border px-2.5 py-0.5 font-sans text-[11px] font-bold tracking-[0.16em] whitespace-nowrap uppercase"
            style={{
              color: accent,
              borderColor: accent,
              backgroundColor: `color-mix(in srgb, ${accent} 16%, transparent)`,
            }}
          >
            Heading {word.format.heading}
          </span>
        )}
      </div>
      <div
        data-testid="reticle-top"
        className="mx-auto mt-2 h-0.5 w-4 rounded-full bg-pivot"
      />
      {/*
        Equal minmax(0, 1fr) columns keep the pivot glyph's box centered
        no matter how wide the letters on either side are.
      */}
      <div
        data-testid="rsvp-word-box"
        className="mt-3 mb-3 box-border grid w-full items-stretch overflow-hidden rounded-2xl border-[3px] border-solid border-border bg-transparent font-display leading-none shadow-[0_0_0_4px_transparent]"
        style={{
          height: size.box,
          fontSize: size.font,
          lineHeight: 1,
          gridTemplateColumns: "minmax(0, 1fr) auto minmax(0, 1fr)",
          fontVariantLigatures: "none",
          ...(heading ? { borderColor: accent } : {}),
        }}
        data-bold={word.format.bold ? "true" : "false"}
        data-italic={word.format.italic ? "true" : "false"}
        data-strike={word.format.strike ? "true" : "false"}
        data-code={word.format.code ? "true" : "false"}
        data-heading={word.format.heading}
        aria-hidden
      >
        <span className={cn("flex h-full min-w-0 items-center justify-end overflow-hidden whitespace-pre leading-none", style)}>
          {word.before}
        </span>
        <span
          data-testid="pivot-letter"
          className={cn("flex h-full items-center justify-center overflow-hidden whitespace-pre leading-none text-pivot", style)}
        >
          {word.pivotChar}
        </span>
        <span className={cn("flex h-full min-w-0 items-center justify-start overflow-hidden whitespace-pre leading-none", style)}>
          {word.after}
        </span>
      </div>
      <div
        data-testid="reticle-bottom"
        className="mx-auto h-0.5 w-4 rounded-full bg-pivot"
      />
      <p className="sr-only">{word.text}</p>
    </div>
    </button>
  );
}
