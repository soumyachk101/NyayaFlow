/**
 * [INPUT]: Reads a bounded ZIP Blob and ZIP32 local and central headers.
 * [OUTPUT]: Returns regular files in memory after path, type, size and CRC checks.
 * [POS]: Feeds verified entry names to comparison before any object can collapse duplicates.
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
import { Inflate } from "fflate";
import { EvidenceError, limits } from "./manifest";

export interface NamedBlob { path: string; file: Blob }

const decoder = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });
const manifestName = "evidence-manifest.json";
const unsafePath = /[\\:%\u0000-\u001f\u007f-\u009f\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069\ufeff]/u;

export function assertSafePath(path: string): void {
  if (path.length > 240 || unsafePath.test(path) || path.split("/").some((part) => !part || part === "." || part === "..")) {
    throw new EvidenceError("Unsafe file path. Choose files with plain relative names.");
  }
}

export function pathKey(path: string): string {
  return path.normalize("NFC").toLowerCase();
}

interface ZipEntry {
  name: string;
  directory: boolean;
  flags: number;
  method: number;
  crc: number;
  compressed: number;
  size: number;
  local: number;
  start: number;
}

function invalid(): never {
  throw new EvidenceError("Invalid ZIP. The file is damaged or uses an unsupported ZIP feature.");
}

function readDirectory(bytes: Uint8Array): ZipEntry[] {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const u16 = (pos: number) => view.getUint16(pos, true);
  const u32 = (pos: number) => view.getUint32(pos, true);
  let end = bytes.length - 22;
  const first = Math.max(0, end - 65535);
  for (; end >= first; end--) {
    if (u32(end) === 0x06054b50 && end + 22 + u16(end + 20) === bytes.length) break;
  }
  if (end < first || u16(end + 4) || u16(end + 6) || u16(end + 8) !== u16(end + 10)) invalid();
  const count = u16(end + 10);
  if (!count || count > limits.archiveEntries) throw new EvidenceError("ZIP entry count is outside the allowed range (1–32).");
  const central = u32(end + 16);
  if (central + u32(end + 12) !== end) invalid();

  function extras(start: number, size: number) {
    const stop = start + size;
    for (let pos = start; pos < stop;) {
      if (pos + 4 > stop) invalid();
      const field = u16(pos);
      // ZIP64, alternate path and link-bearing Unix fields change how readers interpret entries.
      if ([0x0001, 0x7075, 0x000d, 0x756e].includes(field)) invalid();
      pos += 4 + u16(pos + 2);
      if (pos > stop) invalid();
    }
  }

  const entries: ZipEntry[] = [];
  const names = new Map<string, boolean>();
  let pos = central;
  let total = 0;
  for (let i = 0; i < count; i++) {
    if (pos + 46 > end || u32(pos) !== 0x02014b50) invalid();
    const flags = u16(pos + 8);
    const method = u16(pos + 10);
    const crc = u32(pos + 16);
    const compressed = u32(pos + 20);
    const size = u32(pos + 24);
    const nameLength = u16(pos + 28);
    const extraLength = u16(pos + 30);
    const next = pos + 46 + nameLength + extraLength + u16(pos + 32);
    if (next > end || !nameLength || nameLength > 960 || u16(pos + 34) || (flags & ~0x080e) || (method !== 0 && method !== 8)) invalid();
    const name = decoder.decode(bytes.subarray(pos + 46, pos + 46 + nameLength));
    const directory = name.endsWith("/");
    const path = directory ? name.slice(0, -1) : name;
    assertSafePath(path);
    const key = pathKey(path);
    if (names.has(key)) throw new EvidenceError("Duplicate ZIP entry name.");
    names.set(key, directory);
    const attributes = u32(pos + 38);
    const type = (attributes >>> 28) & 15;
    if ((type && type !== (directory ? 4 : 8)) || (attributes & 0x0408) || (!directory && (attributes & 16))) {
      throw new EvidenceError("Invalid ZIP entry type. Only regular files and directories are allowed.");
    }
    if (directory && size) invalid();
    if (method === 0 && compressed !== size) invalid();
    if (size > (name === manifestName ? limits.manifest : limits.evidenceFile) || (total += size) > limits.expandedTotal) {
      throw new EvidenceError("ZIP uncompressed size exceeds the verifier limit.");
    }
    if (size > Math.max(1, compressed) * limits.compressionRatio) throw new EvidenceError("ZIP compression ratio exceeds the verifier limit.");
    extras(pos + 46 + nameLength, extraLength);
    entries.push({ name, flags, method, crc, compressed, size, local: u32(pos + 42), directory, start: 0 });
    pos = next;
  }
  if (pos !== end) invalid();
  for (const key of names.keys()) {
    let slash = key.indexOf("/");
    while (slash !== -1) {
      if (names.get(key.slice(0, slash)) === false) invalid();
      slash = key.indexOf("/", slash + 1);
    }
  }

  // Require central records to account for every local header and payload, including descriptors.
  entries.sort((a, b) => a.local - b.local);
  let cursor = 0;
  for (const entry of entries) {
    const local = entry.local;
    if (local !== cursor || local + 30 > central || u32(local) !== 0x04034b50) invalid();
    if (u16(local + 6) !== entry.flags || u16(local + 8) !== entry.method) invalid();
    const nameLength = u16(local + 26);
    const extraLength = u16(local + 28);
    entry.start = local + 30 + nameLength + extraLength;
    cursor = entry.start + entry.compressed;
    if (cursor > central || nameLength > 960 || decoder.decode(bytes.subarray(local + 30, local + 30 + nameLength)) !== entry.name) invalid();
    extras(local + 30 + nameLength, extraLength);
    const expected = [entry.crc, entry.compressed, entry.size];
    for (const [i, value] of expected.entries()) {
      const localValue = u32(local + 14 + 4 * i);
      if (localValue !== value && (!(entry.flags & 8) || localValue !== 0)) invalid();
    }
    if (entry.flags & 8) {
      if (cursor + 12 > central) invalid();
      if (u32(cursor) === 0x08074b50) cursor += 4;
      if (cursor + 12 > central || expected.some((value, i) => u32(cursor + 4 * i) !== value)) invalid();
      cursor += 12;
    }
  }
  if (cursor !== central) invalid();
  return entries;
}

const crcTable = Uint32Array.from({ length: 256 }, (_, index) => {
  let value = index;
  for (let bit = 0; bit < 8; bit++) value = (value >>> 1) ^ ((value & 1) ? 0xedb88320 : 0);
  return value >>> 0;
});

export async function readZip(file: Blob): Promise<NamedBlob[]> {
  if (file.size > limits.archive) throw new EvidenceError("The ZIP exceeds 24 MiB.");
  try {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const entries = readDirectory(bytes);
    const files: NamedBlob[] = [];
    let total = 0;
    for (const entry of entries) {
      const payload = bytes.subarray(entry.start, entry.start + entry.compressed);
      const output = new Uint8Array(entry.size);
      let emitted = 0;
      let crc = 0xffffffff;
      const accept = (chunk: Uint8Array) => {
        const next = emitted + chunk.length;
        total += chunk.length;
        if (next > entry.size || total > limits.expandedTotal || next > limits.compressionRatio * Math.max(1, payload.length)) {
          throw new EvidenceError("ZIP output exceeds its declared size or the verifier limit.");
        }
        output.set(chunk, emitted);
        emitted = next;
        for (const byte of chunk) crc = (crc >>> 8) ^ crcTable[(crc ^ byte) & 255];
      };
      if (entry.method === 0) {
        accept(payload);
      } else {
        if (!payload.length) invalid();
        const inflate = new Inflate(accept);
        // A short input slice also bounds fflate's temporary output before its callback runs.
        for (let offset = 0; offset < payload.length; offset += 1024) {
          const end = Math.min(offset + 1024, payload.length);
          inflate.push(payload.subarray(offset, end), end === payload.length);
        }
      }
      if (emitted !== entry.size || ((crc ^ 0xffffffff) >>> 0) !== entry.crc) invalid();
      if (!entry.directory) files.push({ path: entry.name, file: new Blob([output]) });
    }
    return files;
  } catch (error) {
    if (error instanceof EvidenceError) throw error;
    return invalid();
  }
}
