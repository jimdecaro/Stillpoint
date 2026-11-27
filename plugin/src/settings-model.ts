import {
  clampWpm,
  DEFAULT_WPM,
  headingColorById,
} from "../../packages/core/src/index";

export type StillpointSettings = {
  wpm: number;
  headingColor: string;
  smartPunctuation: boolean;
  longWordPause: boolean;
  skipFrontmatter: boolean;
  cleanObsidian: boolean;
};

export const DEFAULT_SETTINGS: StillpointSettings = {
  wpm: DEFAULT_WPM,
  headingColor: "electric-blue",
  smartPunctuation: true,
  longWordPause: true,
  skipFrontmatter: true,
  cleanObsidian: true,
};

function bool(value: unknown, fallback: boolean): boolean {
  return typeof value === "boolean" ? value : fallback;
}

export function normalizeSettings(raw: unknown): StillpointSettings {
  const record =
    raw && typeof raw === "object" ? (raw as Partial<StillpointSettings>) : undefined;
  return {
    wpm: clampWpm(typeof record?.wpm === "number" ? record.wpm : DEFAULT_WPM),
    headingColor: headingColorById(
      typeof record?.headingColor === "string" ? record.headingColor : undefined,
    ).id,
    smartPunctuation: bool(record?.smartPunctuation, true),
    longWordPause: bool(record?.longWordPause, true),
    skipFrontmatter: bool(record?.skipFrontmatter, true),
    cleanObsidian: bool(record?.cleanObsidian, true),
  };
}
