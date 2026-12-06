import { createExpense } from "./models.js";

const AMOUNT_RE = /([+\-–−])\s*([\d\s\u00a0]+[.,]\d{2})\s*₽/u;
const DATE_START_RE = /^(\d{2}\.\d{2}\.\d{4})(?:\s+\d{2}:\d{2}:\d{2})?/;

function parseAmount(token) {
  const match = AMOUNT_RE.exec(String(token).replace(/\u00a0/g, " "));
  if (!match) return null;
  const sign = "-–−".includes(match[1]) ? -1 : 1;
  const number = match[2].replace(/ /g, "").replace(/\u00a0/g, "").replace(",", ".");
  const value = Number.parseFloat(number);
  if (Number.isNaN(value)) return null;
  return sign * value;
}

function cleanDescription(text) {
  const parts = String(text || "")
    .split(/\n/)
    .map((p) => p.trim())
    .filter(Boolean);
  let joined = parts.join(" ").replace(/\s+/g, " ").trim();
  joined = joined.replace(/\.?\s*Без НДС\.?\s*$/i, "");
  return joined || "Озон";
}

/**
 * Parse Ozon Bank movement PDF text (outflows only).
 * Uses text-line heuristics equivalent to pdfplumber table rows.
 * @param {string} text
 */
export function parseOzonText(text) {
  const lines = text
    .replace(/\u00a0/g, " ")
    .split(/\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const expenses = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    const dateMatch = DATE_START_RE.exec(line);
    if (!dateMatch) {
      i += 1;
      continue;
    }

    const date = dateMatch[1];
    const amount = parseAmount(line);
    // Description often starts after document number on the same line.
    let description = line.replace(DATE_START_RE, "").trim();
    description = description.replace(/^\d+\s*/, ""); // document id
    // Strip amount tokens from description portion.
    description = description.replace(AMOUNT_RE, "").replace(AMOUNT_RE, "").trim();

    const extras = [];
    let j = i + 1;
    while (j < lines.length) {
      const next = lines[j];
      if (DATE_START_RE.test(next)) break;
      if (/^страница\b/i.test(next) || /^\d+$/.test(next)) {
        j += 1;
        continue;
      }
      if (AMOUNT_RE.test(next) && DATE_START_RE.test(next)) break;
      extras.push(next);
      j += 1;
      if (extras.length >= 6) break;
    }

    if (extras.length) {
      description = `${description} ${extras.join(" ")}`.trim();
    }
    description = cleanDescription(description);
    i = Math.max(j, i + 1);

    if (amount === null || amount >= 0) continue;

    let category = "Маркетплейсы";
    if (description.toLowerCase().includes("перевод")) category = "Переводы";

    expenses.push(
      createExpense({
        date,
        description,
        category,
        amount: Math.round(Math.abs(amount) * 100) / 100,
        bank: "ozon",
        sourceCategory: category,
      }),
    );
  }
  return expenses;
}
