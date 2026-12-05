/**
 * @vitest-environment jsdom
 */
import { describe, expect, it } from "vitest";
import { wordDelayMs } from "@/lib/playback";
import { chapterDocument } from "./html-to-document";

const CHAPTER = `<?xml version="1.0" encoding="utf-8"?>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops">
<head>
  <title>Ignored title</title>
  <style>.secret { color: red; }</style>
  <script>var leaked = true;</script>
</head>
<body>
  <h1 id="c1">Chapter One</h1>
  <p>Alpha has <b>bold</b> and <i>italic</i> words.</p>
  <p>See <img alt="rabbit" src="rabbit.png"/> the <a href="https://example.com/guide">docs</a> today.</p>
  <p>Wait, then go. Note<a epub:type="noteref" href="#n1">1</a> here.</p>
  <aside epub:type="footnote" id="n1"><p>Secret note.</p></aside>
  <pre><code>const n = 1;</code></pre>
</body>
</html>`;

describe("chapterDocument", () => {
  const { model, anchors } = chapterDocument(CHAPTER);
  const texts = model.words.map((word) => word.text);

  it("keeps headings, emphasis, and code in the word stream", () => {
    expect(texts).toContain("Chapter");
    expect(texts).toContain("bold");
    expect(texts).toContain("italic");
    expect(texts).toContain("const");
    const bold = model.words.find((word) => word.text === "bold");
    const italic = model.words.find((word) => word.text === "italic");
    const heading = model.words.find((word) => word.text === "Chapter");
    const code = model.words.find((word) => word.text === "const");
    expect(bold?.format).toMatchObject({ bold: true, italic: false, heading: 0, link: false });
    expect(italic?.format.italic).toBe(true);
    expect(heading?.format.heading).toBe(1);
    expect(heading?.blockKind).toBe("heading");
    expect(code?.format.code).toBe(true);
    expect(model.blocks.some((block) => block.type === "heading")).toBe(true);
    expect(model.blocks.some((block) => block.type === "code")).toBe(true);
  });

  it("keeps link text without making the word a link", () => {
    const docs = model.words.find((word) => word.text === "docs");
    expect(docs).toBeTruthy();
    expect(docs?.format.link).toBe(false);
    expect(docs?.href).toBeUndefined();
    expect(texts.some((word) => word.includes("example.com"))).toBe(false);
  });

  it("skips images, scripts, styles, and footnotes", () => {
    expect(texts).not.toContain("rabbit");
    expect(texts).not.toContain("leaked");
    expect(texts).not.toContain("Secret");
    expect(texts).not.toContain("note.");
    expect(texts).not.toContain("color");
    expect(texts).not.toContain("1");
    expect(texts).toContain("Note");
    expect(texts).toContain("here.");
  });

  it("pauses at paragraph ends and at the end of the chapter", () => {
    const words = model.words.filter((word) => word.text === "words." || word.text === "today.");
    expect(words.length).toBe(2);
    expect(words.every((word) => word.blockEnd)).toBe(true);
    expect(model.words.at(-1)?.blockEnd).toBe(true);
    expect(model.words.at(-1)?.text).toBe("1;");
    const comma = model.words.find((word) => word.text === "Wait,");
    expect(comma?.clauseEnd).toBe(true);
    expect(wordDelayMs(model.words.at(-1)!, 300, true)).toBeGreaterThan(wordDelayMs(model.words[0], 300, true));
  });

  it("records anchors at the following word", () => {
    expect(anchors.c1).toBe(model.words.findIndex((word) => word.text === "Chapter"));
    expect(chapterDocument("<p></p>").model.words).toEqual([]);
  });
});
