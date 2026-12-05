/**
 * @vitest-environment jsdom
 */
import { describe, expect, it } from "vitest";
import { openAt } from "../session";
import { resumePosition, saveBookPosition, type StorageLike } from "../positions";
import { ProtectedBookError } from "../types";
import { buildZip } from "./make-zip";
import { openEpub } from "./open";

const CHAPTER_ONE = `<?xml version="1.0" encoding="utf-8"?>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops">
<body>
  <h1 id="c1">Chapter One</h1>
  <p>Alpha has <b>bold</b> and <i>italic</i> words.</p>
  <p>See <img alt="rabbit" src="rabbit.png"/> the <a href="https://example.com/guide">docs</a> today.</p>
  <p>Note<a epub:type="noteref" href="#n1">1</a> here.</p>
  <aside epub:type="footnote" id="n1"><p>Secret note.</p></aside>
  <script>var leaked = true;</script>
  <style>.secret { color: red; }</style>
</body>
</html>`;

const CHAPTER_TWO = `<?xml version="1.0" encoding="utf-8"?>
<html xmlns="http://www.w3.org/1999/xhtml">
<body>
  <h2 id="c2">Chapter Two</h2>
  <p>Beta continues after the break.</p>
</body>
</html>`;

function containerXml() {
  return `<?xml version="1.0"?>
<container xmlns="urn:oasis:names:tc:opendocument:xmlns:container" version="1.0">
  <rootfiles>
    <rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/>
  </rootfiles>
</container>`;
}

function opf(options: { nav: boolean; ncx: boolean }) {
  const navItem = options.nav
    ? `<item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>`
    : "";
  const ncxItem = options.ncx
    ? `<item id="ncx" href="toc.ncx" media-type="application/x-dtbncx+xml"/>`
    : "";
  const tocAttr = options.ncx && !options.nav ? ` toc="ncx"` : "";
  return `<?xml version="1.0" encoding="utf-8"?>
<package xmlns="http://www.idpf.org/2007/opf" unique-identifier="uid" version="3.0">
  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
    <dc:identifier id="uid">urn:test:sample</dc:identifier>
    <dc:title>Sample Book</dc:title>
    <dc:language>en</dc:language>
  </metadata>
  <manifest>
    ${navItem}
    ${ncxItem}
    <item id="cover" href="cover.xhtml" media-type="application/xhtml+xml"/>
    <item id="c1" href="chapter1.xhtml" media-type="application/xhtml+xml"/>
    <item id="c2" href="chapter2.xhtml" media-type="application/xhtml+xml"/>
  </manifest>
  <spine${tocAttr}>
    <itemref idref="cover" linear="no"/>
    <itemref idref="c1"/>
    <itemref idref="c2"/>
  </spine>
</package>`;
}

const NAV = `<?xml version="1.0" encoding="utf-8"?>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops">
<body>
  <nav epub:type="toc">
    <ol>
      <li><a href="chapter1.xhtml">Chapter One</a></li>
      <li><a href="chapter2.xhtml#c2">Chapter Two</a>
        <ol><li><a href="chapter2.xhtml#c2">The break</a></li></ol>
      </li>
    </ol>
  </nav>
</body>
</html>`;

const NCX = `<?xml version="1.0" encoding="utf-8"?>
<ncx xmlns="http://www.daisy.org/z3986/2005/ncx/" version="2005-1">
  <navMap>
    <navPoint id="n1">
      <navLabel><text>Letter 1</text></navLabel>
      <content src="chapter1.xhtml#c1"/>
    </navPoint>
    <navPoint id="n2">
      <navLabel><text>Letter 2</text></navLabel>
      <content src="chapter2.xhtml"/>
    </navPoint>
  </navMap>
</ncx>`;

const COVER = `<?xml version="1.0"?><html xmlns="http://www.w3.org/1999/xhtml"><body><img src="cover.jpg" alt="cover"/></body></html>`;

async function sampleEpub(options?: { method?: 0 | 8; toc?: "nav" | "ncx"; extra?: { name: string; data: string }[] }) {
  const toc = options?.toc ?? "nav";
  const method = options?.method ?? 0;
  const files = [
    { name: "mimetype", data: "application/epub+zip", method: 0 as const },
    { name: "META-INF/container.xml", data: containerXml(), method },
    {
      name: "OEBPS/content.opf",
      data: opf({ nav: toc === "nav", ncx: toc === "ncx" }),
      method,
    },
    { name: "OEBPS/cover.xhtml", data: COVER, method },
    { name: "OEBPS/chapter1.xhtml", data: CHAPTER_ONE, method },
    { name: "OEBPS/chapter2.xhtml", data: CHAPTER_TWO, method },
    { name: "OEBPS/junk.xhtml", data: "<html><not-xml", method },
    ...(options?.extra ?? []).map((file) => ({ ...file, method })),
  ];
  if (toc === "nav") files.push({ name: "OEBPS/nav.xhtml", data: NAV, method });
  if (toc === "ncx") files.push({ name: "OEBPS/toc.ncx", data: NCX, method });
  return buildZip(files);
}

