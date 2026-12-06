import { detectBank } from "./detect.js";
import { parseTbank } from "./tbank.js";
import { parseOzonText } from "./ozon.js";
import { parseYandexText } from "./yandex.js";
import { extractPdfText } from "./pdf-text.js";

/**
 * @param {File} file
 * @param {"auto"|"tbank"|"ozon"|"yandex"} bankHint
 */
export async function parseStatementFile(file, bankHint = "auto") {
  const data = await file.arrayBuffer();
  const name = file.name || "statement";
  const lower = name.toLowerCase();
  const isPdf = lower.endsWith(".pdf");

  let pdfText = null;
  if (isPdf) {
    pdfText = await extractPdfText(data);
  }

  let bank = bankHint;
  if (!bank || bank === "auto") {
    bank = await detectBank(name, data, pdfText);
  }

  let expenses;
  if (bank === "tbank") {
    expenses = parseTbank(data);
  } else if (bank === "ozon") {
    if (!pdfText) pdfText = await extractPdfText(data);
    expenses = parseOzonText(pdfText);
  } else if (bank === "yandex") {
    if (!pdfText) pdfText = await extractPdfText(data);
    expenses = parseYandexText(pdfText);
  } else {
    throw new Error(`Неподдерживаемый банк: ${bank}`);
  }

  return { bank, expenses, pdfText };
}
