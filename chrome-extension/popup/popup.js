import { DEFAULT_SPREADSHEET_ID } from "../config.js";
import { parseStatementFile } from "../lib/parse.js";
import { defaultRouter, routeAndGroup } from "../lib/categories.js";
import {
  parseSpreadsheetId,
  tryOpenSpreadsheet,
  loadRouterFromDirectory,
  writeGrouped,
} from "../lib/sheets.js";
import { WorksheetTarget } from "../lib/models.js";

const els = {
  authStatus: document.getElementById("auth-status"),
  btnConnect: document.getElementById("btn-connect"),
  btnDisconnect: document.getElementById("btn-disconnect"),
  sheetInput: document.getElementById("sheet-input"),
  btnSaveSheet: document.getElementById("btn-save-sheet"),
  sheetStatus: document.getElementById("sheet-status"),
  bankSelect: document.getElementById("bank-select"),
  fileInput: document.getElementById("file-input"),
  btnParse: document.getElementById("btn-parse"),
  parseStatus: document.getElementById("parse-status"),
  summarySection: document.getElementById("summary-section"),
  summaryText: document.getElementById("summary-text"),
  btnAppend: document.getElementById("btn-append"),
  btnClear: document.getElementById("btn-clear"),
  writeStatus: document.getElementById("write-status"),
  helpLink: document.getElementById("help-link"),
};

/** @type {{bank:string, expenses:any[], grouped:Record<string, any[]>, files:string[]} | null} */
let pending = null;
let authToken = null;

els.helpLink.href = chrome.runtime.getURL("README.md");

init();

async function init() {
  const stored = await chrome.storage.sync.get({
    spreadsheetId: DEFAULT_SPREADSHEET_ID,
  });
  els.sheetInput.value = stored.spreadsheetId || DEFAULT_SPREADSHEET_ID;
  updateSheetHint(stored.spreadsheetId || DEFAULT_SPREADSHEET_ID);

  els.btnConnect.addEventListener("click", () => connect(true));
  els.btnDisconnect.addEventListener("click", disconnect);
  els.btnSaveSheet.addEventListener("click", saveSheet);
  els.fileInput.addEventListener("change", () => {
    els.btnParse.disabled = !els.fileInput.files?.length;
    setHint(els.parseStatus, "");
  });
  els.btnParse.addEventListener("click", parseFiles);
  els.btnAppend.addEventListener("click", appendToSheet);
  els.btnClear.addEventListener("click", clearPending);

  await connect(false);
}

function setHint(el, text, kind = "") {
  el.textContent = text || "";
  el.classList.remove("error", "ok");
  if (kind) el.classList.add(kind);
}

function updateSheetHint(id) {
  const short = id.length > 12 ? `${id.slice(0, 6)}…${id.slice(-4)}` : id;
  setHint(els.sheetStatus, `Текущая таблица: ${short}`);
}

function setAuthUi(connected) {
  if (connected) {
    els.authStatus.textContent = "Google: подключено";
    els.btnConnect.classList.add("hidden");
    els.btnDisconnect.classList.remove("hidden");
  } else {
    els.authStatus.textContent = "Google: не подключено";
    els.btnConnect.classList.remove("hidden");
    els.btnDisconnect.classList.add("hidden");
  }
}

function sendMessage(message) {
  return new Promise((resolve) => {
    chrome.runtime.sendMessage(message, (response) => {
      if (chrome.runtime.lastError) {
        resolve({ ok: false, error: chrome.runtime.lastError.message });
        return;
      }
      resolve(response || { ok: false, error: "пустой ответ" });
    });
  });
}

async function connect(interactive) {
  const res = await sendMessage({ type: "GET_AUTH_TOKEN", interactive });
  if (!res.ok) {
    authToken = null;
    setAuthUi(false);
    if (interactive) {
      setHint(
        els.sheetStatus,
        `OAuth: ${res.error}. Проверьте client_id в manifest.json и config.js.`,
        "error",
      );
    }
    return;
  }
  authToken = res.token;
  setAuthUi(true);
}

async function disconnect() {
  await sendMessage({ type: "CLEAR_AUTH_TOKEN" });
  authToken = null;
  setAuthUi(false);
}

