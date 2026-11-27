import { describe, expect, it } from "vitest";
import {
  RSVP_BOX_TO_FONT,
  parseClamp,
  rsvpDisplaySize,
  rsvpWordBoxHeight,
} from "./rsvp-display";

describe("rsvpDisplaySize", () => {
  it("uses one fixed word-box height for every token", () => {
    const heights = [1, 4, 8, 9, 13, 20, 34, 80].map((length) => rsvpDisplaySize(length).box);
    expect(new Set(heights).size).toBe(1);
    expect(heights[0]).toBe(rsvpWordBoxHeight());
    expect(parseClamp(heights[0]).max / parseClamp(rsvpDisplaySize(1).font.match(/clamp\([^)]+\)/)?.[0] ?? "").max).toBeCloseTo(
      RSVP_BOX_TO_FONT,
      3,
    );
  });

  it("shrinks only the type as words get longer", () => {
    const short = rsvpDisplaySize(4).font;
    const long = rsvpDisplaySize(34).font;
    expect(short).not.toBe(long);
    expect(long).toContain("/ 32.3");
    expect(rsvpDisplaySize(4).box).toBe(rsvpDisplaySize(34).box);
  });
});
