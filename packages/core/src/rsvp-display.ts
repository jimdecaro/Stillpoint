/**
 * One word-box height for every token. It depends only on the viewport, so
 * headings, code, and long words cannot change the row.
 * Type is capped to a fraction of that height, then reduced further for long
 * words so the whole glyph string fits across the row.
 */
export const RSVP_BOX_TO_FONT = 1.8;
export const RSVP_CHAR_WIDTH = 0.95;

const WORD_BOX = { min: 3.645, vw: 10.8, max: 7.29 };
const FONT_CAP = {
  min: WORD_BOX.min / RSVP_BOX_TO_FONT,
  vw: WORD_BOX.vw / RSVP_BOX_TO_FONT,
  max: WORD_BOX.max / RSVP_BOX_TO_FONT,
};

function trim(value: number): string {
  return String(Math.round(value * 10000) / 10000);
}

function clampSize(min: number, vw: number, max: number): string {
  return `clamp(${trim(min)}rem, ${trim(vw)}vw, ${trim(max)}rem)`;
}

export function rsvpWordBoxHeight(): string {
  return clampSize(WORD_BOX.min, WORD_BOX.vw, WORD_BOX.max);
}

export function rsvpDisplaySize(textLength: number): { box: string; font: string } {
  const chars = Math.max(1, Math.round(textLength));
  const fitted = clampSize(FONT_CAP.min, FONT_CAP.vw, FONT_CAP.max);
  const width = trim(chars * RSVP_CHAR_WIDTH);
  return {
    box: rsvpWordBoxHeight(),
    font: `min(${fitted}, calc((100vw - 6rem) / ${width}))`,
  };
}

export function parseClamp(value: string): { min: number; vw: number; max: number } {
  const match = value.match(/^clamp\(([0-9.]+)rem,\s*([0-9.]+)vw,\s*([0-9.]+)rem\)$/);
  if (!match) {
    throw new Error(`Not a clamp size: ${value}`);
  }
  return { min: Number(match[1]), vw: Number(match[2]), max: Number(match[3]) };
}
