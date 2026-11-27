/**
 * [INPUT]: Drives /verify with Playwright, the public E4 sample and in-memory files hashed with Node crypto.
 * [OUTPUT]: Checks local file and ZIP comparisons, the byte-change demo, keyboard retry and narrow-screen results.
 * [POS]: Tests the verifier through its public controls and observes browser requests during each comparison.
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { expect, test as base, type Locator, type Page } from "@playwright/test";
import { zipSync } from "fflate";

const test = base.extend<{ verifier: Page }>({
  verifier: async ({ page }, runScenario) => {
    await page.goto("/verify", { waitUntil: "networkidle" });
    await expect(page.getByRole("heading", { name: "Evidence verifier", level: 1 })).toBeVisible();
    const requests: string[] = [];
    page.context().on("request", (request) => requests.push(`${request.method()} ${request.url()}`));
    await runScenario(page);
    expect(requests, "Requests made after the verifier loaded").toEqual([]);
  },
});

test.use({ viewport: { width: 360, height: 800 } });

const original = Buffer.from("रसीद · ₹500\r\n", "utf8");
const changed = Buffer.from("रसीद · ₹509\r\n", "utf8");
const filename = "receipt.txt";
const path = "evidence/E1.txt";

function sha256(bytes: Buffer) {
  return createHash("sha256").update(bytes).digest("hex");
}

const manifest = {
  schemaVersion: "1.0",
  caseId: "LOCAL-01",
  revision: 3,
  hashAlgorithm: "SHA-256",
  timeSource: "device_unverified",
  entries: [{
    id: "E1", path, filename, size: original.length, sha256: sha256(original),
    capturedAt: "2026-11-24T04:42:00Z", sourceKind: "text",
  }],
  events: [],
  limitations: [],
};

const manifestFile = {
  name: "evidence-manifest.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(manifest)),
};

type LocalFile = { name: string; mimeType: string; buffer: Buffer };

async function pickFile(page: Page, label: string, file: LocalFile) {
  const chooser = page.waitForEvent("filechooser");
  await page.getByLabel(label, { exact: true }).click();
  await (await chooser).setFiles(file);
}

function resultFor(page: Page, name: string) {
  return page.getByRole("region", { name: "Comparison results" }).getByRole("listitem")
    .filter({ has: page.getByText(name, { exact: true }) });
}

async function expectReading(result: Locator, title: string, bytes: Buffer | null) {
  const term = result.getByRole("term").filter({ hasText: title });
  await expect(term).toHaveText(bytes === null ? title : `${title} · ${bytes.length} bytes`);
  await expect(term.locator("+ dd")).toHaveText(bytes === null ? "Unavailable" : sha256(bytes));
}

async function expectComparison(result: Locator, outcome: string, expected: Buffer | null, observed: Buffer | null) {
  await expect(result.getByText(outcome, { exact: true })).toBeVisible();
  await expectReading(result, "Manifest SHA-256", expected);
  await expectReading(result, "File SHA-256", observed);
}

test("keyboard compares E4, changes one byte, then matches the original against its retained digest", async ({ verifier }) => {
  const sample = await readFile("public/demo/chat.txt");
  const copy = Buffer.from(sample.toString("utf8").replace("000123450001", "000123450009"), "utf8");
  expect(copy.length).toBe(sample.length);
  expect(sha256(copy)).not.toBe(sha256(sample));

  const demo = verifier.getByRole("region", { name: "What changes with one byte?" });
  const compare = demo.getByRole("button", { name: "Compare original", exact: true });
  const change = demo.getByRole("button", { name: "Change one byte and compare" });
  const originalResult = demo.getByRole("heading", { name: "Original chat" }).locator("..");
  const copyResult = demo.getByRole("heading", { name: "Changed copy" }).locator("..");

  await expect(change).toBeDisabled();
  await compare.focus();
  await verifier.keyboard.press("Enter");
  await expect(demo.getByRole("status")).toHaveText("Original comparison complete. Result: match.");
  await expectComparison(originalResult, "Match", sample, sample);

  await change.focus();
  await verifier.keyboard.press("Space");
  await expect(demo.getByRole("status")).toHaveText("Changed copy comparison complete. Result: mismatch.");
  await expectComparison(copyResult, "Mismatch", sample, copy);

  await demo.getByRole("button", { name: "Compare original again" }).press("Enter");
  await expect(demo.getByRole("status")).toHaveText("Original comparison complete. Result: match.");
  await expectComparison(originalResult, "Match", sample, sample);
  expect(await verifier.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
});

test("the same manifest detects a same-length change to a selected UTF-8 original", async ({ verifier }) => {
  const compare = verifier.getByRole("button", { name: "Verify files" });
  const result = resultFor(verifier, path);
  await pickFile(verifier, "Evidence manifest (JSON)", manifestFile);
  await pickFile(verifier, "Original evidence files", { name: filename, mimeType: "text/plain", buffer: original });
  await compare.click();
  await expectComparison(result, "Match", original, original);

  await pickFile(verifier, "Original evidence files", { name: filename, mimeType: "text/plain", buffer: changed });
  await compare.click();
  await expectComparison(result, "Mismatch", original, changed);
});

test("an unlisted filename reports both missing and extra even when its bytes match", async ({ verifier }) => {
  const extra = "unlisted.txt";
  await pickFile(verifier, "Evidence manifest (JSON)", manifestFile);
  await pickFile(verifier, "Original evidence files", { name: extra, mimeType: "text/plain", buffer: original });
  await verifier.getByRole("button", { name: "Verify files" }).click();
  await expectComparison(resultFor(verifier, path), "Missing", original, null);
  await expectComparison(resultFor(verifier, extra), "Extra file", null, original);
});

test("manifest-only checks announce errors and keep keyboard focus for retry", async ({ verifier }) => {
  const panel = verifier.getByRole("region", { name: "Verify your files" });
  const check = panel.getByRole("button", { name: "Check manifest only", exact: true });
  await pickFile(verifier, "Evidence manifest (JSON)", {
    ...manifestFile, buffer: Buffer.from(JSON.stringify({ ...manifest, hashAlgorithm: "SHA-1" })),
  });
  await expect(check).toHaveAccessibleDescription(/No file bytes will be compared/);
  await check.press("Enter");
  await expect(panel.getByRole("alert")).toContainText("Unable to verify. Invalid manifest.");
  await expect(check).toBeFocused();
  await expect(verifier.getByRole("region", { name: "Comparison results" })).toHaveCount(0);

  await pickFile(verifier, "Evidence manifest (JSON)", manifestFile);
  await check.press("Enter");
  await expectComparison(resultFor(verifier, path), "Missing", original, null);
  await expect(check).toBeFocused();
  await expect(panel.getByRole("alert")).toBeEmpty();
});

test("a ZIP compares evidence against its embedded manifest and lists its package document", async ({ verifier }) => {
  const archive = zipSync({
    [manifestFile.name]: manifestFile.buffer,
    [path]: original,
    "README.txt": Buffer.from("Synthetic verification fixture."),
  });
  await verifier.getByRole("radio", { name: "ZIP package" }).check();
  await pickFile(verifier, "Evidence ZIP", { name: "local.zip", mimeType: "application/zip", buffer: Buffer.from(archive) });
  await verifier.getByRole("button", { name: "Verify ZIP" }).click();
  await expectComparison(resultFor(verifier, path), "Match", original, original);
  const results = verifier.getByRole("region", { name: "Comparison results" });
  await expect(results.getByText("LOCAL-01 · Revision 3", { exact: true })).toBeVisible();
  await results.getByText("Package documents outside the manifest (1)", { exact: true }).click();
  await expect(results.getByText("README.txt", { exact: true })).toBeVisible();
});
