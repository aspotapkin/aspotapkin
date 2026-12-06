import * as pdfjs from "../vendor/pdf.mjs";

if (typeof chrome !== "undefined" && chrome.runtime?.getURL) {
  pdfjs.GlobalWorkerOptions.workerSrc = chrome.runtime.getURL("vendor/pdf.worker.mjs");
}

/**
 * Extract plain text lines from a PDF ArrayBuffer (pdf.js).
 * @param {ArrayBuffer} data
 * @returns {Promise<string>}
 */
export async function extractPdfText(data) {
  const loadingTask = pdfjs.getDocument({
    data: new Uint8Array(data),
    useWorkerFetch: false,
    isEvalSupported: false,
    useSystemFonts: true,
  });
  const doc = await loadingTask.promise;
  const parts = [];
  for (let i = 1; i <= doc.numPages; i += 1) {
    const page = await doc.getPage(i);
    const content = await page.getTextContent({ includeMarkedContent: false });
    const lines = groupTextItemsIntoLines(content.items);
    parts.push(lines.join("\n"));
  }
  return parts.join("\n");
}

/**
 * @param {Array<{str:string, transform:number[], width?:number, hasEOL?:boolean}>} items
 */
function groupTextItemsIntoLines(items) {
  if (!items.length) return [];

  /** @type {{y:number, parts:{x:number,str:string}[]}[]} */
  const rows = [];
  const Y_TOLERANCE = 3;

  for (const item of items) {
    const str = item.str ?? "";
    if (!str) continue;
    const x = item.transform ? item.transform[4] : 0;
    const y = item.transform ? item.transform[5] : 0;
    let row = rows.find((r) => Math.abs(r.y - y) <= Y_TOLERANCE);
    if (!row) {
      row = { y, parts: [] };
      rows.push(row);
    }
    row.parts.push({ x, str });
  }

  // PDF y grows upward; sort top-to-bottom then left-to-right.
  rows.sort((a, b) => b.y - a.y);
  return rows.map((row) => {
    row.parts.sort((a, b) => a.x - b.x);
    let line = "";
    let prevRight = null;
    for (const part of row.parts) {
      if (prevRight !== null && part.x - prevRight > 1.5 && !line.endsWith(" ") && !part.str.startsWith(" ")) {
        line += " ";
      }
      line += part.str;
      prevRight = part.x + (part.str.length * 4); // coarse; spacing mostly from item gaps
    }
    return line.replace(/\s+/g, " ").trim();
  }).filter(Boolean);
}