function memoryStorage(): StorageLike {
  const values = new Map<string, string>();
  return {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => {
      values.set(key, value);
    },
  };
}

describe("openEpub", () => {
  it("reads the spine and table of contents, then one chapter at a time", async () => {
    const book = await openEpub(await sampleEpub());
    expect(book.title).toBe("Sample Book");
    expect(book.key).toBe("id:urn:test:sample");
    expect(book.chapters.map((chapter) => chapter.title)).toEqual(["Chapter One", "Chapter Two"]);
    expect(book.toc.map((entry) => entry.title)).toEqual(["Chapter One", "Chapter Two", "The break"]);
    expect(book.toc[2]).toMatchObject({ chapter: 1, fragment: "c2", depth: 1 });

    const first = await book.loadChapter(0);
    expect(first.model.words.map((word) => word.text)).toEqual([
      "Chapter",
      "One",
      "Alpha",
      "has",
      "bold",
      "and",
      "italic",
      "words.",
      "See",
      "the",
      "docs",
      "today.",
      "Note",
      "here.",
    ]);
    expect(first.model.words.find((word) => word.text === "bold")?.format.bold).toBe(true);
    expect(first.model.words.find((word) => word.text === "italic")?.format.italic).toBe(true);
    expect(first.model.words.find((word) => word.text === "Chapter")?.format.heading).toBe(1);
    expect(first.model.words.find((word) => word.text === "docs")?.format.link).toBe(false);
    expect(first.anchors.c1).toBe(0);
    expect(first.model.words.map((word) => word.text)).not.toContain("rabbit");
    expect(first.model.words.map((word) => word.text)).not.toContain("leaked");
    expect(first.model.words.map((word) => word.text)).not.toContain("Secret");

    const second = await book.loadChapter(1);
    expect(second.model.words.map((word) => word.text)).toEqual([
      "Chapter",
      "Two",
      "Beta",
      "continues",
      "after",
      "the",
      "break.",
    ]);
    expect(second.anchors.c2).toBe(0);
  });

  it("reads an NCX table of contents and a deflated chapter", async () => {
    const stored = await openEpub(await sampleEpub({ toc: "ncx" }));
    expect(stored.toc.map((entry) => entry.title)).toEqual(["Letter 1", "Letter 2"]);
    const deflated = await openEpub(await sampleEpub({ toc: "ncx", method: 8 }));
    const chapter = await deflated.loadChapter(0);
    expect(chapter.model.words[0].text).toBe("Chapter");
    expect(chapter.model.words.some((word) => word.text === "bold" && word.format.bold)).toBe(true);
  });

  it("resumes the saved chapter and word", async () => {
    const book = await openEpub(await sampleEpub());
    const storage = memoryStorage();
    saveBookPosition(book.key, { chapter: 1, word: 3 }, storage, 5);
    const place = resumePosition(book.key, book.chapters.length, storage);
    const resumed = await openAt(book, new Map(), place);
    expect(resumed.chapter).toBe(1);
    expect(resumed.loaded.model.words[resumed.word].text).toBe("continues");

    saveBookPosition("id:other-book", { chapter: 1, word: 1 }, storage, 6);
    expect(resumePosition(book.key, book.chapters.length, storage)).toEqual({ chapter: 1, word: 3 });
  });

  it("refuses a DRM-protected book and still opens font obfuscation", async () => {
    const drm = await sampleEpub({
      extra: [
        {
          name: "META-INF/encryption.xml",
          data: `<?xml version="1.0"?>
<encryption xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
  <EncryptedData xmlns="http://www.w3.org/2001/04/xmlenc#">
    <EncryptionMethod Algorithm="http://www.w3.org/2001/04/xmlenc#aes128-cbc"/>
    <CipherData><CipherReference URI="OEBPS/chapter1.xhtml"/></CipherData>
  </EncryptedData>
</encryption>`,
        },
      ],
    });
    await expect(openEpub(drm)).rejects.toBeInstanceOf(ProtectedBookError);

    const rights = await sampleEpub({
      extra: [{ name: "META-INF/rights.xml", data: "<rights xmlns='http://ns.adobe.com/adept'/>" }],
    });
    await expect(openEpub(rights)).rejects.toBeInstanceOf(ProtectedBookError);

    const fonts = await sampleEpub({
      extra: [
        { name: "OEBPS/fonts/book.otf", data: "font-bytes" },
        {
          name: "META-INF/encryption.xml",
          data: `<?xml version="1.0"?>
<encryption xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
  <EncryptedData xmlns="http://www.w3.org/2001/04/xmlenc#">
    <EncryptionMethod Algorithm="http://www.idpf.org/2008/embedding"/>
    <CipherData><CipherReference URI="OEBPS/fonts/book.otf"/></CipherData>
  </EncryptedData>
</encryption>`,
        },
      ],
    });
    const opened = await openEpub(fonts);
    expect((await opened.loadChapter(0)).model.words.length).toBeGreaterThan(0);
  });

  it("rejects a file that is not an epub", async () => {
    const bytes = new TextEncoder().encode("not a book");
    await expect(openEpub(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength))).rejects.toThrow(
      /EPUB/,
    );
  });
});
