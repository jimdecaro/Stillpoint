import { describe, expect, it } from "vitest";
import { classifyFile, unsupportedMessage } from "./classify";

describe("classifyFile", () => {
  it("recognizes markdown, epub, and formats that are not supported yet", () => {
    expect(classifyFile({ name: "notes.md" })).toBe("markdown");
    expect(classifyFile({ name: "notes.txt", type: "" })).toBe("markdown");
    expect(classifyFile({ name: "paste", type: "text/plain" })).toBe("markdown");
    expect(classifyFile({ name: "Frankenstein.epub" })).toBe("epub");
    expect(classifyFile({ name: "book", type: "application/epub+zip" })).toBe("epub");
    expect(classifyFile({ name: "book.mobi" })).toBe("unsupported");
    expect(classifyFile({ name: "book.azw3" })).toBe("unsupported");
    expect(classifyFile({ name: "book.pdf" })).toBe("unsupported");
    expect(classifyFile({ name: "image.png" })).toBe("unknown");
    expect(unsupportedMessage("novel.MOBI")).toBe(
      "Stillpoint reads Markdown and EPUB. MOBI isn't supported yet.",
    );
  });
});