async function saveSheet() {
  try {
    const id = parseSpreadsheetId(els.sheetInput.value);
    if (!id) throw new Error("Укажите URL или id таблицы");
    if (!authToken) await connect(true);
    if (!authToken) return;

    setHint(els.sheetStatus, "Проверяю доступ…");
    const result = await tryOpenSpreadsheet(authToken, id);
    if (!result.ok) {
      setHint(els.sheetStatus, result.message, "error");
      return;
    }
    await chrome.storage.sync.set({ spreadsheetId: id });
    els.sheetInput.value = id;
    setHint(els.sheetStatus, `Открыта «${result.title}»`, "ok");
  } catch (err) {
    setHint(els.sheetStatus, err.message || String(err), "error");
  }
}

async function parseFiles() {
  const files = Array.from(els.fileInput.files || []);
  if (!files.length) return;

  els.btnParse.disabled = true;
  setHint(els.parseStatus, "Разбираю…");
  els.writeStatus.textContent = "";

  try {
    const bankHint = els.bankSelect.value;
    const all = [];
    const banks = new Set();
    const names = [];

    for (const file of files) {
      const { bank, expenses } = await parseStatementFile(file, bankHint);
      banks.add(bank);
      names.push(file.name);
      all.push(...expenses);
    }

    let router = defaultRouter();
    const stored = await chrome.storage.sync.get({ spreadsheetId: DEFAULT_SPREADSHEET_ID });
    const spreadsheetId = stored.spreadsheetId || DEFAULT_SPREADSHEET_ID;
    if (authToken) {
      try {
        router = await loadRouterFromDirectory(authToken, spreadsheetId);
      } catch {
        // fall back to notebook defaults
      }
    }

    const grouped = routeAndGroup(all, router);
    pending = {
      bank: [...banks].join(", "),
      expenses: all,
      grouped,
      files: names,
      spreadsheetId,
    };

    els.summaryText.textContent = formatSummary(pending);
    els.summarySection.classList.remove("hidden");
    setHint(els.parseStatus, `Готово: ${all.length} расходов`, "ok");
  } catch (err) {
    pending = null;
    els.summarySection.classList.add("hidden");
    setHint(els.parseStatus, err.message || String(err), "error");
  } finally {
    els.btnParse.disabled = !els.fileInput.files?.length;
  }
}

const BANK_LABELS = {
  tbank: "T Bank",
  ozon: "Ozon",
  yandex: "Яндекс",
};

function formatBankList(raw) {
  return String(raw)
    .split(",")
    .map((part) => {
      const key = part.trim();
      return BANK_LABELS[key] || key;
    })
    .join(", ");
}

function formatSummary(state) {
  const lines = [
    `Файлы: ${state.files.join(", ")}`,
    `Банк: ${formatBankList(state.bank)}`,
    `Всего расходов: ${state.expenses.length}`,
    "",
  ];
  for (const target of [
    WorksheetTarget.CASUAL,
    WorksheetTarget.FLAT,
    WorksheetTarget.BIG,
    WorksheetTarget.TRANSFERS,
  ]) {
    const rows = state.grouped[target] || [];
    if (!rows.length) continue;
    const sum = rows.reduce((s, e) => s + e.amount, 0);
    lines.push(`${target}: ${rows.length} шт. · ${sum.toFixed(2)} ₽`);
  }
  const sample = state.expenses.slice(0, 5);
  if (sample.length) {
    lines.push("", "Примеры:");
    for (const e of sample) {
      lines.push(`· ${e.date} ${e.description.slice(0, 42)} — ${e.amount}`);
    }
  }
  return lines.join("\n");
}

async function appendToSheet() {
  if (!pending) return;
  try {
    if (!authToken) await connect(true);
    if (!authToken) throw new Error("Нужно подключить Google");

    const id = pending.spreadsheetId || parseSpreadsheetId(els.sheetInput.value);
    setHint(els.writeStatus, "Записываю…");
    const written = await writeGrouped(authToken, id, pending.grouped);
    const parts = Object.entries(written)
      .filter(([, n]) => n > 0)
      .map(([k, n]) => `${k}: ${n}`);
    setHint(
      els.writeStatus,
      parts.length ? `Добавлено — ${parts.join(", ")}` : "Нечего записывать",
      "ok",
    );
  } catch (err) {
    setHint(els.writeStatus, err.message || String(err), "error");
  }
}

function clearPending() {
  pending = null;
  els.summarySection.classList.add("hidden");
  els.summaryText.textContent = "";
  els.fileInput.value = "";
  els.btnParse.disabled = true;
  setHint(els.parseStatus, "");
  setHint(els.writeStatus, "");
}
