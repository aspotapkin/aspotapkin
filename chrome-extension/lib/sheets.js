import { WorksheetTarget, asSheetRow } from "./models.js";
import { createRouter, defaultRouter } from "./categories.js";

export const SCOPES = [
  "https://www.googleapis.com/auth/spreadsheets",
  "https://www.googleapis.com/auth/drive.file",
];

export const WRITE_HEADERS = ["Дата", "Трата", "Категория", "Стоимость"];
export const DEFAULT_SPREADSHEET_ID = "1M4X9kFTgdTYL68QnBRIUkSA2IhV3hz00opUqaOC8Rcw";

const SHEETS_API = "https://sheets.googleapis.com/v4/spreadsheets";

/**
 * Extract spreadsheet id from a full URL or raw id.
 */
export function parseSpreadsheetId(input) {
  const raw = (input || "").trim();
  if (!raw) return "";
  const fromUrl = raw.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  if (fromUrl) return fromUrl[1];
  if (/^[a-zA-Z0-9-_]+$/.test(raw)) return raw;
  throw new Error("Не удалось распознать id таблицы. Вставьте URL или id.");
}

async function sheetsFetch(token, path, options = {}) {
  const res = await fetch(`${SHEETS_API}${path}`, {
    ...options,
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      ...(options.headers || {}),
    },
  });
  if (!res.ok) {
    let detail = "";
    try {
      const body = await res.json();
      detail = body.error?.message || JSON.stringify(body);
    } catch {
      detail = await res.text();
    }
    throw new Error(`Ошибка Sheets API ${res.status}: ${detail}`);
  }
  if (res.status === 204) return null;
  return res.json();
}

export async function getSpreadsheetMeta(token, spreadsheetId) {
  return sheetsFetch(token, `/${spreadsheetId}?fields=spreadsheetId,properties.title,sheets.properties`);
}

export async function tryOpenSpreadsheet(token, spreadsheetId) {
  try {
    const meta = await getSpreadsheetMeta(token, spreadsheetId);
    return { ok: true, title: meta.properties?.title || spreadsheetId, meta };
  } catch (err) {
    return { ok: false, message: err.message || String(err) };
  }
}

function sheetTitles(meta) {
  return (meta.sheets || []).map((s) => s.properties?.title).filter(Boolean);
}

export async function ensureTransfersSheet(token, spreadsheetId, meta = null) {
  const current = meta || (await getSpreadsheetMeta(token, spreadsheetId));
  const titles = sheetTitles(current);
  if (titles.includes(WorksheetTarget.TRANSFERS)) {
    return current;
  }
  await sheetsFetch(token, `/${spreadsheetId}:batchUpdate`, {
    method: "POST",
    body: JSON.stringify({
      requests: [
        {
          addSheet: {
            properties: {
              title: WorksheetTarget.TRANSFERS,
              gridProperties: { rowCount: 1000, columnCount: 4 },
            },
          },
        },
      ],
    }),
  });
  await appendRows(token, spreadsheetId, WorksheetTarget.TRANSFERS, [WRITE_HEADERS]);
  return getSpreadsheetMeta(token, spreadsheetId);
}

export async function loadRouterFromDirectory(token, spreadsheetId, meta = null) {
  const router = defaultRouter();
  const current = meta || (await getSpreadsheetMeta(token, spreadsheetId));
  const titles = sheetTitles(current);
  if (!titles.includes("Справочники")) {
    return router;
  }

  const data = await sheetsFetch(
    token,
    `/${spreadsheetId}/values/${encodeURIComponent("Справочники")}?majorDimension=ROWS`,
  );
  const values = data.values || [];
  if (!values.length) return router;

  const header = values[0].map((h) => String(h || "").trim());
  /** @type {Record<string, string[]>} */
  const columns = {};
  for (const h of header) {
    if (h) columns[h] = [];
  }
  for (let r = 1; r < values.length; r += 1) {
    const row = values[r] || [];
    header.forEach((name, idx) => {
      if (!name || idx >= row.length) return;
      const cell = String(row[idx] || "").trim();
      if (cell) columns[name].push(cell);
    });
  }

  function pick(...aliases) {
    for (const alias of aliases) {
      for (const [key, items] of Object.entries(columns)) {
        if (key.trim().toLowerCase() === alias.toLowerCase() && items.length) {
          return items;
        }
      }
    }
    return null;
  }

  const casual = pick(WorksheetTarget.CASUAL, "casual");
  const flat = pick(WorksheetTarget.FLAT, "flat");
  const big = pick(WorksheetTarget.BIG, "big");
  return createRouter({
    casual: casual || undefined,
    flat: flat || undefined,
    big: big || undefined,
  });
}

export async function appendRows(token, spreadsheetId, sheetTitle, rows) {
  if (!rows.length) return 0;
  await sheetsFetch(
    token,
    `/${spreadsheetId}/values/${encodeURIComponent(sheetTitle)}!A1:append?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS`,
    {
      method: "POST",
      body: JSON.stringify({ values: rows }),
    },
  );
  return rows.length;
}

export async function appendExpenses(token, spreadsheetId, target, expenses, meta = null) {
  const rows = expenses.map(asSheetRow);
  if (!rows.length) return 0;
  let current = meta;
  if (target === WorksheetTarget.TRANSFERS) {
    current = await ensureTransfersSheet(token, spreadsheetId, current);
  }
  return appendRows(token, spreadsheetId, target, rows);
}

export async function writeGrouped(token, spreadsheetId, grouped) {
  const written = {};
  let meta = await getSpreadsheetMeta(token, spreadsheetId);
  for (const target of [
    WorksheetTarget.CASUAL,
    WorksheetTarget.FLAT,
    WorksheetTarget.BIG,
    WorksheetTarget.TRANSFERS,
  ]) {
    const rows = grouped[target] || [];
    if (!rows.length) {
      written[target] = 0;
      continue;
    }
    written[target] = await appendExpenses(token, spreadsheetId, target, rows, meta);
    if (target === WorksheetTarget.TRANSFERS) {
      meta = await getSpreadsheetMeta(token, spreadsheetId);
    }
  }
  return written;
}
