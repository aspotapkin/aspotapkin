import { createExpense } from "./models.js";
import { inferCategoryFromDescription } from "./categories.js";

const AMOUNT_RE = /([+\-–−])\s*([\d\s\u00a0]+,\d{2})\s*₽/u;
const DATE_RE = /\d{2}\.\d{2}\.\d{4}/;
const TIME_RE = /в\s+\d{2}:\d{2}/;
// Card column is a standalone "*2678" — NOT MCC codes inside "YANDEX*4121*TAXI".
export const CARD_TOKEN_RE = /(?<![A-Za-z0-9])\*\d{4}(?![A-Za-z0-9*])/g;

function parseAmount(text) {
  const match = AMOUNT_RE.exec(String(text).replace(/\u00a0/g, " "));
  if (!match) return null;
  const sign = "-–−".includes(match[1]) ? -1 : 1;
  const number = match[2].replace(/ /g, "").replace(/\u00a0/g, "").replace(",", ".");
  const value = Number.parseFloat(number);
  if (Number.isNaN(value)) return null;
  return sign * value;
}

function categoryFor(description) {
  const inferred = inferCategoryFromDescription(description);
  if (inferred) return inferred;
  const low = description.toLowerCase();
  if (low.includes("перевод") || low.includes("погашение")) return "Переводы";
  return "Прочее";
}

function looksLikeContinuation(line) {
  const low = line.toLowerCase();
  if (!line || low.includes("страница") || low.includes("продолжение")) return false;
  if (AMOUNT_RE.exec(line) && DATE_RE.exec(line)) return false;
  if (TIME_RE.exec(line)) return true;
  if (line.startsWith("КС") || line.startsWith("+7") || /^\d/.test(line)) return true;
  const letters = line.replace(/[^A-Za-zА-Яа-яЁё.*]/gu, "");
  if (letters && letters.toUpperCase() === letters && letters.replace(/[.*]/g, "").length >= 3) {
    return true;
  }
  const upper = line.toUpperCase();
  return ["YANDEX", "LAVKA", "TAXI", "PLUS", "MARKET", "EDA", "AFISHA"].some((k) =>
    upper.includes(k),
  );
}

export function descriptionFromAmountLine(line) {
  const parts = line.split(/\d{2}\.\d{2}\.\d{4}/);
  let description = (parts[0] || "").trim();
  description = description.replace(CARD_TOKEN_RE, "").trim();
  return description.replace(/\s+/g, " ");
}

/**
 * @param {string} text
 */
export function parseYandexText(text) {
  const lines = text
    .replace(/\u00a0/g, " ")
    .split(/\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const expenses = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    const amount = parseAmount(line);
    const dates = line.match(/\d{2}\.\d{2}\.\d{4}/g) || [];
    if (amount === null || !dates.length || line.includes("Всего")) {
      i += 1;
      continue;
    }

    const date = dates[0];
    let description = descriptionFromAmountLine(line);

    let j = i + 1;
    const extras = [];
    while (j < lines.length && looksLikeContinuation(lines[j])) {
      const extra = lines[j].replace(TIME_RE, "").replace(/^[\s,]+|[\s,]+$/g, "");
      if (extra) extras.push(extra);
      j += 1;
      if (extras.length >= 3) break;
    }

    if (extras.length) {
      description = `${description} ${extras.join(" ")}`.trim();
    }
    description = description.replace(/\s+/g, " ");
    i = Math.max(j, i + 1);

    if (amount >= 0 || description.length < 3) continue;

    const category = categoryFor(description);
    expenses.push(
      createExpense({
        date,
        description,
        category,
        amount: Math.round(Math.abs(amount) * 100) / 100,
        bank: "yandex",
        sourceCategory: category,
      }),
    );
  }
  return expenses;
}
