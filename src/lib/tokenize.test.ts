import { describe, expect, it } from "vitest";
import { SAMPLE_MARKDOWN } from "./sample";
import {
  documentTitle,
  tokenizeMarkdown,
  type WordFormat,
  type WordToken,
} from "./tokenize";

function formats(words: WordToken[]): WordFormat[] {
  return words.map((word) => word.format);
}

describe("tokenizeMarkdown", () => {
  it("strips emphasis markers and keeps readable words with sentence boundaries", () => {
    const { words } = tokenizeMarkdown("The *quick* brown **fox**.");

    expect(words.map((word) => word.text)).toEqual([
      "The",
      "quick",
      "brown",
      "fox.",
    ]);
    expect(words[1].format.italic).toBe(true);
    expect(words[1].format.bold).toBe(false);
    expect(words[3].format.bold).toBe(true);
    expect(words[3].sentenceEnd).toBe(true);
    expect(words[0].sentenceEnd).toBe(false);
    expect(words[3].pivotChar).toBe("o");
    expect(words.every((word) => !word.text.includes("*"))).toBe(true);
  });

  it("preserves formatting metadata on tokenized words", () => {
    const { words } = tokenizeMarkdown(
      "Keep **bold**, *italic*, ***both***, ~~gone~~, and `code` here.",
    );

    const byText = new Map(words.map((word) => [word.text.replace(/[,.]/g, ""), word]));
    expect(byText.get("bold")?.format).toMatchObject({
      bold: true,
      italic: false,
      strike: false,
      code: false,
      heading: 0,
    });
    expect(byText.get("italic")?.format.italic).toBe(true);
    expect(byText.get("italic")?.format.bold).toBe(false);
    expect(byText.get("both")?.format.bold).toBe(true);
    expect(byText.get("both")?.format.italic).toBe(true);
    expect(byText.get("gone")?.format.strike).toBe(true);
    expect(byText.get("code")?.format.code).toBe(true);
    expect(byText.get("here")?.sentenceEnd).toBe(true);

    for (const word of words) {
      expect(word.before + word.pivotChar + word.after).toBe(word.text);
      expect(word.format.heading).toBe(0);
    }
  });

  it("keeps link text, drops the URL, and attaches a trailing period", () => {
    const { words } = tokenizeMarkdown(
      "Read the [docs](https://example.com/guide) today.",
    );

    expect(words.map((word) => word.text)).toEqual(["Read", "the", "docs", "today."]);
    expect(words[2].format.link).toBe(true);
    expect(words[2].href).toBe("https://example.com/guide");
    expect(words.some((word) => word.text.includes("example.com"))).toBe(false);
    expect(words[3].sentenceEnd).toBe(true);
  });

  it("marks heading level on every heading word and separates sentences", () => {
    const model = tokenizeMarkdown("# Still point\n\nA sentence. Another one!");

    expect(model.blocks[0]).toMatchObject({ type: "heading", level: 1 });
    expect(model.words[0].text).toBe("Still");
    expect(model.words[0].format.heading).toBe(1);
    expect(model.words[1].format.heading).toBe(1);
    expect(model.words[1].blockEnd).toBe(true);
    expect(model.words[1].blockKind).toBe("heading");
    expect(model.words.filter((word) => word.sentenceEnd).map((word) => word.text)).toEqual([
      "sentence.",
      "one!",
    ]);
    expect(documentTitle(model, "Untitled")).toBe("Still point");
  });

  it("does not treat abbreviations as sentence endings", () => {
    const { words } = tokenizeMarkdown("Dr. Smith left. He went home.");
    expect(words.find((word) => word.text === "Dr.")?.sentenceEnd).toBe(false);
    expect(words.filter((word) => word.sentenceEnd).map((word) => word.text)).toEqual([
      "left.",
      "home.",
    ]);
  });

  it("marks commas as clause boundaries without ending the sentence", () => {
    const { words } = tokenizeMarkdown("Wait, then go.");
    expect(words[0]).toMatchObject({
      text: "Wait,",
      clauseEnd: true,
      sentenceEnd: false,
    });
    expect(words[2].sentenceEnd).toBe(true);
  });

  it("strips list markers and pauses at the end of each item", () => {
    const { words, blocks } = tokenizeMarkdown("- alpha item\n- beta item");
    expect(words.map((word) => word.text)).toEqual(["alpha", "item", "beta", "item"]);
    expect(blocks[0].type).toBe("list");
    expect(words[1].blockEnd).toBe(true);
    expect(words[1].blockKind).toBe("list");
    expect(words[3].blockEnd).toBe(true);
  });

  it("reads table cells in order and drops separator syntax", () => {
    const { words } = tokenizeMarkdown(
      "| Word | Kind |\n| --- | --- |\n| cat | noun |",
    );
    expect(words.map((word) => word.text)).toEqual(["Word", "Kind", "cat", "noun"]);
    expect(words.every((word) => word.blockKind === "table")).toBe(true);
    expect(words.some((word) => word.text.includes("---"))).toBe(false);
  });

  it("strips blockquote markers and keeps bold text inside the quote", () => {
    const { words, blocks } = tokenizeMarkdown("> A **firm** claim.");
    expect(blocks[0].type).toBe("quote");
    expect(words.map((word) => word.text)).toEqual(["A", "firm", "claim."]);
    expect(words[1].format.bold).toBe(true);
    expect(words[1].blockKind).toBe("quote");
    expect(words[2].sentenceEnd).toBe(true);
  });

  it("reads fenced code as code-formatted words without the fence", () => {
    const { words, blocks } = tokenizeMarkdown("```ts\nconst n = 1;\n```");
    expect(blocks[0]).toMatchObject({ type: "code", lang: "ts" });
    expect(words.map((word) => word.text)).toEqual(["const", "n", "=", "1;"]);
    expect(words.every((word) => word.format.code)).toBe(true);
    expect(words.some((word) => word.text.includes("`"))).toBe(false);
  });

  it("keeps snake_case intact and leaves an empty document empty", () => {
    const snake = tokenizeMarkdown("The snake_case name.");
    expect(snake.words.map((word) => word.text)).toEqual([
      "The",
      "snake_case",
      "name.",
    ]);
    expect(tokenizeMarkdown("").words).toEqual([]);
    expect(tokenizeMarkdown("   \n\n").words).toEqual([]);
  });

  it("round-trips pivot splits and formatting in the built-in sample", () => {
    const model = tokenizeMarkdown(SAMPLE_MARKDOWN);
    expect(model.words.length).toBeGreaterThan(80);
    expect(documentTitle(model, "Untitled")).toBe("The Letter That Stays");

    for (const word of model.words) {
      expect(word.before + word.pivotChar + word.after).toBe(word.text);
      expect(Array.from(word.text)[word.pivot]).toBe(word.pivotChar);
      expect(word.text.includes("**")).toBe(false);
      expect(word.text.includes("~~")).toBe(false);
      expect(word.text.includes("](")).toBe(false);
    }

    expect(model.words.find((word) => word.text === "Bold")?.format.bold).toBe(true);
    expect(model.words.find((word) => word.text === "Italic")?.format.italic).toBe(true);
    expect(model.words.find((word) => word.text === "Both")?.format).toMatchObject({
      bold: true,
      italic: true,
    });
    expect(model.words.find((word) => word.text === "inline")?.format.code).toBe(true);
    expect(model.words.find((word) => word.text === "Struck")?.format.strike).toBe(true);
    expect(model.words.find((word) => word.text === "Letter")?.format.heading).toBe(1);

    const long = model.words.find((word) =>
      word.text.startsWith("electroencephalograph"),
    );
    expect(long?.text).toBe("electroencephalograph.");
    expect(long?.format.italic).toBe(true);
    expect(long?.pivotChar).toBe("e");
    expect(long?.before).toBe("electroenc");
    expect(long?.after).toBe("phalograph.");

    const link = model.words.find((word) => word.href?.includes("wikipedia.org"));
    expect(link?.text).toBe("rapid");
    expect(link?.format.link).toBe(true);
    expect(model.words.some((word) => word.text.includes("wikipedia.org"))).toBe(false);

    expect(formats(model.words).some((format) => format.heading === 2)).toBe(true);
    expect(model.blocks.some((block) => block.type === "table")).toBe(true);
    expect(model.blocks.some((block) => block.type === "code")).toBe(true);
  });
});
