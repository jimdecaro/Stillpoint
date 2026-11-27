import { lexer, type Token, type Tokens } from "marked";
import { splitAtPivot } from "./pivot";

export type HeadingLevel = 0 | 1 | 2 | 3 | 4 | 5 | 6;

export type WordFormat = {
  bold: boolean;
  italic: boolean;
  strike: boolean;
  code: boolean;
  heading: HeadingLevel;
  link: boolean;
};

export type BlockKind =
  | "paragraph"
  | "heading"
  | "list"
  | "quote"
  | "code"
  | "table";

export type WordToken = {
  id: number;
  text: string;
  pivot: number;
  before: string;
  pivotChar: string;
  after: string;
  format: WordFormat;
  href?: string;
  sentenceEnd: boolean;
  clauseEnd: boolean;
  blockEnd: boolean;
  blockKind: BlockKind;
};

export type ListItemModel = {
  checked: boolean | null;
  children: RenderBlock[];
};

export type RenderBlock =
  | {
      id: string;
      type: "heading";
      level: Exclude<HeadingLevel, 0>;
      wordIds: number[];
    }
  | { id: string; type: "paragraph"; wordIds: number[] }
  | { id: string; type: "list"; ordered: boolean; items: ListItemModel[] }
  | { id: string; type: "quote"; children: RenderBlock[] }
  | {
      id: string;
      type: "code";
      lang: string | null;
      lines: { indent: number; wordIds: number[] }[];
    }
  | { id: string; type: "table"; header: number[][]; rows: number[][][] }
  | { id: string; type: "hr" };

export type DocumentModel = {
  blocks: RenderBlock[];
  words: WordToken[];
};

type StyledChar = {
  ch: string;
  format: WordFormat;
  href?: string;
};

type Boundary = "none" | "clause" | "block";

const ABBREVIATIONS = new Set([
  "mr",
  "mrs",
  "ms",
  "dr",
  "prof",
  "sr",
  "jr",
  "vs",
  "etc",
  "eg",
  "ie",
  "st",
  "ave",
  "rd",
  "blvd",
  "ln",
  "inc",
  "ltd",
  "fig",
  "vol",
  "pp",
  "al",
  "cf",
  "ed",
  "eds",
  "rev",
  "gen",
  "sgt",
  "capt",
  "lt",
  "col",
  "mt",
  "ft",
  "dept",
  "univ",
  "assn",
  "bros",
  "corp",
  "est",
  "jan",
  "feb",
  "mar",
  "apr",
  "jun",
  "jul",
  "aug",
  "sep",
  "sept",
  "oct",
  "nov",
  "dec",
  "phd",
  "md",
  "ba",
  "ma",
  "approx",
]);

function emptyFormat(): WordFormat {
  return {
    bold: false,
    italic: false,
    strike: false,
    code: false,
    heading: 0,
    link: false,
  };
}

function pushText(
  out: StyledChar[],
  text: string,
  format: WordFormat,
  href?: string,
) {
  for (const ch of text) out.push({ ch, format, href });
}

function walkInline(
  tokens: Token[] | undefined,
  format: WordFormat,
  href: string | undefined,
  out: StyledChar[],
) {
  if (!tokens) return;

  for (const token of tokens) {
    switch (token.type) {
      case "escape": {
        pushText(out, (token as Tokens.Escape).text, format, href);
        break;
      }
      case "text": {
        const text = token as Tokens.Text;
        if (text.tokens && text.tokens.length > 0) {
          walkInline(text.tokens, format, href, out);
        } else {
          pushText(out, text.text, format, href);
        }
        break;
      }
      case "strong": {
        const strong = token as Tokens.Strong;
        const next = { ...format, bold: true };
        if (strong.tokens?.length) walkInline(strong.tokens, next, href, out);
        else pushText(out, strong.text, next, href);
        break;
      }
      case "em": {
        const em = token as Tokens.Em;
        const next = { ...format, italic: true };
        if (em.tokens?.length) walkInline(em.tokens, next, href, out);
        else pushText(out, em.text, next, href);
        break;
      }
      case "del": {
        const del = token as Tokens.Del;
        const next = { ...format, strike: true };
        if (del.tokens?.length) walkInline(del.tokens, next, href, out);
        else pushText(out, del.text, next, href);
        break;
      }
      case "codespan": {
        const code = token as Tokens.Codespan;
        pushText(out, code.text, { ...format, code: true }, href);
        break;
      }
      case "link": {
        const link = token as Tokens.Link;
        const next = { ...format, link: true };
        if (link.tokens?.length) walkInline(link.tokens, next, link.href, out);
        else pushText(out, link.text, next, link.href);
        break;
      }
      case "image": {
        const image = token as Tokens.Image;
        if (image.tokens?.length) walkInline(image.tokens, format, href, out);
        else pushText(out, image.text, format, href);
        break;
      }
      case "br":
        pushText(out, " ", format, href);
        break;
      case "checkbox":
      case "html":
        break;
      default: {
        const generic = token as Tokens.Generic;
        if (generic.tokens?.length) walkInline(generic.tokens, format, href, out);
        else if (typeof generic.text === "string") {
          pushText(out, generic.text, format, href);
        }
      }
    }
  }
}

