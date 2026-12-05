import { classifyFile } from "../classify";
import { chapterDocument } from "../html-to-document";
import { resolveHref } from "../paths";
import {
  ProtectedBookError,
  type BookFormatModule,
  type LoadedChapter,
  type OpenBook,
  type SpineChapter,
  type TocEntry,
} from "../types";
import { openZip, type ZipArchive, type ZipEntry } from "./unzip";

function toArrayBuffer(data: ArrayBuffer | Uint8Array): ArrayBuffer {
  if (!ArrayBuffer.isView(data)) return data;
  return data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength) as ArrayBuffer;
}

const FONT_ALGORITHMS = new Set([
  "http://www.idpf.org/2008/embedding",
  "http://ns.adobe.com/pdf/enc#RC",
]);

const HTML_MEDIA = /html/i;

function parser(): DOMParser {
  const Parser = globalThis.DOMParser;
  if (!Parser) throw new Error("This browser can't read EPUB files.");
  return new Parser();
}

function decodeBytes(bytes: Uint8Array): string {
  const head = new TextDecoder("ascii").decode(bytes.subarray(0, 180));
  const match = /encoding=["']([\w.-]+)["']/i.exec(head);
  const encoding = match?.[1] || "utf-8";
  try {
    return new TextDecoder(encoding).decode(bytes);
  } catch {
    return new TextDecoder("utf-8").decode(bytes);
  }
}

function parseXml(text: string): Document {
  const doc = parser().parseFromString(text, "application/xml");
  if (doc.getElementsByTagName("parsererror").length > 0) {
    throw new Error("That EPUB couldn't be read.");
  }
  return doc;
}

function elementsByLocal(root: Document | Element, name: string): Element[] {
  const found: Element[] = [];
  const nodes = root.getElementsByTagName("*");
  for (const node of nodes) {
    if (node.localName === name) found.push(node);
  }
  return found;
}

function directChild(el: Element, name: string): Element | null {
  for (const child of el.children) {
    if (child.localName === name) return child;
  }
  return null;
}

function textOf(root: Document | Element, name: string): string {
  return elementsByLocal(root, name)[0]?.textContent?.trim() ?? "";
}

async function readText(archive: ZipArchive, name: string): Promise<string> {
  return decodeBytes(await archive.read(name));
}

function isFontPath(path: string): boolean {
  return /\.(otf|ttf|woff2?|eot)$/i.test(path) || /font/i.test(path);
}

function isContentPath(path: string): boolean {
  return /\.(x?html?|opf|ncx|xml)$/i.test(path);
}

function assertZipNotEncrypted(entries: Iterable<ZipEntry>) {
  for (const entry of entries) {
    if (entry.encrypted && isContentPath(entry.name)) throw new ProtectedBookError();
  }
}

async function assertNoDrm(archive: ZipArchive) {
  assertZipNotEncrypted(archive.entries.values());
  if (archive.entries.has("META-INF/rights.xml")) throw new ProtectedBookError();
  if (!archive.entries.has("META-INF/encryption.xml")) return;

  const doc = parseXml(await readText(archive, "META-INF/encryption.xml"));
  const encrypted = elementsByLocal(doc, "EncryptedData");
  for (const data of encrypted) {
    const algorithm = elementsByLocal(data, "EncryptionMethod")[0]?.getAttribute("Algorithm") ?? "";
    const uri = elementsByLocal(data, "CipherReference")[0]?.getAttribute("URI") ?? "";
    const path = uri.replace(/^\/+/, "");
    if (FONT_ALGORITHMS.has(algorithm) && isFontPath(path)) continue;
    throw new ProtectedBookError();
  }
}

type ManifestItem = {
  id: string;
  href: string;
  path: string;
  mediaType: string;
  properties: string;
};

function isHtmlItem(item: ManifestItem): boolean {
  return HTML_MEDIA.test(item.mediaType) || /\.x?html?$/i.test(item.href);
}

function bookKey(identifier: string, title: string, paths: string[]): string {
  const trimmed = identifier.trim();
  if (trimmed) return `id:${trimmed}`;
  return `fp:${hashText(`${title}\n${paths.join("\n")}`)}`;
}

function hashText(value: string): string {
  let hash = 2166136261;
  for (let i = 0; i < value.length; i++) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16);
}

