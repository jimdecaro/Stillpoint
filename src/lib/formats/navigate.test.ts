import { describe, expect, it } from "vitest";
import { activeTocIndex, bookPercent } from "./navigate";

describe("book progress", () => {
  it("reports a percent through the book from chapter size and the word inside it", () => {
    expect(bookPercent([100, 100], 0, 0, 10)).toBe(0);
    expect(bookPercent([100, 100], 0, 9, 10)).toBe(50);
    expect(bookPercent([100, 300], 1, 0, 10)).toBe(25);
    expect(bookPercent([100, 300], 1, 9, 10)).toBe(100);
    expect(bookPercent([], 0, 0, 0)).toBe(0);
  });

  it("picks the contents entry the reader has reached", () => {
    const toc = [
      { title: "Start", chapter: 1, fragment: null, depth: 0 },
      { title: "Middle", chapter: 1, fragment: "mid", depth: 1 },
      { title: "Next", chapter: 2, fragment: null, depth: 0 },
    ];
    expect(activeTocIndex(toc, 1, 0, { mid: 40 })).toBe(0);
    expect(activeTocIndex(toc, 1, 40, { mid: 40 })).toBe(1);
    expect(activeTocIndex(toc, 2, 0, { mid: 40 })).toBe(2);
  });
});
