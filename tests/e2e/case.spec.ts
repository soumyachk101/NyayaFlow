/**
 * [INPUT]: Drives the case workspace and verifier with Playwright, synthetic NF-01 files and intercepted analysis responses.
 * [OUTPUT]: Exercises the safety dialog, receipt highlights, consent and preview focus, cancellation, unsaved review edits and independent package verification.
 * [POS]: Checks the user-visible workflow, its network boundary and the archive bytes independently of the packet builder.
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { expect, test as base, type Page, type Route } from "@playwright/test";
import { strFromU8, unzipSync } from "fflate";

declare global {
  interface Window {
    recordContactAttempt(): Promise<void>;
  }
}

const demo = "/case?demo=NF-01";
const localPages = new Set(["/", demo, "/case?kind=unknown", "/case?kind=domestic_crisis", "/cover", "/verify"]);

const test = base.extend({
  page: async ({ page, context, baseURL }, runScenario) => {
    const unexpected: string[] = [];
    const origin = new URL(baseURL!).origin;
    await context.route(/^https?:\/\//, async route => {
      const request = route.request();
      const url = new URL(request.url());
      const localPage = request.isNavigationRequest() && localPages.has(url.pathname + url.search);
      const asset = url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/__nextjs")
        || url.pathname.startsWith("/fonts/") || url.pathname === "/favicon.ico";
      if (url.origin === origin && request.method() === "GET" && (localPage || asset)) {
        await route.continue();
      } else {
        unexpected.push(request.method() + " " + url.origin + url.pathname);
        await route.abort();
      }
    });
    // tel: links can invoke the OS without issuing an HTTP request.
    await context.exposeBinding("recordContactAttempt", () => { unexpected.push("Contact link activated"); });
    await context.addInitScript(() => {
      document.addEventListener("click", event => {
        const link = event.target instanceof Element ? event.target.closest("a") : null;
        if (link && (link.protocol === "tel:" || (link.protocol === "https:" && link.origin !== location.origin))) {
          event.preventDefault();
          void window.recordContactAttempt();
        }
      }, true);
    });
    await runScenario(page);
    expect(unexpected, "Unexpected data requests or contact attempts").toEqual([]);
  },
});

const replay = "Use labelled replay";
const abstention = "No possible offence matched the confirmed incident answers and dated sources in this catalog.";
const offencePanel = "Legal sources and possible offences";

test("both NF-01 amount highlights stay on their printed amounts after resizing", async ({ page }) => {
  await openDemo(page);
  await page.getByRole("button", { name: replay }).click();
  for (const width of [360, 1280]) {
    await page.setViewportSize({ width, height: 800 });
    for (const receipt of [
      { id: "E1", name: "payment-success.png", lastDigitX: 473 },
      { id: "E2", name: "payment-pending.png", lastDigitX: 438 },
    ]) {
      const link = page.getByRole("button", { name: `View source ${receipt.id}, Image · amount`, exact: true }).first();
      await link.click();
      const dialog = page.getByRole("dialog", { name: receipt.name });
      const original = dialog.getByRole("img", { name: `Original evidence ${receipt.name}` });
      await expect(original).toHaveAttribute("src", /^blob:/);
      await original.evaluate(node => (node as HTMLImageElement).decode());
      const image = await original.boundingBox();
      const outline = await dialog.locator(".cw-receipt-outline rect").boundingBox();
      if (!image || !outline) throw new Error("The receipt or its amount outline is missing.");
      // Project the visible outline into the original PNG. The amount sits between the subtitle and status row.
      const left = (outline.x - image.x) * 900 / image.width;
      const top = (outline.y - image.y) * 820 / image.height;
      expect(left).toBeLessThan(79);
      expect(left + outline.width * 900 / image.width).toBeGreaterThan(receipt.lastDigitX);
      expect(top).toBeGreaterThan(245);
      expect(top).toBeLessThan(276);
      const bottom = top + outline.height * 820 / image.height;
      expect(bottom).toBeGreaterThan(321);
      expect(bottom).toBeLessThan(360);
      await dialog.getByRole("button", { name: "Close", exact: true }).click();
      await expect(link).toBeFocused();
    }
  }
  await page.getByRole("button", { name: "E1 · payment-success.png", exact: true }).click();
  const whole = page.getByRole("dialog", { name: "payment-success.png" });
  await expect(whole.getByRole("img")).toBeVisible();
  await expect(whole.locator(".cw-receipt-outline")).toHaveCount(0);
});

async function openDemo(page: Page) {
  await page.goto(demo);
  await expect(page.getByRole("button", { name: replay })).toBeEnabled();
}

async function completeReview(page: Page) {
  await page.getByRole("button", { name: "Complete review" }).click();
  await expect(page.getByRole("heading", { name: "Actions and downloads", level: 1 })).toBeVisible();
}

function consentDialog(page: Page) {
  return page.getByRole("dialog", { name: "Send this evidence to Gemini?" });
}

async function sendWithConsent(page: Page) {
  await page.getByRole("button", { name: "Review Gemini consent" }).click();
  await consentDialog(page).getByRole("button", { name: "I consent. Send synthetic evidence" }).click();
}

async function liveResponse(route: Route) {
  const request = route.request();
  const body = request.postDataBuffer();
  if (!body) throw new Error("Expected a multipart analysis request.");
  const form = await new Response(new Uint8Array(body), {
    headers: { "Content-Type": request.headers()["content-type"] },
  }).formData();
  expect(form.get("consent")).toBe("true");
  return {
    operationId: form.get("operationId"), mode: "live", durationMs: 1, warnings: [],
    extraction: {
      kind: "digital_arrest", events: [], transactions: [], signals: [], conflicts: [],
      missing: ["The simulated provider could not determine the incident time."],
    },
  };
}

async function holdAnalysis(page: Page) {
  const pending = Promise.withResolvers<Route>();
  await page.route("**/api/analyze", route => pending.resolve(route), { times: 1 });
  await sendWithConsent(page);
  const route = await pending.promise;
  await expect(page.getByRole("status").filter({ hasText: "Gemini is extracting facts" })).toBeVisible();
  return route;
}