function parseNav(doc: Document, navFile: string, spineByPath: Map<string, number>): TocEntry[] {
  const navs = elementsByLocal(doc, "nav");
  const nav =
    navs.find((el) => {
      const type = (
        el.getAttribute("epub:type") ||
        el.getAttributeNS("http://www.idpf.org/2007/ops", "type") ||
        ""
      ).toLowerCase();
      return (
        type.split(/\s+/).includes("toc") ||
        (el.getAttribute("role") || "").toLowerCase() === "doc-toc"
      );
    }) ?? navs[0];
  const list = nav ? elementsByLocal(nav, "ol")[0] : null;
  if (!nav || !list || !nav.contains(list)) return [];

  const walk = (ol: Element, depth: number): TocEntry[] => {
    const entries: TocEntry[] = [];
    for (const item of ol.children) {
      if (item.localName !== "li") continue;
      const link = directChild(item, "a") ?? directChild(item, "span");
      if (link?.localName === "a") {
        const href = link.getAttribute("href") || "";
        const title = link.textContent?.replace(/\s+/g, " ").trim() || "Chapter";
        const target = resolveHref(navFile, href);
        const chapter = spineByPath.get(target.path);
        if (chapter !== undefined && title) {
          entries.push({ title, chapter, fragment: target.fragment, depth });
        }
      }
      const nested = directChild(item, "ol");
      if (nested) entries.push(...walk(nested, depth + 1));
    }
    return entries;
  };

  return walk(list, 0);
}

function parseNcx(doc: Document, ncxFile: string, spineByPath: Map<string, number>): TocEntry[] {
  const map = elementsByLocal(doc, "navMap")[0];
  if (!map) return [];

  const walk = (parent: Element, depth: number): TocEntry[] => {
    const entries: TocEntry[] = [];
    for (const point of parent.children) {
      if (point.localName !== "navPoint") continue;
      const label = directChild(point, "navLabel");
      const content = directChild(point, "content");
      const title = (label ? directChild(label, "text") : null)?.textContent?.replace(/\s+/g, " ").trim();
      const src = content?.getAttribute("src") || "";
      if (title && src) {
        const target = resolveHref(ncxFile, src);
        const chapter = spineByPath.get(target.path);
        if (chapter !== undefined) {
          entries.push({ title, chapter, fragment: target.fragment, depth });
        }
      }
      entries.push(...walk(point, depth + 1));
    }
    return entries;
  };

  return walk(map, 0);
}

function titleForChapter(index: number, toc: TocEntry[]): string {
  return (
    toc.find((entry) => entry.chapter === index && !entry.fragment)?.title ||
    toc.find((entry) => entry.chapter === index)?.title ||
    `Chapter ${index + 1}`
  );
}

