import { WorksheetTarget, createExpense } from "./models.js";

/** Ported from notebook / expenses_bot.categories.CATEGORY_RENAME. null → Переводы. */
export const CATEGORY_RENAME = {
  Сервис: "Услуги",
  Красота: "Красота",
  Переводы: null,
  Супермаркеты: "Питание",
  "Экосистема Яндекс": "Регулярные",
  "Местный транспорт": "Транспорт",
  Фастфуд: "Кафе/Ресторан",
  "Услуги банка": "Регулярные",
  "Мобильная связь": "Регулярные",
  Такси: "Транспорт",
  Цветы: "Подарки",
  Самокаты: "Транспорт",
  Связь: "Регулярные",
  Спорттовары: "Спорт и фитнес",
  "Цифровые товары": "Развлечения",
  Тренировки: "Спорт и фитнес",
  "Ж/д билеты": "Путешествия",
  Рестораны: "Кафе/Ресторан",
  Другое: "Прочее",
  Аптеки: "Здоровье",
  "Книги и\u00a0канцтовары": "Прочее",
  "Книги и канцтовары": "Прочее",
  Проценты: null,
  Вклады: "Вклады",
  Финансы: null,
  "Различные услуги": "Услуги",
  "Фото и копицентры": "Услуги",
  "Различные товары": "Прочее",
  Наличные: null,
  Турагентства: "Путешествия",
  Развлечения: "Развлечения",
  Отели: "Путешествия",
  "Одежда и обувь": "Одежда",
  Маркетплейсы: "Маркетплейсы",
  "Ремонт и\u00a0мебель": "Все для дома",
  "Ремонт и мебель": "Все для дома",
  Медицина: "Здоровье",
  Авиабилеты: "Путешествия",
  Искусство: "Развлечения",
  Животные: "Прочее",
  "Подарки и творчество": "Подарки",
  Госуслуги: "Услуги",
  НКО: "Благотворительность",
  ЖКХ: "Коммунальные платежи",
  Образование: "Образование",
  Транспорт: "Транспорт",
  Канцтовары: "Прочее",
  "Онлайн-кинотеатры": "Регулярные",
  Спорт: "Спорт и фитнес",
  Кредиты: "Кредиты",
  Комиссия: "Регулярные",
  Подписки: "Регулярные",
  "Здоровье и красота": "Здоровье",
};

export const DEFAULT_CASUAL = [
  "Питание",
  "Кафе/Ресторан",
  "Транспорт",
  "Подарки",
  "Здоровье",
  "Одежда",
  "Развлечения",
  "Регулярные",
  "Спорт и фитнес",
  "Маркетплейсы",
  "Красота",
  "Прочее",
  "Алкоголь",
  "Услуги",
];

export const DEFAULT_FLAT = [
  "Ремонт",
  "Аренда жилья",
  "ЖКХ",
  "Коммунальные платежи",
  "Все для дома",
];

export const DEFAULT_BIG = [
  "Путешествия",
  "Одежда",
  "Гаджеты",
  "Праздники",
  "Красота и здоровье",
  "Образование",
  "Кредиты",
  "Вклады",
  "Благотворительность",
];

/**
 * Description keyword → sheet category (Ozon / Yandex and fallbacks).
 * Yandex merchants may use ".", " ", or "*MCC*" separators (e.g. YANDEX*4121*TAXI).
 */
export const DESCRIPTION_CATEGORY_RULES = [
  [["YANDEX.TAXI", "YANDEX TAXI", "*TAXI", "ТАКСИ"], "Транспорт"],
  [["YANDEX LAVKA", "YANDEX.LAVKA", "*LAVKA", "LAVKA"], "Питание"],
  [["YANDEX PLUS", "YANDEX.PLUS", "*PLUS"], "Регулярные"],
  [["YANDEX.MARKET", "YANDEX MARKET", "*MARKET"], "Маркетплейсы"],
  [["YANDEX.EDA", "YANDEX EDA", "*EDA"], "Кафе/Ресторан"],
  [["*AFISHA", "AFISHA"], "Развлечения"],
  [["OZON", "ПЛАТФОРМЕ OZON"], "Маркетплейсы"],
  [["МЕТРО", "METRO", "САМОКАТ", "SCOOTER", "БЕРИ ЗАРЯД"], "Транспорт"],
  [["АПТЕК", "PHARM", "АПТЕКА"], "Здоровье"],
];

export function inferCategoryFromDescription(description) {
  const upper = (description || "").toUpperCase();
  for (const [keywords, category] of DESCRIPTION_CATEGORY_RULES) {
    if (keywords.some((k) => upper.includes(k))) return category;
  }
  return null;
}

export function createRouter({
  casual = DEFAULT_CASUAL,
  flat = DEFAULT_FLAT,
  big = DEFAULT_BIG,
  rename = CATEGORY_RENAME,
} = {}) {
  const state = {
    casual: new Set(casual),
    flat: new Set(flat),
    big: new Set(big),
    rename: { ...rename },
  };

  function normalize(category, description = "") {
    const raw = (category || "").trim();
    let mapped;
    if (Object.prototype.hasOwnProperty.call(state.rename, raw)) {
      mapped = state.rename[raw];
    } else {
      mapped = raw || null;
    }
    if (mapped === null && description) {
      const inferred = inferCategoryFromDescription(description);
      if (inferred) return inferred;
    }
    return mapped;
  }

  function route(expense) {
    const category = expense.category ? expense.category.trim() : "";
    if (!category) return WorksheetTarget.TRANSFERS;

    if (state.flat.has(category) && !state.casual.has(category)) {
      return WorksheetTarget.FLAT;
    }
    if (state.big.has(category) && !state.casual.has(category)) {
      return WorksheetTarget.BIG;
    }
    if (state.casual.has(category)) return WorksheetTarget.CASUAL;
    if (state.flat.has(category)) return WorksheetTarget.FLAT;
    if (state.big.has(category)) return WorksheetTarget.BIG;
    return WorksheetTarget.TRANSFERS;
  }

  function prepare(expense) {
    const normalized = normalize(
      expense.category || expense.sourceCategory,
      expense.description,
    );
    if (normalized === null) {
      const prepared = createExpense({
        date: expense.date,
        description: expense.description,
        category: "",
        amount: expense.amount,
        bank: expense.bank,
        sourceCategory: expense.sourceCategory || expense.category,
      });
      return { expense: prepared, target: WorksheetTarget.TRANSFERS };
    }
    const prepared = createExpense({
      date: expense.date,
      description: expense.description,
      category: normalized,
      amount: expense.amount,
      bank: expense.bank,
      sourceCategory: expense.sourceCategory || expense.category,
    });
    return { expense: prepared, target: route(prepared) };
  }

  return { state, normalize, route, prepare };
}

export function defaultRouter() {
  return createRouter();
}

export function routeAndGroup(expenses, router = defaultRouter()) {
  /** @type {Record<string, import("./models.js").Expense[]>} */
  const grouped = {
    [WorksheetTarget.CASUAL]: [],
    [WorksheetTarget.FLAT]: [],
    [WorksheetTarget.BIG]: [],
    [WorksheetTarget.TRANSFERS]: [],
  };
  for (const expense of expenses) {
    const { expense: prepared, target } = router.prepare(expense);
    grouped[target].push(prepared);
  }
  return grouped;
}
