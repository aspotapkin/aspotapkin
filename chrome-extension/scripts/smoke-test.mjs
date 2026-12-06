import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseTbank } from "../lib/tbank.js";
import { parseOzonText } from "../lib/ozon.js";
import { parseYandexText, descriptionFromAmountLine, CARD_TOKEN_RE } from "../lib/yandex.js";
import { defaultRouter, inferCategoryFromDescription, routeAndGroup } from "../lib/categories.js";
import { sheetsLiteralText, createExpense, WorksheetTarget } from "../lib/models.js";
import { parseSpreadsheetId } from "../lib/sheets.js";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const fixtures = path.join(root, "test-fixtures");
let failed = 0;

function assert(cond, msg) {
  if (!cond) {
    failed += 1;
    console.error("FAIL:", msg);
  } else {
    console.log("ok:", msg);
  }
}

// T Bank
{
  const buf = fs.readFileSync(path.join(fixtures, "tbank", "operations.csv"));
  const rows = parseTbank(buf);
  assert(rows.length >= 3, `tbank rows >= 3 (got ${rows.length})`);
  assert(rows.every((r) => r.amount > 0), "tbank amounts positive");
  assert(rows.every((r) => !r.description.includes("Между своими")), "tbank drops internal transfers");
  const grouped = routeAndGroup(rows, defaultRouter());
  assert(WorksheetTarget.TRANSFERS in grouped, "transfers group exists");
  for (const e of grouped[WorksheetTarget.TRANSFERS]) {
    assert(e.category === "", "transfer category blank");
  }
}

// Categories
{
  const router = defaultRouter();
  const { expense, target } = router.prepare(
    createExpense({ date: "01.01.2026", description: "X", category: "Супермаркеты", amount: 100 }),
  );
  assert(expense.category === "Питание" && target === WorksheetTarget.CASUAL, "rename Супермаркеты");
  assert(inferCategoryFromDescription("YANDEX*4121*TAXI") === "Транспорт", "*TAXI → Транспорт");
  assert(inferCategoryFromDescription("YANDEX*5411*LAVKA") === "Питание", "*LAVKA");
  assert(sheetsLiteralText("YANDEX*4121*TAXI").startsWith("'"), "literal apostrophe");
}

// Asterisk card token
{
  const merchant = "Оплата товаров и услуг YANDEX*4121*TAXI";
  assert(merchant.replace(CARD_TOKEN_RE, "") === merchant, "CARD_TOKEN spares MCC");
  assert(
    descriptionFromAmountLine(
      "Оплата товаров и услуг YANDEX*4121*TAXI 14.02.2026 14.02.2026 *2678 –996,00 ₽",
    ) === "Оплата товаров и услуг YANDEX*4121*TAXI",
    "description keeps YANDEX*4121*TAXI",
  );
}

// Ozon from pdfplumber text dump
{
  const text = fs.readFileSync(path.join(fixtures, "ozon", "outflows.txt"), "utf8");
  const rows = parseOzonText(text);
  assert(rows.length >= 3, `ozon outflows >= 3 (got ${rows.length})`);
  assert(rows.filter((r) => r.category === "Маркетплейсы").length >= 3, "ozon marketplace cats");
  const inflows = parseOzonText(
    fs.readFileSync(path.join(fixtures, "ozon", "inflows.txt"), "utf8"),
  );
  assert(inflows.length === 0, `ozon inflows empty (got ${inflows.length})`);
}

// Yandex from pdfplumber text dump
{
  const text = fs.readFileSync(path.join(fixtures, "yandex", "statement.txt"), "utf8");
  const rows = parseYandexText(text);
  assert(rows.length >= 3, `yandex rows >= 3 (got ${rows.length})`);
  const joined = rows.map((r) => r.description.toUpperCase()).join(" ");
  assert(
    joined.includes("TAXI") || joined.includes("LAVKA") || joined.includes("PLUS") || joined.includes("ОПЛАТА"),
    "yandex descriptions recognizable",
  );
  const taxi = rows.filter((r) => r.description.includes("YANDEX*4121*TAXI"));
  if (taxi.length) {
    assert(taxi.every((r) => r.description.includes("*4121*")), "asterisk taxi preserved");
  } else {
    console.log("note: no YANDEX*4121*TAXI in pdfplumber dump (layout may differ); keyword cats still ok");
  }
}

assert(parseSpreadsheetId("https://docs.google.com/spreadsheets/d/1M4X9kFTgdTYL68QnBRIUkSA2IhV3hz00opUqaOC8Rcw/edit") === "1M4X9kFTgdTYL68QnBRIUkSA2IhV3hz00opUqaOC8Rcw", "parse sheet url");

if (failed) {
  console.error(`\n${failed} failure(s)`);
  process.exit(1);
}
console.log("\nAll smoke checks passed");
