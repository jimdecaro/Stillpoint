import { DEFAULT_HEADING_COLOR, headingColorById } from "./heading-colors";
import { clampWpm, DEFAULT_WPM } from "./playback";
import { SAMPLE_MARKDOWN, SAMPLE_NAME } from "./sample";

export const STORAGE_KEY = "stillpoint.v1";
export const THEME_KEY = "stillpoint-theme";

export type Theme = "light" | "dark";

export type ReaderSnapshot = {
  markdown: string;
  name: string;
  index: number;
  wpm: number;
  smart: boolean;
  theme: Theme;
  headingColor: string;
};

function preferredTheme(): Theme {
  if (typeof window === "undefined") return "light";
  return window.matchMedia("(prefers-color-scheme: dark)").matches
    ? "dark"
    : "light";
}

export function defaultSnapshot(): ReaderSnapshot {
  return {
    markdown: SAMPLE_MARKDOWN,
    name: SAMPLE_NAME,
    index: 0,
    wpm: DEFAULT_WPM,
    smart: true,
    theme: preferredTheme(),
    headingColor: DEFAULT_HEADING_COLOR.id,
  };
}

export function loadSnapshot(): ReaderSnapshot {
  const fallback = defaultSnapshot();
  if (typeof window === "undefined") return fallback;

  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<ReaderSnapshot>;
    if (typeof parsed.markdown !== "string") return fallback;
    const theme: Theme =
      parsed.theme === "dark" || parsed.theme === "light"
        ? parsed.theme
        : fallback.theme;
    return {
      markdown: parsed.markdown,
      name:
        typeof parsed.name === "string" && parsed.name.trim()
          ? parsed.name
          : "Untitled",
      index:
        typeof parsed.index === "number" && parsed.index >= 0
          ? Math.floor(parsed.index)
          : 0,
      wpm: clampWpm(typeof parsed.wpm === "number" ? parsed.wpm : DEFAULT_WPM),
      smart: parsed.smart !== false,
      theme,
      headingColor: headingColorById(
        typeof parsed.headingColor === "string" ? parsed.headingColor : undefined,
      ).id,
    };
  } catch {
    return fallback;
  }
}

export function saveSnapshot(snapshot: ReaderSnapshot) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(snapshot));
    window.localStorage.setItem(THEME_KEY, snapshot.theme);
  } catch {
    // A full or blocked localStorage should not stop reading.
  }
}
