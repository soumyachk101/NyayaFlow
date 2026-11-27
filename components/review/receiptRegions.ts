/**
 * [INPUT]: Uses NF-01 capture digests from synthetic-evidence.json and exact image locators from replays.ts.
 * [OUTPUT]: getReceiptRegion returns the original dimensions and cited field bounds for a measured receipt.
 * [POS]: SourceViewer uses this lookup to place an outline in the original image's coordinate system.
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
function receiptFields(amountWidth: number) {
  return new Map([
    ["image:header", { x: 70, y: 147, width: 238, height: 51 }],
    ["image:amount", { x: 72, y: 265, width: amountWidth, height: 76 }],
    ["image:status row", { x: 69, y: 369, width: 436, height: 44 }],
    ["image:direction row", { x: 69, y: 436, width: 424, height: 50 }],
    ["image:date and time row", { x: 69, y: 503, width: 607, height: 48 }],
    ["image:recipient row", { x: 69, y: 570, width: 623, height: 51 }],
    ["image:reference row", { x: 69, y: 637, width: 488, height: 44 }],
  ]);
}

// Pin each measurement to the original bytes even if the fixture register later changes.
const receipts = new Map([
  ["00692cef453f8fd9dcef698d654ef9a72bfd9a10a56f3b66721d4137065a780e", receiptFields(413)],
  ["b465e9e5cce0312dbfbca85714a30f250889d44788cfc1188e03bf6d62210f94", receiptFields(379)],
]);

export function getReceiptRegion(sha256: string, locator: string) {
  const rect = receipts.get(sha256)?.get(locator);
  return rect ? { width: 900, height: 820, rect } : null;
}