function aggregateFormat(chars: StyledChar[], heading: HeadingLevel): WordFormat {
  const letters = chars.filter((c) => /[\p{L}\p{N}]/u.test(c.ch));
  const pool = letters.length > 0 ? letters : chars;
  const flag = (key: "bold" | "italic" | "strike" | "code" | "link") =>
    pool.some((c) => c.format[key]);

  return {
    bold: flag("bold"),
    italic: flag("italic"),
    strike: flag("strike"),
    code: flag("code"),
    link: flag("link"),
    heading,
  };
}

function dominantHref(chars: StyledChar[]): string | undefined {
  const counts = new Map<string, number>();
  for (const char of chars) {
    if (!char.href || !/[\p{L}\p{N}]/u.test(char.ch)) continue;
    counts.set(char.href, (counts.get(char.href) ?? 0) + 1);
  }

  let best: string | undefined;
  let bestCount = 0;
  for (const [href, count] of counts) {
    if (count > bestCount) {
      best = href;
      bestCount = count;
    }
  }
  return best;
}

function takeWords(
  chars: StyledChar[],
  blockKind: BlockKind,
  heading: HeadingLevel,
  words: WordToken[],
  boundary: Boundary,
): number[] {
  const ids: number[] = [];
  let buffer: StyledChar[] = [];

  const commit = (source: StyledChar[]) => {
    if (source.length === 0) return;
    const text = source.map((c) => c.ch).join("");
    if (!text) return;
    const split = splitAtPivot(text);
    const token: WordToken = {
      id: words.length,
      text,
      pivot: split.index,
      before: split.before,
      pivotChar: split.pivot,
      after: split.after,
      format: aggregateFormat(source, heading),
      href: dominantHref(source),
      sentenceEnd: false,
      clauseEnd: false,
      blockEnd: false,
      blockKind,
    };
    words.push(token);
    ids.push(token.id);
  };

  for (const char of chars) {
    if (/\s/u.test(char.ch)) {
      commit(buffer);
      buffer = [];
    } else {
      buffer.push(char);
    }
  }
  commit(buffer);

  if (ids.length > 0 && boundary !== "none") {
    const last = words[ids[ids.length - 1]];
    if (boundary === "block") last.blockEnd = true;
    if (boundary === "clause") last.clauseEnd = true;
  }

  return ids;
}

