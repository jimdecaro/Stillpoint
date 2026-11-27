import { describe, expect, it } from "vitest";
import { forwardSentence, rewindSentence, wordDelayMs } from "./playback";
import { tokenizeMarkdown } from "./tokenize";

describe("playback boundaries", () => {
  const { words } = tokenizeMarkdown(
    "Dr. Smith left. He went home, then sat. A new paragraph follows.",
  );

  it("rewinds to the start of the current sentence, then the previous one", () => {
    const home = words.findIndex((word) => word.text.startsWith("home"));
    expect(rewindSentence(words, home)).toBe(
      words.findIndex((word) => word.text === "He"),
    );
    const he = words.findIndex((word) => word.text === "He");
    expect(rewindSentence(words, he)).toBe(0);
  });

  it("steps forward to the next sentence", () => {
    expect(words[forwardSentence(words, 0)].text).toBe("He");
  });

  it("holds longer on punctuation only when smart pauses are on", () => {
    const comma = words.find((word) => word.text.startsWith("home"));
    expect(comma).toBeTruthy();
    if (!comma) return;
    expect(wordDelayMs(comma, 300, false)).toBe(200);
    expect(wordDelayMs(comma, 300, true)).toBeGreaterThan(200);
  });
});
