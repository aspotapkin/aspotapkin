/** @typedef {"Повседневные"|"Квартира"|"Крупные"|"Переводы"} WorksheetTarget */

export const WorksheetTarget = Object.freeze({
  CASUAL: "Повседневные",
  FLAT: "Квартира",
  BIG: "Крупные",
  TRANSFERS: "Переводы",
});

/**
 * Keep USER_ENTERED from treating *, =, +, -, @ as formulas.
 * Google Sheets may mangle values like YANDEX*4121*TAXI under USER_ENTERED;
 * a leading apostrophe forces literal text (not shown in UI).
 */
export function sheetsLiteralText(value) {
  if (!value) return value;
  if (value[0] === "=" || value[0] === "+" || value[0] === "-" || value[0] === "@" || value.includes("*")) {
    if (value.startsWith("'")) return value;
    return "'" + value;
  }
  return value;
}

/**
 * @param {{date:string, description:string, category:string, amount:number, bank?:string, sourceCategory?:string}} fields
 */
export function createExpense(fields) {
  return {
    date: fields.date,
    description: fields.description,
    category: fields.category ?? "",
    amount: fields.amount,
    bank: fields.bank ?? "",
    sourceCategory: fields.sourceCategory ?? "",
  };
}

/** Columns: Дата, Трата, Категория, Стоимость. */
export function asSheetRow(expense) {
  return [
    expense.date,
    sheetsLiteralText(expense.description),
    sheetsLiteralText(expense.category),
    expense.amount,
  ];
}
