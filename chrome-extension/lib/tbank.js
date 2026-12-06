import { createExpense } from "./models.js";

const INTERNAL_TRANSFER_DESCRIPTIONS = new Set([
  "Перевод между счетами",
  "Между своими счетами",
]);

function parseAmount(value) {
  const cleaned = String(value)
    .trim()
    .replace(/\u00a0/g, "")
    .replace(/ /g, "")
    .replace(",", ".");
  return Number.parseFloat(cleaned);
}

function decodeCsv(bytes) {
  const encodings = ["utf-8", "windows-1251"];
  for (const encoding of encodings) {
    try {
      const text = new TextDecoder(encoding, { fatal: encoding === "utf-8" }).decode(bytes);
      if (text.includes("Дата операции") || text.includes("Категория")) {
        return text.replace(/^\uFEFF/, "");
      }
      if (encoding === "windows-1251") return text.replace(/^\uFEFF/, "");
    } catch {
      // try next
    }
  }
  return new TextDecoder("utf-8").decode(bytes).replace(/^\uFEFF/, "");
}

/**
 * Minimal semicolon CSV parser that respects quotes.
 * @param {string} text
 * @returns {string[][]}
 */
function parseSemicolonCsv(text) {
  const rows = [];
  let row = [];
  let cell = "";
  let inQuotes = false;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        cell += ch;
      }
      continue;
    }
    if (ch === '"') {
      inQuotes = true;
      continue;
    }
    if (ch === ";") {
      row.push(cell);
      cell = "";
      continue;
    }
    if (ch === "\n") {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
      continue;
    }
    if (ch === "\r") continue;
    cell += ch;
  }
  if (cell.length || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows.filter((r) => r.some((c) => c.trim() !== ""));
}

/**
 * @param {ArrayBuffer|Uint8Array} data
 */
export function parseTbank(data) {
  const bytes = data instanceof Uint8Array ? data : new Uint8Array(data);
  const text = decodeCsv(bytes);
  const rows = parseSemicolonCsv(text);
  if (!rows.length) throw new Error("В CSV T Bank нет заголовка");

  const header = rows[0].map((h) => h.trim());
  const idx = (name) => header.indexOf(name);

  const iStatus = idx("Статус");
  const iDesc = idx("Описание");
  const iAmount = idx("Сумма операции");
  const iDate = idx("Дата операции");
  const iCat = idx("Категория по-умолчанию");
  const iYourCat = idx("Ваша категория");

  const expenses = [];
  for (let r = 1; r < rows.length; r += 1) {
    const row = rows[r];
    const status = (row[iStatus] || "").trim();
    if (status && status !== "Ок") continue;

    const description = (row[iDesc] || "").trim();
    if (INTERNAL_TRANSFER_DESCRIPTIONS.has(description)) continue;

    let amount;
    try {
      amount = parseAmount(row[iAmount] || "");
    } catch {
      continue;
    }
    if (Number.isNaN(amount) || amount >= 0) continue;

    const dateRaw = (row[iDate] || "").trim();
    const date = dateRaw.slice(0, 10);
    let category = (row[iCat] || "").trim();
    const yourCat = (row[iYourCat] || "").trim();
    if (yourCat) category = yourCat;

    expenses.push(
      createExpense({
        date,
        description: description || category || "Без описания",
        category,
        amount: Math.round(Math.abs(amount) * 100) / 100,
        bank: "tbank",
        sourceCategory: category,
      }),
    );
  }
  return expenses;
}
