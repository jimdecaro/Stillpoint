import { describe, expect, it } from "vitest";
import {
  DEFAULT_HEADING_COLOR,
  HEADING_COLORS,
  headingColorById,
} from "./heading-colors";

describe("heading colors", () => {
  it("offers exactly 16 unique presets and defaults to electric blue", () => {
    expect(HEADING_COLORS).toHaveLength(16);
    expect(new Set(HEADING_COLORS.map((color) => color.id)).size).toBe(16);
    expect(new Set(HEADING_COLORS.map((color) => color.hex.toLowerCase())).size).toBe(16);
    expect(DEFAULT_HEADING_COLOR).toMatchObject({
      id: "electric-blue",
      name: "Electric blue",
      hex: "#007BFF",
    });
    expect(HEADING_COLORS[0]).toBe(DEFAULT_HEADING_COLOR);
  });

  it("falls back to electric blue for an unknown id", () => {
    expect(headingColorById(undefined)).toBe(DEFAULT_HEADING_COLOR);
    expect(headingColorById("nope")).toBe(DEFAULT_HEADING_COLOR);
    expect(headingColorById("green").hex).toBe("#22C55E");
    expect(headingColorById("#22C55E").id).toBe("green");
    expect(headingColorById("#007bff").id).toBe("electric-blue");
  });
});
