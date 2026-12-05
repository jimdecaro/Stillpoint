import { splitAtPivot } from "@/lib/pivot";
import {
  isSentenceEnding,
  type BlockKind,
  type DocumentModel,
  type HeadingLevel,
  type RenderBlock,
  type WordFormat,
  type WordToken,
} from "@/lib/tokenize";

export type ChapterDocument = {
  model: DocumentModel;
  anchors: Record<string, number>;
};

type StyledChar = {
  ch: string;
  format: WordFormat;
};

type WalkMode = {
  inQuote: boolean;
  listItem: boolean;
};

const SKIP_TAGS = new Set([
  "script",
  "style",
  "link",
  "meta",
  "img",
  "image",
  "svg",
  "picture",
  "video",
  "audio",
  "canvas",
  "noscript",
  "iframe",
  "object",
  "embed",
  "form",
  "button",
  "input",
  "textarea",
  "select",
  "option",
  "map",
  "area",
  "source",
  "track",
  "math",
  "head",
  "title",
  "template",
]);

const BLOCK_TAGS = new Set([
  "address",
  "article",
  "aside",
  "blockquote",
  "body",
  "center",
  "dd",
  "div",
  "dl",
  "dt",
  "figcaption",
  "figure",
  "footer",
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
  "header",
  "hgroup",
  "html",
  "hr",
  "li",
  "main",
  "nav",
  "ol",
  "p",
  "pre",
  "section",
  "table",
  "ul",
]);

const FOOTNOTE_TYPES = new Set([
  "footnote",
  "footnotes",
  "endnote",
  "endnotes",
  "rearnote",
  "rearnotes",
  "noteref",
]);

