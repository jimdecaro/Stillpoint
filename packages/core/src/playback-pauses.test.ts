import { describe, expect, it } from "vitest";
import { pauseFlags, wordDelayMs } from "./playback";
import { tokenizeMarkdown } from "./tokenize";

describe("pause flags", () => {
  const { words } = tokenizeMarkdown(
    "Wait, then electroencephalograph continues onward today.",
  );
  const comma = words[0];
  const long = words.find((word) => word.text.startsWith("electroencephalograph"));

  it("keeps a boolean smart flag identical to both pauses enabled", () => {
    expect(pauseFlags(true)).toEqual({ punctuation: true, longWord: true });
    expect(pauseFlags(false)).toEqual({ punctuation: false, longWord: false });
    expect(wordDelayMs(comma, 300, true)).toBe(
      wordDelayMs(comma, 300, { punctuation: true, longWord: true }),
    );
    expect(wordDelayMs(comma, 300, false)).toBe(200);
  });

  it("splits punctuation pauses from long-word pauses", () => {
    expect(long).toBeTruthy();
    if (!comma || !long) return;

    expect(wordDelayMs(comma, 300, { punctuation: false, longWord: true })).toBe(200);
    expect(wordDelayMs(comma, 300, { punctuation: true, longWord: false })).toBeGreaterThan(200);
    expect(wordDelayMs(long, 300, { punctuation: false, longWord: false })).toBe(200);
    expect(wordDelayMs(long, 300, { punctuation: false, longWord: true })).toBeGreaterThan(200);
    expect(wordDelayMs(long, 300, { punctuation: false, longWord: true })).toBeCloseTo(320);
  });
});
