/**
 * [INPUT]: Uses local files, fixed SHA-256 vectors and small ZIP fixtures.
 * [OUTPUT]: Specifies capture, custody projection, manifest validation and file comparison behavior.
 * [POS]: Exercises the public evidence API used by intake, export and /verify.
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
import { zipSync } from "fflate";
import { describe, expect, it } from "vitest";
import {
  buildManifest, captureEvidence, parseManifest, readManifest, recordCapture, recordExport,
  recordHash, recordReview, sha256, verifyFiles, verifyZip,
} from "@/lib/evidence";

const abcDigest = "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad";
const emptyDigest = "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855";
const encoder = new TextEncoder();

function chat(text: string, name = "chat.txt") {
  return new File([text], name, { type: "text/plain" });
}

async function captureChat() {
  const file = chat("abc");
  const item = await captureEvidence("E4", file);
  const record = { caseId: "NF-01", revision: 2, evidence: [item] };
  const manifest = buildManifest(record, ["E4"], [recordCapture(item), recordHash(item)]);
  return { file, item, record, manifest };
}

function zip(files: Record<string, Uint8Array>, level: 0 | 6 = 0) {
  return new Blob([Uint8Array.from(zipSync(files, { level }))]);
}

describe("evidence capture and manifest", () => {
  it.each([["", emptyDigest], ["abc", abcDigest]])("hashes the exact bytes of %j", async (text, digest) => {
    expect(await sha256(new Blob([text]))).toBe(digest);
  });

  it("generates the path from the ID and binds byte length, lowercase digest and capture time", async () => {
    const text = "₹\r\n";
    const file = chat(text, "private/chat.txt");
    const item = await captureEvidence("E4", file);
    expect(item).toMatchObject({ filename: "chat.txt", size: 5, timeSource: "device_unverified" });
    expect(new Date(item.capturedAt).toISOString()).toBe(item.capturedAt);
    const record = { caseId: "NF-01", revision: 1, evidence: [{ ...item, sha256: item.sha256.toUpperCase() }] };
    const manifest = buildManifest(record, ["E4"], []);
    expect(manifest.entries[0]).toMatchObject({
      id: "E4", path: "evidence/E4.txt", sha256: await sha256(file), size: 5, capturedAt: item.capturedAt,
    });
    expect(manifest.events).toEqual([]);
    await expect(captureEvidence("../E4", file)).rejects.toThrow("Invalid evidence ID");
  });

  it("keeps observed times, actors and ordering for selected evidence", async () => {
    const { item, record } = await captureChat();
    const other = await captureEvidence("E5", chat("another source"));
    const at = item.capturedAt;
    const events = [recordCapture(item), recordHash(item, at), recordCapture(other), recordReview(["E4", "E5"], at), recordExport(["E4"], at)];
    const selected = buildManifest({ ...record, evidence: [item, other] }, ["E4"], events);
    expect(selected.events).toEqual([events[0], events[1], { ...events[3], evidenceIds: ["E4"] }, events[4]]);
    expect(events[3].evidenceIds).toEqual(["E4", "E5"]);
    expect(selected.entries.map(entry => entry.id)).toEqual(["E4"]);
    expect(() => buildManifest(record, ["E4", "E4"], [])).toThrow("Duplicate");
    expect(() => buildManifest(record, ["E5"], [])).toThrow("unknown");
  });

  it.each([
    { path: "../E4.txt" }, { path: "evidence/E4.png" }, { id: "E5" },
    { sha256: abcDigest.toUpperCase() }, { sha256: "x".repeat(64) }, { sha256: null },
    { capturedAt: null }, { capturedAt: "yesterday" }, { size: -1 }, { size: 1.5 }, { size: 5 * 1024 * 1024 + 1 },
  ])("rejects malformed entry fields %j", async (fields) => {
    const { manifest } = await captureChat();
    expect(() => parseManifest({ ...manifest, entries: [{ ...manifest.entries[0], ...fields }] })).toThrow("Invalid manifest");
  });

  it("rejects duplicate IDs, case-colliding paths, unknown event references and excessive aggregate size", async () => {
    const { manifest } = await captureChat();
    const [entry] = manifest.entries;
    expect(() => parseManifest({ ...manifest, entries: [entry, entry] })).toThrow("Duplicate");
    expect(() => parseManifest({ ...manifest, entries: [entry, { ...entry, id: "e4", path: "evidence/e4.txt" }] })).toThrow("Duplicate");
    expect(() => parseManifest({ ...manifest, events: [{ ...manifest.events[0], evidenceIds: ["E5"] }] })).toThrow("unlisted evidence");
    const entries = ["E1", "E2", "E3"].map(id => ({ ...entry, id, path: `evidence/${id}.txt`, size: 5 * 1024 * 1024 }));
    expect(() => parseManifest({ ...manifest, entries, events: [] })).toThrow("12 MiB");
  });

  it("rejects unreadable JSON, unsupported schemas and oversized manifest input", async () => {
    await expect(readManifest(new Blob(["{"]))).rejects.toThrow("Invalid manifest");
    await expect(readManifest(new Blob([Uint8Array.of(0xff)]))).rejects.toThrow("UTF-8");
    await expect(readManifest(new Blob(['{"schemaVersion":"2.0"}']))).rejects.toThrow("Invalid manifest");
    await expect(readManifest(new Blob([new Uint8Array(256 * 1024 + 1)]))).rejects.toThrow("256 KiB");
  });
});

describe("independent file verification", () => {
  it("compares an original and a same-length one-byte copy to one manifest, retaining both digests", async () => {
    const { file, manifest } = await captureChat();
    const original = await verifyFiles(manifest, [file]);
    expect(original.items[0]).toMatchObject({ status: "match", expectedSha256: abcDigest, actualSha256: abcDigest });
    const copyBytes = new Uint8Array(await file.arrayBuffer());
    copyBytes[2] = 100;
    const copy = new File([copyBytes], "E4.txt", { type: "text/plain" });
    const changed = await verifyFiles(manifest, [copy]);
    expect(changed.items[0]).toMatchObject({
      status: "mismatch", path: "evidence/E4.txt", expectedSha256: abcDigest, actualSha256: await sha256(copy),
      expectedSize: 3, actualSize: 3,
    });
    expect(changed.items[0].actualSha256).not.toBe(abcDigest);
    expect(await verifyFiles(manifest, [file])).toEqual(original);
  });

  it("reports a declared length mismatch even when the digest matches", async () => {
    const { file, manifest } = await captureChat();
    const result = await verifyFiles({ ...manifest, entries: [{ ...manifest.entries[0], size: 4 }] }, [file]);
    expect(result.items[0]).toMatchObject({ status: "mismatch", expectedSize: 4, actualSize: 3, actualSha256: abcDigest });
  });

  it("distinguishes missing and extra files even if the extra bytes match", async () => {
    const { manifest } = await captureChat();
    const { items } = await verifyFiles(manifest, [chat("abc", "another.txt")]);
    expect(items).toMatchObject([
      { path: "evidence/E4.txt", status: "missing", expectedSha256: abcDigest, actualSha256: null },
      { path: "another.txt", status: "extra", expectedSha256: null, actualSha256: abcDigest },
    ]);
  });

  it("requires a unique loose-file mapping", async () => {
    const { file, manifest, record } = await captureChat();
    await expect(verifyFiles(manifest, [file, chat("abc", "E4.txt")])).rejects.toThrow("Duplicate input");
    const other = await captureEvidence("E5", chat("other"));
    const both = buildManifest({ ...record, evidence: [...record.evidence, other] }, ["E4", "E5"], []);
    await expect(verifyFiles(both, [file])).rejects.toThrow("Ambiguous");
    const result = await verifyFiles(both, [chat("abc", "E4.txt"), chat("other", "E5.txt")]);
    expect(result.items.map(item => item.status)).toEqual(["match", "match"]);
  });

  it("matches literal percent and colon filenames without interpreting them as paths", async () => {
    const file = chat("abc", "report%2F:demo.txt");
    const item = await captureEvidence("E4", file);
    const manifest = buildManifest({ caseId: "NF-01", revision: 1, evidence: [item] }, ["E4"], []);
    expect((await verifyFiles(manifest, [file])).items[0].status).toBe("match");
    await expect(verifyFiles(manifest, [chat("abc", "../report.txt")])).rejects.toThrow("Unsafe file path");
  });
});

describe("bounded ZIP verification", () => {
  it.each([0, 6] as const)("compares stored or deflated entries at level %d and lists package documents separately", async (level) => {
    const { manifest } = await captureChat();
    const result = await verifyZip(zip({
      "evidence-manifest.json": encoder.encode(JSON.stringify(manifest)),
      "evidence/E4.txt": encoder.encode("abc"), "extra.txt": encoder.encode("other"), "README.txt": encoder.encode("Sample"),
    }, level));
    expect(result.items.map(item => [item.path, item.status])).toEqual([["evidence/E4.txt", "match"], ["extra.txt", "extra"]]);
    expect(result.packageDocuments).toEqual(["README.txt"]);
  });

  it("requires the root manifest and treats misplaced evidence as missing and extra", async () => {
    const { manifest } = await captureChat();
    const json = encoder.encode(JSON.stringify(manifest));
    await expect(verifyZip(zip({ "folder/evidence-manifest.json": json }))).rejects.toThrow("root evidence-manifest.json");
    const result = await verifyZip(zip({ "evidence-manifest.json": json, "E4.txt": encoder.encode("abc") }));
    expect(result.items.map(item => item.status)).toEqual(["missing", "extra"]);
  });

  it("rejects unsafe paths and case-colliding entry names", async () => {
    const empty = new Uint8Array();
    await expect(verifyZip(zip({ "../chat.txt": empty }))).rejects.toThrow("Unsafe file path");
    await expect(verifyZip(zip({ "E4.txt": empty, "e4.txt": empty }))).rejects.toThrow("Duplicate ZIP entry");
  });

  it("rejects excess entry count, file size and compression ratio", async () => {
    const many = Object.fromEntries(Array.from({ length: 33 }, (_, i) => [`file-${i}.txt`, new Uint8Array()]));
    await expect(verifyZip(zip(many))).rejects.toThrow("entry count");
    await expect(verifyZip(zip({ "evidence-manifest.json": new Uint8Array(256 * 1024 + 1) }))).rejects.toThrow("uncompressed size");
    await expect(verifyZip(zip({ "sample.txt": new Uint8Array(64 * 1024) }, 6))).rejects.toThrow("compression ratio");
  });

  it("rejects oversized input archives and truncated ZIPs", async () => {
    const block = new Blob([new Uint8Array(1024 * 1024)]);
    await expect(verifyZip(new Blob(Array(25).fill(block)))).rejects.toThrow("24 MiB");
    const ordinary = zip({ "evidence-manifest.json": encoder.encode("{}") });
    await expect(verifyZip(ordinary.slice(0, ordinary.size - 1))).rejects.toThrow("Invalid ZIP");
  });
});
