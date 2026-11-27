/**
 * [INPUT]: Reads bounded bytes and the multipart boundary from a browser POST.
 * [OUTPUT]: Splits form parts without decoding or normalizing the original payload.
 * [POS]: Preserves pasted text bytes for digest and fixture comparison.
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
import { check, utf8 } from "./http";

export interface FormPart {
  name: string;
  file: boolean;
  mime?: string;
  bytes: Buffer;
}

export function boundaryFor(contentType: string | null) {
  const match = /^multipart\/form-data\s*;\s*boundary=(?:"([A-Za-z0-9'()+_,./:=? -]{1,70})"|([A-Za-z0-9'()+_,./:=?-]{1,70}))\s*$/i.exec(contentType ?? "");
  check(match, "UNSUPPORTED_MEDIA");
  return match[1] ?? match[2];
}

function attributes(header: string) {
  let disposition: string | undefined;
  let mime: string | undefined;
  for (const line of header.split("\r\n")) {
    const split = line.indexOf(":");
    check(split > 0);
    const key = line.slice(0, split).toLowerCase();
    const value = line.slice(split + 1).trim();
    if (key === "content-disposition" && disposition === undefined) disposition = value;
    else if (key === "content-type" && mime === undefined) mime = value.toLowerCase();
    else check(false);
  }
  const match = /^form-data;\s*name="([a-zA-Z\[\]]+)"(?:;\s*filename="[^"\r\n]*")?$/i.exec(disposition ?? "");
  check(match);
  return { name: match[1], file: /;\s*filename=/i.test(disposition!), mime };
}

export function splitForm(body: Buffer, boundary: string): FormPart[] {
  const start = Buffer.from("--" + boundary);
  const separator = Buffer.from("\r\n--" + boundary);
  const parts: FormPart[] = [];
  check(body.subarray(0, start.length).equals(start));
  let offset = start.length;
  while (body.toString("latin1", offset, offset + 2) !== "--") {
    check(parts.length < 14, "TOO_LARGE");
    check(body.toString("latin1", offset, offset + 2) === "\r\n");
    const headerStart = offset + 2;
    const headerEnd = body.subarray(headerStart, headerStart + 4096).indexOf("\r\n\r\n");
    check(headerEnd >= 0);
    const fields = attributes(body.toString("latin1", headerStart, headerStart + headerEnd));
    const payload = headerStart + headerEnd + 4;
    let next = body.indexOf(separator, payload);
    while (next !== -1) {
      const suffix = body.toString("latin1", next + separator.length, next + separator.length + 2);
      if (suffix === "\r\n" || suffix === "--") break;
      next = body.indexOf(separator, next + separator.length);
    }
    check(next !== -1);
    parts.push({ ...fields, bytes: body.subarray(payload, next) });
    offset = next + separator.length;
  }
  const tail = body.subarray(offset + 2);
  check(tail.length === 0 || (tail.length === 2 && tail.toString() === "\r\n"));
  return parts;
}

export function field(parts: FormPart[], name: string) {
  const matches = parts.filter(part => part.name === name);
  check(matches.length <= 1);
  if (!matches.length) return undefined;
  const part = matches[0];
  check(!part.file && !part.mime && part.bytes.length <= (name === "metadata" ? 8192 : 128));
  return utf8(part.bytes);
}
