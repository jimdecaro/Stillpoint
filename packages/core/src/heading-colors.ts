export type HeadingColor = {
  id: string;
  name: string;
  hex: string;
};

/** Exactly 16 presets. Electric blue is first and is the default. */
export const HEADING_COLORS: readonly HeadingColor[] = [
  { id: "electric-blue", name: "Electric blue", hex: "#007BFF" },
  { id: "sky", name: "Sky", hex: "#0EA5E9" },
  { id: "indigo", name: "Indigo", hex: "#4F46E5" },
  { id: "violet", name: "Violet", hex: "#7C3AED" },
  { id: "magenta", name: "Magenta", hex: "#D946EF" },
  { id: "pink", name: "Pink", hex: "#EC4899" },
  { id: "red", name: "Red", hex: "#EF4444" },
  { id: "orange", name: "Orange", hex: "#F97316" },
  { id: "amber", name: "Amber", hex: "#F59E0B" },
  { id: "lime", name: "Lime", hex: "#84CC16" },
  { id: "green", name: "Green", hex: "#22C55E" },
  { id: "teal", name: "Teal", hex: "#14B8A6" },
  { id: "cyan", name: "Cyan", hex: "#06B6D4" },
  { id: "slate", name: "Slate", hex: "#64748B" },
  { id: "ink", name: "Ink", hex: "#0F172A" },
  { id: "gold", name: "Gold", hex: "#CA8A04" },
];

export const DEFAULT_HEADING_COLOR = HEADING_COLORS[0];

export function headingColorById(id: string | undefined): HeadingColor {
  if (!id) return DEFAULT_HEADING_COLOR;
  const byId = HEADING_COLORS.find((color) => color.id === id);
  if (byId) return byId;
  const needle = id.trim().toLowerCase();
  return (
    HEADING_COLORS.find((color) => color.hex.toLowerCase() === needle) ??
    DEFAULT_HEADING_COLOR
  );
}
