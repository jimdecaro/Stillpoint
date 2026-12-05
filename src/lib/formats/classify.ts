const TEXT_EXTENSIONS = new Set([".md", ".markdown", ".txt"]);
const EPUB_EXTENSIONS = new Set([".epub"]);
const LATER_EXTENSIONS = new Set([
  ".mobi",
  ".azw",
  ".azw3",
  ".azw4",
  ".prc",
  ".kfx",
  ".pdf",
]);

export type FileKind = "markdown" | "epub" | "unsupported" | "unknown";

export function fileExtension(name: string): string {
  const lower = name.toLowerCase();
  const dot = lower.lastIndexOf(".");
  return dot >= 0 ? lower.slice(dot) : "";
}

export function classifyFile(file: { name: string; type?: string }): FileKind {
  const extension = fileExtension(file.name);
  const type = (file.type ?? "").toLowerCase();
  if (EPUB_EXTENSIONS.has(extension) || type === "application/epub+zip") return "epub";
  if (
    LATER_EXTENSIONS.has(extension) ||
    type === "application/pdf" ||
    type === "application/x-mobipocket-ebook"
  ) {
    return "unsupported";
  }
  if (TEXT_EXTENSIONS.has(extension) || type.startsWith("text/")) return "markdown";
  return "unknown";
}

export function unsupportedMessage(name: string): string {
  const extension = fileExtension(name).replace(/^\./, "").toUpperCase() || "That format";
  return `Stillpoint reads Markdown and EPUB. ${extension} isn't supported yet.`;
}

export const EPUB_BYTE_LIMIT = 80_000_000;
export const TEXT_BYTE_LIMIT = 1_500_000;
