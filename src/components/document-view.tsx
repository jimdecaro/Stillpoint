"use client";

import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import type { RenderBlock, WordToken } from "@/lib/tokenize";

type DocumentViewProps = {
  blocks: RenderBlock[];
  words: WordToken[];
  activeId: number;
  onSeek: (id: number) => void;
  empty: ReactNode;
};

const headingClass: Record<number, string> = {
  1: "mt-2 mb-4 font-display text-4xl leading-tight font-semibold tracking-tight text-balance sm:text-5xl",
  2: "mt-10 mb-3 font-display text-[1.7rem] leading-snug font-semibold tracking-tight",
  3: "mt-8 mb-2 font-display text-2xl leading-snug font-semibold",
  4: "mt-6 mb-2 font-serif text-xl font-semibold",
  5: "mt-5 mb-2 font-serif text-lg font-semibold",
  6: "mt-4 mb-2 font-sans text-sm font-semibold tracking-[0.14em] uppercase",
};

export function DocumentView({
  blocks,
  words,
  activeId,
  onSeek,
  empty,
}: DocumentViewProps) {
  if (words.length === 0) {
    return (
      <div data-testid="document-view" className="mx-auto w-full max-w-3xl px-5 py-16">
        {empty}
      </div>
    );
  }

  return (
    <article
      data-testid="document-view"
      className="mx-auto w-full max-w-[42rem] px-5 pt-8 pb-16 font-serif text-[1.125rem] leading-[1.7] break-words sm:px-6 sm:text-[1.2rem]"
    >
      {blocks.map((block) => (
        <BlockView
          key={block.id}
          block={block}
          words={words}
          activeId={activeId}
          onSeek={onSeek}
        />
      ))}
    </article>
  );
}

function BlockView({
  block,
  words,
  activeId,
  onSeek,
}: {
  block: RenderBlock;
  words: WordToken[];
  activeId: number;
  onSeek: (id: number) => void;
}) {
  if (block.type === "heading") {
    const Tag = `h${block.level}` as "h1" | "h2" | "h3" | "h4" | "h5" | "h6";
    return (
      <Tag className={headingClass[block.level]}>
        <Words ids={block.wordIds} words={words} activeId={activeId} onSeek={onSeek} />
      </Tag>
    );
  }

  if (block.type === "paragraph") {
    return (
      <p className="my-4">
        <Words ids={block.wordIds} words={words} activeId={activeId} onSeek={onSeek} />
      </p>
    );
  }

  if (block.type === "quote") {
    return (
      <blockquote className="my-6 border-l-2 border-pivot pl-4 text-foreground/90">
        {block.children.map((child) => (
          <BlockView
            key={child.id}
            block={child}
            words={words}
            activeId={activeId}
            onSeek={onSeek}
          />
        ))}
      </blockquote>
    );
  }

  if (block.type === "list") {
    const Tag = block.ordered ? "ol" : "ul";
    return (
      <Tag
        className={cn(
          "my-4 space-y-2 pl-6",
          block.ordered ? "list-decimal" : "list-disc",
        )}
      >
        {block.items.map((item, index) => (
          <li key={`${block.id}-${index}`} className="pl-1 marker:text-muted-foreground [&>p]:my-1">
            {item.checked !== null && (
              <span
                className={cn(
                  "mr-2 inline-block size-3.5 translate-y-[1px] rounded-[3px] border border-foreground/50 align-middle",
                  item.checked && "bg-foreground",
                )}
                aria-hidden
              />
            )}
            {item.children.map((child) => (
              <BlockView
                key={child.id}
                block={child}
                words={words}
                activeId={activeId}
                onSeek={onSeek}
              />
            ))}
          </li>
        ))}
      </Tag>
    );
  }

  if (block.type === "code") {
    return (
      <pre className="my-6 overflow-x-auto rounded-xl bg-muted px-4 py-3 font-mono text-[0.82rem] leading-relaxed">
        <code>
          {block.lines.map((line, index) => (
            <div key={`${block.id}-line-${index}`} className="min-h-[1.45em] whitespace-pre-wrap">
              {line.indent > 0 && <span>{" ".repeat(line.indent)}</span>}
              <Words
                ids={line.wordIds}
                words={words}
                activeId={activeId}
                onSeek={onSeek}
                inCode
              />
            </div>
          ))}
        </code>
      </pre>
    );
  }

  if (block.type === "table") {
    return (
      <div className="my-6 overflow-x-auto rounded-xl border">
        <table className="w-full border-collapse text-left text-[0.95rem]">
          <thead className="bg-muted/70 font-sans text-sm">
            <tr>
              {block.header.map((cell, index) => (
                <th key={`${block.id}-h-${index}`} className="border-b px-3 py-2 font-semibold">
                  <Words ids={cell} words={words} activeId={activeId} onSeek={onSeek} />
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {block.rows.map((row, rowIndex) => (
              <tr key={`${block.id}-r-${rowIndex}`} className="odd:bg-card even:bg-muted/30">
                {row.map((cell, cellIndex) => (
                  <td key={`${block.id}-c-${rowIndex}-${cellIndex}`} className="border-t px-3 py-2 align-top">
                    <Words ids={cell} words={words} activeId={activeId} onSeek={onSeek} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }

  return <hr className="my-8 border-border" />;
}

function Words({
  ids,
  words,
  activeId,
  onSeek,
  inCode = false,
}: {
  ids: number[];
  words: WordToken[];
  activeId: number;
  onSeek: (id: number) => void;
  inCode?: boolean;
}) {
  return ids.map((id, index) => {
    const word = words[id];
    if (!word) return null;
    const active = word.id === activeId;
    return (
      <span key={id}>
        {index > 0 ? " " : null}
        <button
          type="button"
          className={cn(
            "word-hit scroll-mt-24 scroll-mb-36 rounded-[0.18em]",
            "hover:bg-highlight/75",
            "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
            word.format.bold && "font-bold",
            word.format.italic && "italic",
            word.format.strike && "line-through decoration-[0.08em]",
            word.format.code &&
              !inCode &&
              "mx-[0.04em] rounded-md bg-muted px-[0.28em] font-mono text-[0.86em]",
            word.format.link &&
              "underline decoration-pivot/70 underline-offset-[0.18em]",
            active && "bg-highlight text-[oklch(0.24_0.02_55)]",
          )}
          data-word-id={word.id}
          data-word-text={word.text}
          title={word.href}
          aria-current={active ? "true" : undefined}
          onClick={() => onSeek(word.id)}
        >
          {word.text}
        </button>
      </span>
    );
  });
}