const FOOTNOTE_ROLES = new Set([
  "doc-footnote",
  "doc-endnote",
  "doc-noteref",
  "doc-endnotes",
  "doc-footnotes",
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

function parser(): DOMParser {
  const Parser = globalThis.DOMParser;
  if (!Parser) throw new Error("This browser can't read EPUB chapters.");
  return new Parser();
}

function parseChapter(html: string): Document {
  const xml = parser().parseFromString(html, "application/xhtml+xml");
  const failed = xml.getElementsByTagName("parsererror").length > 0;
  if (!failed && (xml.body || xml.documentElement)) return xml;
  return parser().parseFromString(html, "text/html");
}

function epubTypes(el: Element): string[] {
  const raw =
    el.getAttribute("epub:type") ||
    el.getAttributeNS("http://www.idpf.org/2007/ops", "type") ||
    "";
  return raw.toLowerCase().split(/\s+/).filter(Boolean);
}

function classTokens(el: Element): string[] {
  return (el.getAttribute("class") || "").toLowerCase().split(/\s+/).filter(Boolean);
}

function isMarkerText(text: string): boolean {
  const compact = text.replace(/\s+/g, "");
  return /^[\[\(]?[\d*†‡§¶]+[\]\)]?$/u.test(compact);
}

function isFootnote(el: Element): boolean {
  if (epubTypes(el).some((type) => FOOTNOTE_TYPES.has(type))) return true;
  const role = (el.getAttribute("role") || "").toLowerCase();
  if (FOOTNOTE_ROLES.has(role)) return true;
  const classes = classTokens(el);
  const tag = el.localName;
  if (
    classes.some((name) => /footnote|endnote|fnanchor|fnref|noteref/u.test(name)) &&
    (tag === "a" ||
      tag === "sup" ||
      tag === "aside" ||
      tag === "div" ||
      tag === "section" ||
      tag === "li" ||
      tag === "ol" ||
      tag === "span")
  ) {
    return true;
  }
  if ((tag === "a" || tag === "sup") && isMarkerText(el.textContent || "")) {
    const href = el.getAttribute("href") || el.querySelector("a")?.getAttribute("href") || "";
    if (href.startsWith("#") || tag === "sup") return true;
  }
  return false;
}

function shouldSkip(el: Element): boolean {
  const tag = el.localName;
  if (!tag || SKIP_TAGS.has(tag)) return true;
  if (isFootnote(el)) return true;
  if (epubTypes(el).includes("pagebreak")) return true;
  if ((el.getAttribute("role") || "").toLowerCase() === "doc-pagebreak") return true;
  return false;
}

function cleanText(text: string): string {
  return text.replace(/[\u00ad\u200b\u200c\u200d\ufeff]/gu, "");
}

function proseKind(mode: WalkMode): BlockKind {
  if (mode.inQuote) return "quote";
  if (mode.listItem) return "list";
  return "paragraph";
}

function inlineFormat(el: Element, format: WordFormat): WordFormat {
  const tag = el.localName;
  if (tag === "b" || tag === "strong") return { ...format, bold: true };
  if (tag === "i" || tag === "em" || tag === "cite" || tag === "dfn") {
    return { ...format, italic: true };
  }
  if (tag === "s" || tag === "del" || tag === "strike") return { ...format, strike: true };
  if (tag === "code" || tag === "kbd" || tag === "samp" || tag === "tt" || tag === "var") {
    return { ...format, code: true };
  }
  return format;
}

function aggregateFormat(chars: StyledChar[], heading: HeadingLevel): WordFormat {
  const letters = chars.filter((char) => /[\p{L}\p{N}]/u.test(char.ch));
  const pool = letters.length > 0 ? letters : chars;
  const flag = (key: "bold" | "italic" | "strike" | "code") => pool.some((char) => char.format[key]);
  return {
    bold: flag("bold"),
    italic: flag("italic"),
    strike: flag("strike"),
    code: flag("code"),
    link: false,
    heading,
  };
}

function isClauseEnding(word: string): boolean {
  const core = word.replace(/["'“”‘’)\]]+$/u, "");
  return /[,;:]$/u.test(core) || /[—–]$/u.test(core);
}

function applyBoundaries(words: WordToken[]) {
  for (let i = 0; i < words.length; i++) {
    const word = words[i];
    const sentence = isSentenceEnding(word.text, words[i + 1]?.text);
    word.sentenceEnd = sentence;
    if (sentence) word.clauseEnd = false;
    else if (isClauseEnding(word.text)) word.clauseEnd = true;
  }
}

export function chapterDocument(html: string): ChapterDocument {
  const doc = parseChapter(html);
  const root = doc.body ?? doc.documentElement;
  const words: WordToken[] = [];
  const anchors: Record<string, number> = {};
  let sequence = 0;
  const nextId = () => `b${sequence++}`;

  const noteAnchor = (el: Element) => {
    const id = el.getAttribute("id");
    if (id && anchors[id] === undefined) anchors[id] = words.length;
    if (el.localName === "a") {
      const name = el.getAttribute("name");
      if (name && anchors[name] === undefined) anchors[name] = words.length;
    }
  };

  const pushChars = (out: StyledChar[], text: string, format: WordFormat) => {
    for (const ch of cleanText(text)) out.push({ ch, format });
  };

  const takeWords = (chars: StyledChar[], blockKind: BlockKind, heading: HeadingLevel): number[] => {
    const ids: number[] = [];
    let buffer: StyledChar[] = [];
    const commit = (source: StyledChar[]) => {
      if (source.length === 0) return;
      const text = source.map((char) => char.ch).join("");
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
    return ids;
  };

  const markBlockEnd = (ids: number[]) => {
    const last = words[ids[ids.length - 1]];
    if (last) last.blockEnd = true;
  };

  const readInline = (node: Node, format: WordFormat, chars: StyledChar[]) => {
    if (node.nodeType === Node.TEXT_NODE) {
      pushChars(chars, node.textContent ?? "", format);
      return;
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return;
    const el = node as Element;
    if (shouldSkip(el)) return;
    noteAnchor(el);
    if (el.localName === "br") {
      chars.push({ ch: " ", format });
      return;
    }
    const next = inlineFormat(el, format);
    for (const child of el.childNodes) readInline(child, next, chars);
  };

  const paragraphBlock = (
    chars: StyledChar[],
    mode: WalkMode,
    heading: HeadingLevel = 0,
    blockKind: BlockKind = proseKind(mode),
  ): RenderBlock[] => {
    const ids = takeWords(chars, blockKind, heading);
    if (ids.length === 0) return [];
    markBlockEnd(ids);
    if (heading > 0) {
      return [
        {
          id: nextId(),
          type: "heading",
          level: heading as Exclude<HeadingLevel, 0>,
          wordIds: ids,
        },
      ];
    }
    return [{ id: nextId(), type: "paragraph", wordIds: ids }];
  };

  const readPre = (el: Element): RenderBlock[] => {
    const text = cleanText(el.textContent ?? "").replace(/\n$/u, "");
    if (!text.trim()) return [];
    const lines = text.split("\n").map((line) => {
      const indent = line.match(/^[ \t]*/u)?.[0].length ?? 0;
      const chars: StyledChar[] = [];
      pushChars(chars, line, { ...emptyFormat(), code: true });
      const wordIds = takeWords(chars, "code", 0);
      if (wordIds.length > 0) markBlockEnd(wordIds);
      return { indent, wordIds };
    });
    return [{ id: nextId(), type: "code", lang: null, lines }];
  };

  const readTable = (el: Element): RenderBlock[] => {
    const rows: Element[] = [];
    for (const section of el.children) {
      if (section.localName === "tr") rows.push(section);
      if (
        section.localName === "tbody" ||
        section.localName === "thead" ||
        section.localName === "tfoot"
      ) {
        for (const row of section.children) {
          if (row.localName === "tr") rows.push(row);
        }
      }
    }
    if (rows.length === 0) return [];
    const grid = rows.map((row) => {
      const cells = [...row.children].filter(
        (cell) => cell.localName === "td" || cell.localName === "th",
      );
      return cells.map((cell, index) => {
        const chars: StyledChar[] = [];
        for (const child of cell.childNodes) readInline(child, emptyFormat(), chars);
        const ids = takeWords(chars, "table", 0);
        if (ids.length > 0 && index === cells.length - 1) markBlockEnd(ids);
        return ids;
      });
    });
    const headerRows = rows[0]?.parentElement?.localName === "thead" ? [grid[0]] : [];
    const body = headerRows.length > 0 ? grid.slice(1) : grid;
    return [
      {
        id: nextId(),
        type: "table",
        header: headerRows[0] ?? [],
        rows: body,
      },
    ];
  };

  const walkContainer = (el: Element, mode: WalkMode): RenderBlock[] => {
    const blocks: RenderBlock[] = [];
    const loose: StyledChar[] = [];
    const flushLoose = () => {
      if (loose.length === 0) return;
      const chars = loose.splice(0, loose.length);
      blocks.push(...paragraphBlock(chars, mode));
    };

    for (const child of el.childNodes) {
      if (child.nodeType === Node.TEXT_NODE) {
        const text = child.textContent ?? "";
        if (text.trim()) pushChars(loose, text, emptyFormat());
        continue;
      }
      if (child.nodeType !== Node.ELEMENT_NODE) continue;
      const element = child as Element;
      if (shouldSkip(element)) continue;
      if (!BLOCK_TAGS.has(element.localName)) {
        readInline(element, emptyFormat(), loose);
        continue;
      }
      flushLoose();
      blocks.push(...walkBlock(element, mode));
    }
    flushLoose();
    return blocks;
  };

  const walkBlock = (el: Element, mode: WalkMode): RenderBlock[] => {
    if (shouldSkip(el)) return [];
    noteAnchor(el);
    const tag = el.localName;

    const headingMatch = /^h([1-6])$/u.exec(tag);
    if (headingMatch) {
      const level = Number(headingMatch[1]) as Exclude<HeadingLevel, 0>;
      const format = { ...emptyFormat(), heading: level };
      const chars: StyledChar[] = [];
      for (const child of el.childNodes) readInline(child, format, chars);
      return paragraphBlock(chars, mode, level, "heading");
    }

    if (tag === "p" || tag === "figcaption" || tag === "dt" || tag === "dd" || tag === "address") {
      const chars: StyledChar[] = [];
      for (const child of el.childNodes) readInline(child, emptyFormat(), chars);
      return paragraphBlock(chars, mode);
    }

    if (tag === "pre") return readPre(el);

    if (tag === "blockquote") {
      const children = walkContainer(el, { inQuote: true, listItem: false });
      if (children.length === 0) return [];
      return [{ id: nextId(), type: "quote", children }];
    }

    if (tag === "ul" || tag === "ol") {
      const items = [...el.children].filter((child) => child.localName === "li");
      if (items.length === 0) return [];
      return [
        {
          id: nextId(),
          type: "list",
          ordered: tag === "ol",
          items: items.map((item) => {
            noteAnchor(item);
            return {
              checked: null,
              children: walkContainer(item, { inQuote: mode.inQuote, listItem: true }),
            };
          }),
        },
      ];
    }

    if (tag === "html" || tag === "body") return walkContainer(el, mode);
    if (tag === "hr") return [{ id: nextId(), type: "hr" }];
    if (tag === "table") return readTable(el);
    if (tag === "li") return walkContainer(el, { inQuote: mode.inQuote, listItem: true });
    return walkContainer(el, mode);
  };

  const blocks = root ? walkContainer(root, { inQuote: false, listItem: false }) : [];
  if (words.length > 0) words[words.length - 1].blockEnd = true;
  applyBoundaries(words);
  return { model: { blocks, words }, anchors };
}