async function pasteAccount(page: Page, account: string) {
  await page.getByText("Paste a text copy", { exact: true }).click();
  await page.getByRole("textbox", { name: "Text as supplied" }).fill(account);
  await page.getByRole("button", { name: "Add text to case" }).click();
  await expect(page.getByText("Local review only", { exact: true })).toBeVisible();
}

test.describe("Desktop case workflow", () => {
  test.use({ viewport: { width: 1280, height: 900 } });

  test("generates a new fictional record and sends only that record after consent", async ({ page }) => {
    await page.goto("/case?kind=unknown", { waitUntil: "networkidle" });
    await page.getByLabel("Fictional situation").selectOption("loan");
    await page.getByLabel("Payment outcome").selectOption("pending");
    await page.getByRole("button", { name: "Generate synthetic text" }).click();
    await expect(page.getByRole("checkbox", { name: "Include synthetic-generated.txt in analysis" })).toBeChecked();
    await page.route("**/api/analyze", async route => {
      const data = route.request().postDataBuffer();
      if (!data) throw new Error("Missing multipart request.");
      const form = await new Response(new Uint8Array(data), { headers: { "Content-Type": route.request().headers()["content-type"] } }).formData();
      const rows = JSON.parse(String(form.get("metadata")));
      expect(rows).toHaveLength(1);
      expect(rows[0].recipe).toMatchObject({ scenario: "loan", payment: "pending", seed: expect.any(Number) });
      const file = form.get("files[]");
      expect(file).toBeInstanceOf(File);
      expect(await (file as File).text()).toContain("SYNTHETIC DEMONSTRATION ONLY");
      await route.fulfill({ json: await liveResponse(route) });
    });
    await sendWithConsent(page);
    await expect(page.getByText(/Live Gemini extraction · Revision/)).toBeVisible();
  });

  test("NF-01 replay exports only E1 and independently verifies the downloaded ZIP", async ({ page }, testInfo) => {
    const downloads: string[] = [];
    page.on("download", download => downloads.push(download.suggestedFilename()));
    await openDemo(page);
    await page.getByRole("button", { name: replay }).click();
    await expect(page.getByText(/Synthetic replay · Revision/)).toBeVisible();
    const payment = page.getByRole("article").filter({ hasText: "The receipt shows a successful outgoing payment" });
    await payment.getByRole("button", { name: "View source E1, Image · amount", exact: true }).click();
    const source = page.getByRole("dialog", { name: "payment-success.png" });
    await expect(source.getByRole("img", { name: "Original evidence payment-success.png" })).toBeVisible();
    await expect(source.getByText("INR 24,000.00", { exact: true })).toBeVisible();
    await source.getByRole("button", { name: "Close", exact: true }).click();
    await completeReview(page);
    await expect(page.getByText("Confirmed outgoing", { exact: true }).locator("..")).toContainText("₹24,000.00");
    await expect(page.getByText("Reported pending", { exact: true }).locator("..")).toContainText("₹6,000.00");

    await page.getByLabel("Simulated action").selectOption({ label: "Contact your bank" });
    await page.getByRole("button", { name: "Simulate handoff locally" }).click();
    const receipt = page.getByRole("status").filter({ hasText: "Simulated receipt" });
    await expect(receipt).toContainText(/SIM-\S+-r\d+-CONTACT_OWN_BANK/);
    const originals = page.getByRole("group", { name: "Originals to include" });
    await expect(originals.getByRole("checkbox", { checked: true })).toHaveCount(0);
    await originals.getByRole("checkbox", { name: /E1 · payment-success\.png/ }).check();
    await expect(originals.getByRole("checkbox", { checked: true })).toHaveCount(1);
    await page.getByRole("button", { name: "Preview drafts and package" }).click();
    const preview = page.getByRole("dialog", { name: "Preview your downloads" });
    await preview.getByRole("combobox").selectOption({ label: "Complete evidence package" });
    await expect(preview.getByText("evidence/E1.png", { exact: true })).toBeVisible();
    const downloadLabel = "Download complete evidence package";
    await expect(preview.getByRole("button", { name: downloadLabel })).toBeDisabled();
    await preview.getByRole("checkbox", { name: /^I reviewed the contents/ }).check();
    expect(downloads).toEqual([]);
    const saved = page.waitForEvent("download");
    await preview.getByRole("link", { name: downloadLabel }).click();
    const download = await saved;
    const path = testInfo.outputPath("downloaded-evidence.zip");
    await download.saveAs(path);
    expect(downloads).toEqual([download.suggestedFilename()]);

    const archive = unzipSync(await readFile(path));
    const bank = JSON.parse(strFromU8(archive["bank-handoff.json"]));
    expect(bank).toMatchObject({
      schemaVersion: "nyayaflow.bank-handoff.v1", status: "draft_not_submitted", extractionMode: "replay",
      currency: "INR", confirmedOutgoingPaise: 2_400_000,
    });
    expect(bank.transactions).toHaveLength(2);
    expect(bank.transactions).toEqual(expect.arrayContaining([
      expect.objectContaining({ amountPaise: 2_400_000, reference: "000123450001", status: "success", direction: "outgoing" }),
      expect.objectContaining({ amountPaise: 600_000, reference: "000123450002", status: "pending", direction: "outgoing" }),
    ]));
    expect(JSON.parse(strFromU8(archive["case.json"]))).toMatchObject({
      reviewComplete: true, selectedEvidenceIds: ["E1"], status: "draft_not_submitted", extractionMode: "replay",
    });
    expect(Object.keys(archive).filter(member => member.startsWith("evidence/"))).toEqual(["evidence/E1.png"]);
    const original = await readFile("public/demo/payment-success.png");
    const digest = createHash("sha256").update(original).digest("hex");
    expect(Buffer.from(archive["evidence/E1.png"]).equals(original)).toBe(true);
    const manifest = JSON.parse(strFromU8(archive["evidence-manifest.json"]));
    expect(manifest.entries).toEqual([expect.objectContaining({
      id: "E1", path: "evidence/E1.png", filename: "payment-success.png", size: original.length, sha256: digest,
    })]);

    await preview.getByRole("button", { name: "Close", exact: true }).click();
    await expect(page.getByRole("button", { name: "Preview drafts and package" })).toBeFocused();
    const popup = page.waitForEvent("popup");
    await page.getByRole("link", { name: "Verify downloaded files against a manifest" }).click();
    const verifier = await popup;
    await expect(verifier).toHaveURL(/\/verify$/);
    await verifier.waitForLoadState("networkidle");
    await expect(page.getByRole("heading", { name: "Actions and downloads", level: 1 })).toBeVisible();
    await verifier.getByRole("radio", { name: "ZIP package" }).check();
    await verifier.getByLabel("Evidence ZIP", { exact: true }).setInputFiles(path);
    await verifier.getByRole("button", { name: "Verify ZIP" }).click();
    const result = verifier.getByRole("region", { name: "Comparison results" }).getByRole("listitem");
    await expect(result).toHaveCount(1);
    await expect(result.getByText("evidence/E1.png", { exact: true })).toBeVisible();
    await expect(result.getByText("Match", { exact: true })).toBeVisible();
    await expect(result.getByRole("definition")).toHaveText([digest, digest]);
  });

  test("a provider error stays in intake until a newly consented retry succeeds", async ({ page }) => {
    await openDemo(page);
    const operations: string[] = [];
    await page.route("**/api/analyze", async route => {
      const response = await liveResponse(route);
      if (typeof response.operationId !== "string") throw new Error("Missing analysis operation ID.");
      operations.push(response.operationId);
      if (operations.length === 1) {
        await route.fulfill({ status: 502, json: { operationId: response.operationId, error: { code: "PROVIDER_ERROR" } } });
      } else {
        await route.fulfill({ json: response });
      }
    });
    await sendWithConsent(page);
    await expect(page.getByRole("main").getByRole("alert")).toHaveText("Gemini could not complete this request.");
    await expect(page.getByRole("heading", { name: "Evidence intake", level: 1 })).toBeVisible();
    await expect(page.getByRole("button", { name: replay })).toBeEnabled();
    await page.getByRole("button", { name: "Retry live analysis" }).click();
    await expect(consentDialog(page)).toBeVisible();
    expect(operations).toHaveLength(1);
    await consentDialog(page).getByRole("button", { name: "I consent. Send synthetic evidence" }).click();
    await expect(page.getByText(/Live Gemini extraction · Revision/)).toBeVisible();
    await expect(page.getByText("The simulated provider could not determine the incident time.")).toBeVisible();
    expect(operations).toHaveLength(2);
    expect(operations[1]).not.toBe(operations[0]);
  });

  test("the same incident moves from legal abstention to a possible offence with E4 support", async ({ page }) => {
    await openDemo(page);
    await page.getByRole("button", { name: replay }).click();
    await completeReview(page);
    await page.getByText(offencePanel, { exact: true }).click();
    await expect(page.getByText(abstention, { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Edit reviewed case" }).click();
    await page.getByText("Legal review questions", { exact: true }).click();
    await page.getByLabel("Reported incident").selectOption({
      label: "2026-11-24 · The writer reports that a video caller claimed to be an officer and threatened arrest.",
    });
    await page.getByLabel("Question topic").selectOption({ label: "intimidation" });
    await page.getByLabel("Basis for the next answer").selectOption({
      label: "E4 · text:lines 3-3 · They threatened me with arrest, demanded money and told me not to contact anyone.",
    });
    await page.getByRole("checkbox", { name: /^Was there a threat to your person/ }).check();
    await page.getByRole("checkbox", { name: /^Was the threat intended to make you do something/ }).check();
    await completeReview(page);
    await page.getByText(offencePanel, { exact: true }).click();
    await expect(page.getByText(abstention)).toHaveCount(0);
    const candidate = page.getByRole("article").filter({ hasText: "Bharatiya Nyaya Sanhita, 2023 · 351(1)" });
    await expect(candidate.getByText("Criminal intimidation", { exact: true })).toBeVisible();
    await expect(candidate.getByText(/^Possible relevance/)).toContainText("2026-11-24");
    await expect(candidate.getByRole("link", { name: /^Official source/ })).toHaveAttribute("href",
      "https://www.indiacode.nic.in/indiacode/bitstream/123456789/20062/1/a202345.pdf");
    await candidate.getByRole("button", { name: "View source E4, Line 3" }).click();
    const source = page.getByRole("dialog", { name: "chat.txt" });
    await expect(source.getByRole("listitem").filter({ hasText: "10:05 | Me:" }).locator("mark")).toContainText("threatened me with arrest");
  });
});

test.describe("Mobile case workflow", () => {
  test.use({ viewport: { width: 360, height: 800 } });

  test("urgent help reflows at 320 pixels with enlarged text", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 740 });
    await page.goto("/", { waitUntil: "networkidle" });
    await page.evaluate(() => { document.documentElement.style.fontSize = "200%"; });
    const trigger = page.getByRole("link", { name: "Get urgent help", exact: true });
    await trigger.press("Enter");
    const dialog = page.getByRole("dialog", { name: "Get urgent help", exact: true });
    const guidance = dialog.getByRole("region", { name: "Emergency contacts and safety guidance" });
    await dialog.getByLabel("Guidance language").selectOption("bn-IN");
    await expect(guidance.locator("section[lang='bn-IN']")).toBeVisible();
    expect(await guidance.evaluate(node => node.scrollWidth)).toBe(await guidance.evaluate(node => node.clientWidth));
    await page.keyboard.press("Escape");
    await expect(trigger).toBeFocused();
  });

  test("declining Gemini consent keeps the selected evidence local", async ({ page }) => {
    await openDemo(page);
    await page.getByRole("checkbox", { name: "Include chat.txt in analysis" }).uncheck();
    const consentTrigger = page.getByRole("button", { name: "Review Gemini consent" });
    await consentTrigger.press("Enter");
    const consent = consentDialog(page);
    await expect(consent.getByRole("listitem")).toHaveText([
      /E1 · payment-success\.png/, /E2 · payment-pending\.png/, /E3 · reported-call\.wav/,
    ]);
    await consent.getByRole("button", { name: "Keep local" }).click();
    await expect(consent).toHaveCount(0);
    await expect(consentTrigger).toBeFocused();
    await expect(page.getByRole("checkbox", { name: "Include chat.txt in analysis" })).not.toBeChecked();
    await page.getByRole("button", { name: "Continue with manual review" }).click();
    await expect(page.getByText(/Manual review · Revision/)).toBeVisible();
    await expect(page.getByRole("button", { name: "E4 · chat.txt", exact: true })).toBeVisible();
  });

  test("cancelling in-flight analysis aborts the request and leaves manual review available", async ({ page }) => {
    await openDemo(page);
    const route = await holdAnalysis(page);
    const lateResponse = await liveResponse(route);
    const failed = page.waitForEvent("requestfailed", request => request === route.request());
    await page.getByRole("button", { name: "Cancel analysis" }).click();
    await expect(page.getByRole("main").getByRole("alert")).toContainText("Analysis cancelled.");
    await route.fulfill({ json: lateResponse });
    expect((await failed).failure()?.errorText).toMatch(/abort|cancel/i);
    await page.getByRole("button", { name: "Continue with manual review" }).click();
    await expect(page.getByText(/Manual review · Revision/)).toBeVisible();
    await expect(page.getByText(lateResponse.extraction.missing[0])).toHaveCount(0);
  });

  test("quick exit during analysis and browser Back both show the neutral cover", async ({ page }) => {
    // Seed an earlier case entry so Back exercises restoration of a workspace that held private text.
    await page.goto("/case?kind=unknown");
    const earlier = "Synthetic private text in the earlier history entry.";
    await pasteAccount(page, earlier);
    await openDemo(page);
    const route = await holdAnalysis(page);
    const response = await liveResponse(route);
    await page.getByRole("link", { name: "Quick exit", exact: true }).click();
    const cover = page.getByRole("heading", { name: "Kitchen measures", level: 1 });
    await expect(cover).toBeVisible();
    await route.fulfill({ json: response });
    await page.route("**/_next/static/**/*.js", chunk => chunk.abort());
    await page.goBack({ waitUntil: "commit" });
    await expect(page).toHaveURL(/\/cover$/);
    await expect(cover).toBeVisible();
    await expect(page.getByRole("heading", { name: "Evidence intake" })).toHaveCount(0);
    await expect(page.getByText("pasted-text.txt", { exact: true })).toHaveCount(0);
    await expect(page.getByText(earlier)).toHaveCount(0);
    await expect(page.getByText(response.extraction.missing[0])).toHaveCount(0);
  });

  test("manual review preserves pasted lines and prompts users to save an unsaved incident", async ({ page }) => {
    await page.goto("/case?kind=unknown");
    const lines = ["Synthetic personal account.", "मेरी बात · I received a message."];
    await pasteAccount(page, lines.join("\n"));
    await expect(page.getByRole("button", { name: "Review Gemini consent" })).toHaveCount(0);
    await page.getByRole("button", { name: "Continue with manual review" }).click();
    await expect(page.getByText(/Manual review · Revision/)).toBeVisible();
    await page.getByRole("button", { name: / · pasted-text\.txt$/ }).click();
    const source = page.getByRole("dialog", { name: "pasted-text.txt" });
    await expect(source.getByRole("listitem")).toHaveText(lines);
    await source.getByRole("button", { name: "Close", exact: true }).click();
    await page.getByRole("button", { name: "Add incident" }).click();
    const description = page.getByRole("textbox", { name: "Incident description" });
    await description.fill(lines[1]);
    await page.getByRole("button", { name: "Complete review" }).press("Enter");
    await expect(page.getByRole("status").filter({ hasText: "Save or cancel your unsaved changes" })).toBeVisible();
    await expect(description).toBeFocused();
    await expect(description).toHaveValue(lines[1]);
    await page.getByRole("button", { name: "Save incident" }).click();
    await expect(page.getByRole("article").filter({ hasText: lines[1] }).getByText("User report")).toBeVisible();
    await completeReview(page);
    await expect(page.getByRole("checkbox", { name: /pasted-text\.txt/ })).not.toBeChecked();
  });

  test("domestic support without evidence permits preview without contacting anyone or saving a draft", async ({ page, context }) => {
    const downloads: string[] = [];
    page.on("download", item => downloads.push(item.suggestedFilename()));
    await page.goto("/");
    await page.getByRole("link", { name: /^I feel unsafe at home/ }).click();
    await page.getByRole("button", { name: "Continue with manual review" }).click();
    await expect(page.getByText("No evidence attached. You can review your own account.")).toBeVisible();
    await completeReview(page);
    const support = page.getByRole("article").filter({ has: page.getByRole("heading", { name: "Explore domestic support" }) });
    await expect(support.getByRole("link", { name: "Open official website" })).toHaveAttribute("href", "https://ncwapps.nic.in/");
    await expect(support.getByText("Your choice · no contact made here")).toBeVisible();
    await expect(page.getByRole("link", { name: "Call 112", exact: true })).toHaveAttribute("href", "tel:112");
    await expect(page.getByText("No original files in this case.")).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
    await page.getByRole("button", { name: "Preview drafts and package" }).click();
    const preview = page.getByRole("dialog", { name: "Preview your downloads" });
    await preview.getByRole("combobox").selectOption({ label: "Domestic support draft" });
    await expect(preview.locator("pre")).toContainText("My safe contact preference");
    await expect(preview.getByRole("button", { name: "Download domestic support draft" })).toBeDisabled();
    await expect(preview.getByRole("checkbox", { name: /^I reviewed the contents/ })).not.toBeChecked();
    await preview.getByRole("button", { name: "Close", exact: true }).click();
    expect(downloads).toEqual([]);
    expect(context.pages()).toHaveLength(1);
  });
});
