import type { DocumentModel } from "@/lib/tokenize";

/**
 * One module per book format. The player only sees {@link OpenBook}.
 * MOBI, AZW, and PDF can be added later as sibling modules.
 */
export type BookFormatModule = {
  id: string;
  match(file: { name: string; type?: string }): boolean;
  open(data: ArrayBuffer): Promise<OpenBook>;
};

export type SpineChapter = {
  index: number;
  /** Path inside the archive. */
  path: string;
  href: string;
  title: string;
  /** Uncompressed size, used to estimate progress before a chapter is parsed. */
  size: number;
};

export type TocEntry = {
  title: string;
  /** Spine index this entry opens. */
  chapter: number;
  fragment: string | null;
  depth: number;
};

export type LoadedChapter = {
  index: number;
  model: DocumentModel;
  /** Element id → word index inside this chapter. */
  anchors: Record<string, number>;
};

export type OpenBook = {
  format: string;
  /** Stable key for the reading-position store. */
  key: string;
  title: string;
  chapters: SpineChapter[];
  toc: TocEntry[];
  loadChapter(index: number): Promise<LoadedChapter>;
};

export class ProtectedBookError extends Error {
  constructor() {
    super(
      "This book is protected and can't be opened. Stillpoint only reads EPUB files without DRM.",
    );
    this.name = "ProtectedBookError";
  }
}
