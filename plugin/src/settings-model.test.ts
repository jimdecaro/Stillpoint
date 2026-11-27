import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS, normalizeSettings } from "./settings-model";

describe("normalizeSettings", () => {
  it("defaults to 300 WPM, electric blue, and Obsidian cleanup", () => {
    expect(normalizeSettings(undefined)).toEqual(DEFAULT_SETTINGS);
    expect(normalizeSettings(null)).toEqual(DEFAULT_SETTINGS);
    expect(DEFAULT_SETTINGS.wpm).toBe(300);
    expect(DEFAULT_SETTINGS.headingColor).toBe("electric-blue");
  });

  it("clamps speed and accepts a known swatch hex", () => {
    expect(normalizeSettings({ wpm: 10, headingColor: "#22C55E" })).toMatchObject({
      wpm: 150,
      headingColor: "green",
    });
    expect(normalizeSettings({ wpm: 9999 }).wpm).toBe(1000);
    expect(normalizeSettings({ wpm: 312 }).wpm).toBe(300);
  });

  it("keeps explicit pause and cleanup toggles", () => {
    expect(
      normalizeSettings({
        smartPunctuation: false,
        longWordPause: false,
        skipFrontmatter: false,
        cleanObsidian: false,
      }),
    ).toMatchObject({
      smartPunctuation: false,
      longWordPause: false,
      skipFrontmatter: false,
      cleanObsidian: false,
    });
  });
});