export async function openEpub(data: ArrayBuffer | Uint8Array): Promise<OpenBook> {
  const archive = openZip(toArrayBuffer(data));
  await assertNoDrm(archive);

  if (!archive.entries.has("META-INF/container.xml")) {
    throw new Error("That file is not an EPUB.");
  }
  const container = parseXml(await readText(archive, "META-INF/container.xml"));
  const rootfile = elementsByLocal(container, "rootfile")[0];
  const opfPath = rootfile?.getAttribute("full-path")?.trim() ?? "";
  if (!opfPath || !archive.entries.has(opfPath)) throw new Error("That file is not an EPUB.");

  const opf = parseXml(await readText(archive, opfPath));
  const packageEl = elementsByLocal(opf, "package")[0] ?? opf.documentElement;
  const metadata = elementsByLocal(opf, "metadata")[0] ?? packageEl;
  const title = textOf(metadata, "title") || "Untitled book";
  const uniqueId = packageEl.getAttribute("unique-identifier");
  const identifiers = elementsByLocal(metadata, "identifier");
  const identifier =
    (uniqueId ? identifiers.find((el) => el.getAttribute("id") === uniqueId) : undefined)?.textContent?.trim() ||
    identifiers[0]?.textContent?.trim() ||
    "";

  const manifest = new Map<string, ManifestItem>();
  for (const item of elementsByLocal(opf, "item")) {
    const id = item.getAttribute("id") || "";
    const href = item.getAttribute("href") || "";
    if (!id || !href) continue;
    const path = resolveHref(opfPath, href).path;
    manifest.set(id, {
      id,
      href,
      path,
      mediaType: item.getAttribute("media-type") || "",
      properties: item.getAttribute("properties") || "",
    });
  }

  const spine = elementsByLocal(opf, "spine")[0];
  const chapters: { id: string; path: string; href: string; size: number }[] = [];
  for (const ref of spine ? elementsByLocal(spine, "itemref") : []) {
    if ((ref.getAttribute("linear") || "yes").toLowerCase() === "no") continue;
    const item = manifest.get(ref.getAttribute("idref") || "");
    if (!item || !isHtmlItem(item)) continue;
    const entry = archive.entries.get(item.path);
    if (!entry) throw new Error("That EPUB is missing a chapter.");
    chapters.push({
      id: item.id,
      path: item.path,
      href: item.href,
      size: entry.uncompressedSize,
    });
  }
  if (chapters.length === 0) throw new Error("That EPUB has no readable chapters.");

  const spineByPath = new Map(chapters.map((chapter, index) => [chapter.path, index]));
  const toc = await readToc(archive, opf, opfPath, manifest, spine, spineByPath);
  const spineChapters: SpineChapter[] = chapters.map((chapter, index) => ({
    index,
    path: chapter.path,
    href: chapter.href,
    title: titleForChapter(index, toc),
    size: chapter.size,
  }));

  const book: OpenBook = {
    format: "epub",
    key: bookKey(identifier, title, spineChapters.map((chapter) => chapter.path)),
    title,
    chapters: spineChapters,
    toc: toc.length > 0 ? toc : spineChapters.map((chapter) => ({
      title: chapter.title,
      chapter: chapter.index,
      fragment: null,
      depth: 0,
    })),
    async loadChapter(index: number): Promise<LoadedChapter> {
      const chapter = spineChapters[index];
      if (!chapter) throw new Error("That chapter is missing.");
      const html = await readText(archive, chapter.path);
      const parsed = chapterDocument(html);
      return { index, model: parsed.model, anchors: parsed.anchors };
    },
  };
  return book;
}

async function readToc(
  archive: ZipArchive,
  opf: Document,
  opfPath: string,
  manifest: Map<string, ManifestItem>,
  spine: Element | undefined,
  spineByPath: Map<string, number>,
): Promise<TocEntry[]> {
  const navItem = [...manifest.values()].find(
    (item) => item.properties.split(/\s+/).includes("nav") && isHtmlItem(item),
  );
  if (navItem && archive.entries.has(navItem.path)) {
    try {
      const text = await readText(archive, navItem.path);
      const xhtml = parser().parseFromString(text, "application/xhtml+xml");
      const doc =
        xhtml.getElementsByTagName("parsererror").length === 0
          ? xhtml
          : parser().parseFromString(text, "text/html");
      const entries = parseNav(doc, navItem.path, spineByPath);
      if (entries.length > 0) return entries;
    } catch {
      // An unreadable nav document falls through to the NCX contents.
    }
  }

  const tocId = spine?.getAttribute("toc") || "";
  const ncxItem =
    (tocId ? manifest.get(tocId) : undefined) ||
    [...manifest.values()].find((item) => /ncx/i.test(item.mediaType) || item.href.toLowerCase().endsWith(".ncx"));
  if (!ncxItem || !archive.entries.has(ncxItem.path)) return [];
  const ncx = parseXml(await readText(archive, ncxItem.path));
  return parseNcx(ncx, ncxItem.path, spineByPath);
}

export const epubFormat: BookFormatModule = {
  id: "epub",
  match(file) {
    return classifyFile(file) === "epub";
  },
  open: openEpub,
};
