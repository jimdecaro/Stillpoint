import { describe, expect, it } from "vitest";
import { pivotIndex, splitAtPivot } from "./pivot";

describe("pivotIndex", () => {
  it("uses the only letter of a one-letter word", () => {
    expect(pivotIndex("a")).toBe(0);
    expect(splitAtPivot("I")).toEqual({
      index: 0,
      before: "",
      pivot: "I",
      after: "",
    });
  });

  it("keeps the earlier letter when two letters are equally central", () => {
    expect(pivotIndex("to")).toBe(0);
    expect(splitAtPivot("to")).toEqual({
      index: 0,
      before: "",
      pivot: "t",
      after: "o",
    });
    expect(splitAtPivot("middle").pivot).toBe("d");
    expect(splitAtPivot("middle")).toMatchObject({
      before: "mi",
      after: "dle",
    });
  });

  it("picks the exact middle letter of an odd-length word", () => {
    expect(splitAtPivot("cat")).toMatchObject({
      index: 1,
      before: "c",
      pivot: "a",
      after: "t",
    });
    expect(splitAtPivot("hello")).toMatchObject({
      index: 2,
      before: "he",
      pivot: "l",
      after: "lo",
    });
    expect(splitAtPivot("reading")).toMatchObject({
      index: 3,
      before: "rea",
      pivot: "d",
      after: "ing",
    });
    expect(splitAtPivot("speed").pivot).toBe("e");
  });

  it("ignores surrounding punctuation when choosing the pivot", () => {
    expect(splitAtPivot("hello,")).toMatchObject({
      index: 2,
      before: "he",
      pivot: "l",
      after: "lo,",
    });
    expect(splitAtPivot("(see)")).toMatchObject({
      index: 2,
      before: "(s",
      pivot: "e",
      after: "e)",
    });
    expect(splitAtPivot("don't")).toMatchObject({
      pivot: "o",
      before: "d",
      after: "n't",
    });
  });

  it("anchors a long word on its middle letter and round-trips the text", () => {
    const split = splitAtPivot("electroencephalograph");
    expect(split.pivot).toBe("e");
    expect(split.before).toBe("electroenc");
    expect(split.after).toBe("phalograph");
    expect(split.before + split.pivot + split.after).toBe(
      "electroencephalograph",
    );
    expect(pivotIndex("understanding")).toBe(6);
    expect(Array.from("understanding")[6]).toBe("t");
  });

  it("centers a punctuation-only token and treats an empty string as index 0", () => {
    expect(pivotIndex("")).toBe(0);
    expect(splitAtPivot("")).toEqual({
      index: 0,
      before: "",
      pivot: "",
      after: "",
    });
    expect(splitAtPivot("—").pivot).toBe("—");
  });
});
