import { epubFormat } from "./epub/open";
import type { BookFormatModule } from "./types";

export const bookFormats: BookFormatModule[] = [epubFormat];

export function formatForFile(file: { name: string; type?: string }): BookFormatModule | null {
  return bookFormats.find((format) => format.match(file)) ?? null;
}
