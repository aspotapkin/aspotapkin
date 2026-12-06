/**
 * @param {string} filename
 * @param {ArrayBuffer|Uint8Array|null} data
 * @param {string|null} pdfText
 */
export async function detectBank(filename, data = null, pdfText = null) {
  const name = (filename || "").toLowerCase();
  const suffix = name.includes(".") ? `.${name.split(".").pop()}` : "";

  if (suffix === ".csv" || suffix === ".txt" || name.includes("operation") || name.includes("tbank") || name.includes("tinkoff")) {
    if (suffix === ".csv" || suffix === ".txt") {
      if (data) {
        const bytes = data instanceof Uint8Array ? data : new Uint8Array(data);
        const head = bytes.slice(0, 4000);
        const utf8 = new TextDecoder("utf-8", { fatal: false }).decode(head);
        let cp1251 = "";
        try {
          cp1251 = new TextDecoder("windows-1251", { fatal: false }).decode(head);
        } catch {
          cp1251 = "";
        }
        const text = utf8 + cp1251;
        if (text.includes("Категория по-умолчанию") || text.includes("Дата операции")) {
          return "tbank";
        }
      }
      if (suffix === ".csv") return "tbank";
    }
  }

  if (suffix === ".pdf") {
    const lower = (pdfText || "").toLowerCase();
    if (lower.includes("озон банк") || (lower.includes("ozon") && lower.includes("справка о движении"))) {
      return "ozon";
    }
    if (lower.includes("яндекс банк") || lower.includes("счёт эдс") || name.includes("yandex")) {
      return "yandex";
    }
    if (name.includes("ozon")) return "ozon";
    if (name.includes("yandex") || name.includes("яндекс")) return "yandex";
  }

  throw new Error(
    `Не удалось определить банк для «${filename}». Выберите T Bank / Ozon / Яндекс вручную.`,
  );
}
