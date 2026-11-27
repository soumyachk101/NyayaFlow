/**
 * [INPUT]: Reads document text and table rows. Uses pdf-lib, fontkit and the bundled OFL Geist font.
 * [OUTPUT]: Renders paginated A4 draft PDFs and a readable preview of the same content.
 * [POS]: Draws local documents for the packet builder. Original-language facts remain in case.json.
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
import fontkit from "@pdf-lib/fontkit";
import { degrees, PDFDocument, PageSizes, rgb } from "pdf-lib";
import geist from "@/public/fonts/geist-regular.json";
import type { CaseRecord } from "@/lib/domain";

type Column = { title: string; width: number };
export type Block = string | { heading: string } | { columns: Column[]; rows: string[][] };

export async function draftPdf(record: CaseRecord, title: string, blocks: Block[]) {
  const pdf = await PDFDocument.create();
  pdf.registerFontkit(fontkit);
  const font = await pdf.embedFont(geist.base64);
  const glyphs = new Set(font.getCharacterSet());
  const preview: string[] = ["DRAFT  /  NOT SUBMITTED"];
  pdf.setTitle(title);
  pdf.setSubject(`Local draft | Revision ${record.revision} | ${record.extractionMode.toUpperCase()}`);
  pdf.setLanguage("en-IN");
  const [width, height] = PageSizes.A4;
  const left = 48, bottom = 55, top = height - 72, bodyWidth = width - 2 * left;
  const ink = rgb(0.09, 0.12, 0.16), muted = rgb(0.28, 0.32, 0.36);
  function addPage() {
    const sheet = pdf.addPage(PageSizes.A4);
    sheet.drawText("DRAFT", {
      x: width * 0.26, y: height * 0.37, size: 76, font, color: muted, opacity: 0.07, rotate: degrees(35),
    });
    return sheet;
  }
  let page = addPage();
  let y = top;
  const advance = () => { page = addPage(); y = top; };
  function room(required: number) { if (y - required < bottom) advance(); }

  function printable(text: string) {
    return text.split(/\s+/u).filter(Boolean).map(word =>
      [...word].every(ch => glyphs.has(ch.codePointAt(0)!)) ? word : "[see case.json]").join(" ");
  }
  function wrap(text: string, size: number, limit: number): string[] {
    const rows: string[] = [];
    let line = "";
    for (const word of text.split(" ")) {
      const combined = line ? line + " " + word : word;
      if (font.widthOfTextAtSize(combined, size) <= limit) { line = combined; continue; }
      if (line) rows.push(line);
      line = "";
      if (font.widthOfTextAtSize(word, size) <= limit) { line = word; continue; }
      // References and source URLs sometimes have no whitespace.
      for (const ch of word) {
        if (line && font.widthOfTextAtSize(line + ch, size) > limit) { rows.push(line); line = ""; }
        line += ch;
      }
    }
    if (line) rows.push(line);
    return rows.length ? rows : [""];
  }
  function paragraph(text: string, size = 10, leading = 15) {
    const content = printable(text);
    preview.push(content);
    for (const row of wrap(content, size, bodyWidth)) {
      room(leading);
      page.drawText(row, { x: left, y, font, size, color: ink });
      y -= leading;
    }
    y -= 4;
  }
  function table(columns: Column[], rows: string[][]) {
    preview.push(columns.map(column => column.title).join(" | "));
    const header = () => {
      let x = left;
      for (const column of columns) {
        page.drawText(column.title, { x, y, font, size: 9, color: muted });
        x += column.width;
      }
      y -= 14;
      page.drawLine({ start: { x: left, y: y + 7 }, end: { x: width - left, y: y + 7 }, thickness: 0.6, color: muted });
    };
    room(34);
    header();
    for (const row of rows) {
      const values = row.map(printable);
      preview.push(values.join(" | "));
      const cells = values.map((cell, i) => wrap(cell, 9, columns[i].width - 10));
      const lines = Math.max(...cells.map(cell => cell.length));
      if (y - (lines * 13 + 6) < bottom && lines * 13 < top - bottom - 20) { advance(); header(); }
      for (let i = 0; i < lines; i++) {
        if (y - 13 < bottom) { advance(); header(); }
        let x = left;
        cells.forEach((cell, j) => {
          if (cell[i]) page.drawText(cell[i], { x, y, font, size: 9, color: ink });
          x += columns[j].width;
        });
        y -= 13;
      }
      y -= 6;
    }
  }
  paragraph(title, 18, 25);
  paragraph(`Local case ${record.caseId} | Revision ${record.revision} | ${record.extractionMode.toUpperCase()}`);
  paragraph("English PDF. Words outside the embedded font are marked [see case.json]. The accompanying case.json preserves the original wording and source references.");
  for (const block of blocks) {
    if (typeof block === "string") paragraph(block);
    else if ("heading" in block) { room(48); y -= 6; paragraph(block.heading, 13, 18); }
    else table(block.columns, block.rows);
  }
  const pages = pdf.getPages();
  pages.forEach((sheet, i) => {
    sheet.drawText("DRAFT  /  NOT SUBMITTED", { x: left, y: height - 40, size: 11, font, color: muted });
    const footer = `Revision ${record.revision}  |  ${record.extractionMode.toUpperCase()}  |  Page ${i + 1} of ${pages.length}`;
    sheet.drawText(footer, { x: left, y: 32, size: 9, font, color: muted });
  });
  return { pdf: new Blob([new Uint8Array(await pdf.save())], { type: "application/pdf" }), preview: preview.join("\n\n") };
}