function coreWord(word: string): string {
  return word.replace(/["'“”‘’)\]]+$/u, "");
}

function isAbbreviation(core: string): boolean {
  if (!core.endsWith(".")) return false;
  if (/^(?:[A-Za-z]\.){2,}$/.test(core)) return true;
  if (/^[A-Za-z]\.$/.test(core)) return true;
  const bare = core.slice(0, -1).replace(/\./g, "").toLowerCase();
  return ABBREVIATIONS.has(bare);
}

export function isSentenceEnding(word: string, next?: string): boolean {
  const core = coreWord(word);
  if (!core) return false;
  const ellipsis = core.endsWith("...") || core.endsWith("…");
  const bang = /[!?]$/u.test(core);
  const dot = core.endsWith(".");
  if (!ellipsis && !bang && !dot) return false;
  if (dot && !ellipsis && isAbbreviation(core)) return false;
  if (dot && !ellipsis) {
    const bare = core.slice(0, -1).replace(/\./g, "").toLowerCase();
    if (bare === "no" && next && /^\d/.test(next)) return false;
  }
  return true;
}

function isClauseEnding(word: string): boolean {
  const core = coreWord(word);
  return /[,;:]$/u.test(core) || /[—–]$/u.test(core);
}

function markBoundaries(words: WordToken[]) {
  for (let i = 0; i < words.length; i++) {
    const word = words[i];
    const sentence = isSentenceEnding(word.text, words[i + 1]?.text);
    word.sentenceEnd = sentence;
    if (sentence) word.clauseEnd = false;
    else if (isClauseEnding(word.text)) word.clauseEnd = true;
  }
}

function wordsFromInline(
  tokens: Token[],
  blockKind: BlockKind,
  heading: HeadingLevel,
  words: WordToken[],
  boundary: Boundary,
): number[] {
  const chars: StyledChar[] = [];
  walkInline(tokens, emptyFormat(), undefined, chars);
  return takeWords(chars, blockKind, heading, words, boundary);
}

function clampHeading(depth: number): Exclude<HeadingLevel, 0> {
  const level = Math.min(6, Math.max(1, depth));
  return level as Exclude<HeadingLevel, 0>;
}

type WalkMode = {
  inQuote: boolean;
  listItem: boolean;
};

function proseKind(mode: WalkMode): BlockKind {
  if (mode.inQuote) return "quote";
  if (mode.listItem) return "list";
  return "paragraph";
}

function walkBlocks(
  tokens: Token[],
  words: WordToken[],
  mode: WalkMode,
  nextId: () => string,
): RenderBlock[] {
  const blocks: RenderBlock[] = [];

  for (const token of tokens) {
    if (token.type === "space" || token.type === "def" || token.type === "html") {
      continue;
    }

    if (token.type === "heading") {
      const heading = token as Tokens.Heading;
      const level = clampHeading(heading.depth);
      const wordIds = wordsFromInline(
        heading.tokens,
        "heading",
        level,
        words,
        "block",
      );
      if (wordIds.length > 0) {
        blocks.push({ id: nextId(), type: "heading", level, wordIds });
      }
      continue;
    }

    if (token.type === "paragraph" || token.type === "text") {
      const block = token as Tokens.Paragraph | Tokens.Text;
      const inline = block.tokens?.length
        ? block.tokens
        : [{ type: "text", raw: block.text, text: block.text } as Tokens.Text];
      const wordIds = wordsFromInline(
        inline,
        proseKind(mode),
        0,
        words,
        "block",
      );
      if (wordIds.length > 0) {
        blocks.push({ id: nextId(), type: "paragraph", wordIds });
      }
      continue;
    }

    if (token.type === "list") {
      const list = token as Tokens.List;
      blocks.push({
        id: nextId(),
        type: "list",
        ordered: list.ordered,
        items: list.items.map((item) => ({
          checked: item.task ? Boolean(item.checked) : null,
          children: walkBlocks(
            item.tokens,
            words,
            { inQuote: mode.inQuote, listItem: true },
            nextId,
          ),
        })),
      });
      continue;
    }

    if (token.type === "blockquote") {
      const quote = token as Tokens.Blockquote;
      const children = walkBlocks(
        quote.tokens,
        words,
        { inQuote: true, listItem: false },
        nextId,
      );
      if (children.length > 0) {
        blocks.push({ id: nextId(), type: "quote", children });
      }
      continue;
    }

    if (token.type === "code") {
      const code = token as Tokens.Code;
      const lines = code.text.replace(/\n$/u, "").split("\n");
      const rendered = lines.map((line) => {
        const indent = line.match(/^[ \t]*/u)?.[0].length ?? 0;
        const chars: StyledChar[] = [];
        pushText(chars, line, { ...emptyFormat(), code: true });
        return {
          indent,
          wordIds: takeWords(chars, "code", 0, words, "block"),
        };
      });
      blocks.push({
        id: nextId(),
        type: "code",
        lang: code.lang || null,
        lines: rendered,
      });
      continue;
    }

    if (token.type === "table") {
      const table = token as Tokens.Table;
      const header = table.header.map((cell, index) =>
        wordsFromInline(
          cell.tokens,
          "table",
          0,
          words,
          index === table.header.length - 1 ? "block" : "clause",
        ),
      );
      const rows = table.rows.map((row) =>
        row.map((cell, index) =>
          wordsFromInline(
            cell.tokens,
            "table",
            0,
            words,
            index === row.length - 1 ? "block" : "clause",
          ),
        ),
      );
      blocks.push({ id: nextId(), type: "table", header, rows });
      continue;
    }

    if (token.type === "hr") {
      blocks.push({ id: nextId(), type: "hr" });
    }
  }

  return blocks;
}

export function tokenizeMarkdown(markdown: string): DocumentModel {
  const words: WordToken[] = [];
  let sequence = 0;
  const nextId = () => `b${sequence++}`;
  const tokens = lexer(markdown ?? "", { gfm: true });
  const blocks = walkBlocks(
    tokens,
    words,
    { inQuote: false, listItem: false },
    nextId,
  );
  markBoundaries(words);
  return { blocks, words };
}

export function documentTitle(model: DocumentModel, fallback: string): string {
  for (const block of model.blocks) {
    if (block.type === "heading" && block.wordIds.length > 0) {
      return block.wordIds
        .map((id) => model.words[id]?.text ?? "")
        .join(" ")
        .trim();
    }
  }
  return fallback;
}
