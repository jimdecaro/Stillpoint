import { normalizePath } from "../paths";

export type ZipEntry = {
  name: string;
  method: number;
  compressedSize: number;
  uncompressedSize: number;
  localOffset: number;
  encrypted: boolean;
  directory: boolean;
};

export type ZipArchive = {
  entries: Map<string, ZipEntry>;
  read(name: string): Promise<Uint8Array>;
};

const LOCAL_SIGNATURE = 0x04034b50;
const CENTRAL_SIGNATURE = 0x02014b50;
const EOCD_SIGNATURE = 0x06054b50;

function u16(bytes: Uint8Array, offset: number): number {
  return bytes[offset] | (bytes[offset + 1] << 8);
}

function u32(bytes: Uint8Array, offset: number): number {
  return (
    (bytes[offset] |
      (bytes[offset + 1] << 8) |
      (bytes[offset + 2] << 16) |
      (bytes[offset + 3] << 24)) >>>
    0
  );
}

function findEocd(bytes: Uint8Array): number {
  const min = Math.max(0, bytes.length - (22 + 0xffff));
  for (let offset = bytes.length - 22; offset >= min; offset--) {
    if (u32(bytes, offset) === EOCD_SIGNATURE) return offset;
  }
  throw new Error("That file is not a valid EPUB archive.");
}

function zipName(bytes: Uint8Array, offset: number, length: number): string {
  const raw = bytes.subarray(offset, offset + length);
  return new TextDecoder("utf-8").decode(raw).replace(/\\/g, "/");
}

export function openZip(data: ArrayBuffer): ZipArchive {
  const bytes = new Uint8Array(data);
  if (bytes.length < 22) throw new Error("That file is not a valid EPUB archive.");
  const eocd = findEocd(bytes);
  const count = u16(bytes, eocd + 10);
  const offset = u32(bytes, eocd + 16);
  if (count === 0xffff || offset === 0xffffffff) {
    throw new Error("This EPUB uses a zip feature Stillpoint can't read.");
  }

  const entries = new Map<string, ZipEntry>();
  let cursor = offset;
  for (let index = 0; index < count; index++) {
    if (cursor + 46 > bytes.length || u32(bytes, cursor) !== CENTRAL_SIGNATURE) {
      throw new Error("That file is not a valid EPUB archive.");
    }
    const flags = u16(bytes, cursor + 8);
    const method = u16(bytes, cursor + 10);
    const compressedSize = u32(bytes, cursor + 20);
    const uncompressedSize = u32(bytes, cursor + 24);
    const nameLength = u16(bytes, cursor + 28);
    const extraLength = u16(bytes, cursor + 30);
    const commentLength = u16(bytes, cursor + 32);
    const localOffset = u32(bytes, cursor + 42);
    if (
      compressedSize === 0xffffffff ||
      uncompressedSize === 0xffffffff ||
      localOffset === 0xffffffff
    ) {
      throw new Error("This EPUB uses a zip feature Stillpoint can't read.");
    }
    const name = normalizePath(zipName(bytes, cursor + 46, nameLength));
    if (name) {
      entries.set(name, {
        name,
        method,
        compressedSize,
        uncompressedSize,
        localOffset,
        encrypted: (flags & 1) === 1,
        directory: name.endsWith("/"),
      });
    }
    cursor += 46 + nameLength + extraLength + commentLength;
  }

  return {
    entries,
    async read(name: string) {
      const entry = entries.get(normalizePath(name));
      if (!entry || entry.directory) throw new Error(`Missing ${name}`);
      if (entry.encrypted) throw new Error(`Protected entry ${name}`);
      if (entry.localOffset + 30 > bytes.length || u32(bytes, entry.localOffset) !== LOCAL_SIGNATURE) {
        throw new Error("That file is not a valid EPUB archive.");
      }
      const nameLength = u16(bytes, entry.localOffset + 26);
      const extraLength = u16(bytes, entry.localOffset + 28);
      const start = entry.localOffset + 30 + nameLength + extraLength;
      const end = start + entry.compressedSize;
      if (end > bytes.length) throw new Error("That file is not a valid EPUB archive.");
      const slice = bytes.slice(start, end);
      if (entry.method === 0) return slice;
      if (entry.method === 8) return inflateRaw(slice);
      throw new Error(`This EPUB compresses a file in a way Stillpoint can't read.`);
    },
  };
}

async function inflateRaw(data: Uint8Array): Promise<Uint8Array> {
  const source = new ReadableStream({
    start(controller) {
      controller.enqueue(new Uint8Array(data));
      controller.close();
    },
  });
  const stream = source.pipeThrough(
    new DecompressionStream("deflate-raw") as unknown as ReadableWritablePair<Uint8Array, Uint8Array>,
  );
  return new Uint8Array(await new Response(stream).arrayBuffer());
}
