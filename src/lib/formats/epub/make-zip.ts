/** Test helper that builds an uncompressed or deflated zip. Not used by the app. */

type ZipInput = {
  name: string;
  data: Uint8Array;
  method: 0 | 8;
};

function u16(value: number): number[] {
  return [value & 0xff, (value >> 8) & 0xff];
}

function u32(value: number): number[] {
  return [value & 0xff, (value >> 8) & 0xff, (value >> 16) & 0xff, (value >> 24) & 0xff];
}

function crc32(data: Uint8Array): number {
  let crc = ~0;
  for (const byte of data) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  return ~crc >>> 0;
}

function concat(parts: Uint8Array[]): Uint8Array {
  const size = parts.reduce((sum, part) => sum + part.length, 0);
  const out = new Uint8Array(size);
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
}

async function deflateRaw(data: Uint8Array): Promise<Uint8Array> {
  const source = new ReadableStream({
    start(controller) {
      controller.enqueue(new Uint8Array(data));
      controller.close();
    },
  });
  const stream = source.pipeThrough(
    new CompressionStream("deflate-raw") as unknown as ReadableWritablePair<Uint8Array, Uint8Array>,
  );
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

export async function buildZip(
  files: { name: string; data: string | Uint8Array; method?: 0 | 8 }[],
): Promise<Uint8Array> {
  const encoded: ZipInput[] = [];
  for (const file of files) {
    const data = typeof file.data === "string" ? new TextEncoder().encode(file.data) : file.data;
    const method = file.method ?? 0;
    encoded.push({
      name: file.name,
      data: method === 8 ? await deflateRaw(data) : data,
      method,
    });
    encoded[encoded.length - 1] = {
      name: file.name,
      method,
      data: encoded[encoded.length - 1].data,
    };
  }

  const sources = files.map((file) =>
    typeof file.data === "string" ? new TextEncoder().encode(file.data) : file.data,
  );

  const parts: Uint8Array[] = [];
  const locals: { name: Uint8Array; crc: number; method: number; compressed: Uint8Array; rawSize: number; offset: number }[] = [];
  let offset = 0;
  encoded.forEach((file, index) => {
    const name = new TextEncoder().encode(file.name);
    const raw = sources[index];
    const crc = crc32(raw);
    const local = new Uint8Array([
      ...u32(0x04034b50),
      ...u16(20),
      ...u16(0),
      ...u16(file.method),
      ...u16(0),
      ...u16(0),
      ...u32(crc),
      ...u32(file.data.length),
      ...u32(raw.length),
      ...u16(name.length),
      ...u16(0),
    ]);
    parts.push(local, name, file.data);
    locals.push({
      name,
      crc,
      method: file.method,
      compressed: file.data,
      rawSize: raw.length,
      offset,
    });
    offset += local.length + name.length + file.data.length;
  });

  const cdStart = offset;
  const central: Uint8Array[] = [];
  for (const file of locals) {
    const header = new Uint8Array([
      ...u32(0x02014b50),
      ...u16(20),
      ...u16(20),
      ...u16(0),
      ...u16(file.method),
      ...u16(0),
      ...u16(0),
      ...u32(file.crc),
      ...u32(file.compressed.length),
      ...u32(file.rawSize),
      ...u16(file.name.length),
      ...u16(0),
      ...u16(0),
      ...u16(0),
      ...u16(0),
      ...u32(0),
      ...u32(file.offset),
    ]);
    central.push(header, file.name);
    offset += header.length + file.name.length;
  }

  const eocd = new Uint8Array([
    ...u32(0x06054b50),
    ...u16(0),
    ...u16(0),
    ...u16(locals.length),
    ...u16(locals.length),
    ...u32(offset - cdStart),
    ...u32(cdStart),
    ...u16(0),
  ]);
  return concat([...parts, ...central, eocd]);
}
