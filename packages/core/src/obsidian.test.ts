import { describe, expect, it } from "vitest";
import { preprocessObsidianMarkdown, stripYamlFrontmatter, wikilinkLabel } from "./obsidian";
import { tokenizeMarkdown } from "./tokenize";

const NOTE = `---
title: Field notes
tags: [reading]
---

# See [[Guides/Focus|the point]]

A [[Plain Page]] sits beside ![[diagram.png]] and ![[clips/voice.mp3|120]].
Embed the note ![[Ideas/Margin]].
%% hide this aside %%
Keep [[Page#Section]] and [[#Local Heading]].

\`[[NotLink]]\`

\`\`\`md
[[Also not a link]]
%% nor a comment %%
\`\`\`

After.
`;

describe("wikilinkLabel", () => {
  it("prefers an alias, otherwise the page name", () => {
    expect(wikilinkLabel("Page|Alias")).toBe("Alias");
    expect(wikilinkLabel("Page")).toBe("Page");
    expect(wikilinkLabel("Guides/Focus.md")).toBe("Focus");
    expect(wikilinkLabel("Page#Section")).toBe("Page");
    expect(wikilinkLabel("#Local Heading")).toBe("Local Heading");
    expect(wikilinkLabel("Page#Section|Shown")).toBe("Shown");
  });
});

describe("preprocessObsidianMarkdown", () => {
  it("returns the source unchanged when both cleanups are off", () => {
    expect(preprocessObsidianMarkdown(NOTE, {})).toBe(NOTE);
    expect(preprocessObsidianMarkdown(NOTE)).toBe(NOTE);
  });

  it("strips only a closed frontmatter block at the start", () => {
    expect(stripYamlFrontmatter(NOTE)).not.toContain("title: Field notes");
    expect(stripYamlFrontmatter(NOTE)).toContain("# See");
    expect(stripYamlFrontmatter("---\n---\nBody")).toBe("Body");
    expect(stripYamlFrontmatter("---\ntitle: open")).toBe("---\ntitle: open");

    const ruled = "Hello\n\n---\n\nStill here";
    expect(stripYamlFrontmatter(ruled)).toBe(ruled);
  });

  it("cleans wikilinks, media embeds, and comments without touching code", () => {
    const cleaned = preprocessObsidianMarkdown(NOTE, {
      skipFrontmatter: true,
      cleanSyntax: true,
    });

    expect(cleaned).not.toContain("title: Field notes");
    expect(cleaned).not.toContain("[[Guides/Focus|the point]]");
    expect(cleaned).not.toContain("[[Plain Page]]");
    expect(cleaned).toContain("[[NotLink]]");
    expect(cleaned).toContain("[[Also not a link]]");
    expect(cleaned).toContain("%% nor a comment %%");
    expect(cleaned).not.toContain("hide this aside");
    expect(cleaned).not.toContain("diagram.png");
    expect(cleaned).not.toContain("voice.mp3");
    expect(cleaned).toContain("the point");
    expect(cleaned).toContain("Plain Page");
    expect(cleaned).toContain("Margin");
    expect(cleaned).toContain("Local Heading");
  });

  it("tokenizes a cleaned note into readable words", () => {
    const model = tokenizeMarkdown(
      preprocessObsidianMarkdown(NOTE, {
        skipFrontmatter: true,
        cleanSyntax: true,
      }),
    );
    const texts = model.words.map((word) => word.text);

    expect(texts).toContain("the");
    expect(texts).toContain("point");
    expect(model.words.find((word) => word.text === "point")?.format.heading).toBe(1);
    expect(texts).toContain("Plain");
    expect(texts).toContain("Page");
    expect(texts).toContain("Margin.");
    expect(texts.some((word) => word.includes("diagram"))).toBe(false);
    expect(texts.some((word) => word.includes("hide"))).toBe(false);
    expect(texts.some((word) => word.includes("Field"))).toBe(false);
    expect(texts.some((word) => word.includes("title"))).toBe(false);
    expect(model.words.some((word) => word.text.includes("[[NotLink]]"))).toBe(true);
    expect(model.words.some((word) => word.text.includes("[[Also"))).toBe(true);
  });

  it("can strip frontmatter without rewriting wikilinks", () => {
    const cleaned = preprocessObsidianMarkdown("[[Page|Alias]]", {
      skipFrontmatter: true,
      cleanSyntax: false,
    });
    expect(cleaned).toBe("[[Page|Alias]]");
  });

  it("keeps markdown formatting that lives in a wikilink alias", () => {
    const model = tokenizeMarkdown(
      preprocessObsidianMarkdown("See [[Page|**bold** alias]].", {
        cleanSyntax: true,
      }),
    );
    const bold = model.words.find((word) => word.text === "bold");
    expect(bold?.format.bold).toBe(true);
    expect(model.words.map((word) => word.text)).toEqual(["See", "bold", "alias."]);
  });
});
