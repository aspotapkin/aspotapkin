# Expenses Parser — Chrome extension (MV3)

Parses **T Bank** CSV, **Ozon** PDF, and **Yandex** PDF statements and appends rows to your Google Sheet via **user OAuth**.

Writes only **Дата, Трата, Категория, Стоимость**. Routes to **Повседневные / Квартира / Крупные** (using notebook rename map + live **Справочники** when present). Transfers / unmatched → **Переводы** (blank category). Yandex merchants like `YANDEX*4121*TAXI` are preserved and written as literal text (`USER_ENTERED` + leading `'`).

Default spreadsheet id: `1M4X9kFTgdTYL68QnBRIUkSA2IhV3hz00opUqaOC8Rcw` (change in the popup like `/set_sheet`).

## Load unpacked

1. Open `chrome://extensions`
2. Enable **Developer mode** (top right)
3. **Load unpacked** → select this `chrome-extension/` folder
4. Copy the extension **ID** shown on the card (needed for OAuth)

## Google Cloud OAuth setup

1. [Google Cloud Console → APIs & Services](https://console.cloud.google.com/apis/)
2. Create or pick a project
3. Enable **Google Sheets API** (and **Google Drive API** if you use the `drive.file` scope)
4. **Credentials → Create credentials → OAuth client ID**
   - Application type: **Chrome Extension**
   - Item ID: paste the extension ID from `chrome://extensions`
5. Copy the **Client ID** (`….apps.googleusercontent.com`)
6. Put that client ID in **both** places:
   - `manifest.json` → `oauth2.client_id`
   - `config.js` → `OAUTH_CLIENT_ID`
7. Reload the extension on `chrome://extensions`
8. Open the popup → **Подключить** → sign in with the Google account that owns/can edit the spreadsheet

### Scopes

- `https://www.googleapis.com/auth/spreadsheets`
- `https://www.googleapis.com/auth/drive.file`

### OAuth consent screen

For personal use, add your Google account as a **test user** while the app is in Testing.

## Use

1. **Подключить** Google
2. Paste spreadsheet **URL or id** → **Сохранить** (validates access)
3. Choose bank (**Авто** / T Bank / Ozon / Yandex)
4. Upload one or more statement files → **Разобрать**
5. Review the summary → **Добавить в таблицу**

## Notes / assumptions

- Sber later; BNB out of scope (same as bot v1)
- PDF text is extracted with Mozilla **pdf.js** (vendored under `vendor/`)
- Ozon parsing uses text-line heuristics (faithful to the Python table parser’s fields)
- Category lists prefer sheet **Справочники**; otherwise notebook defaults from the bot
- DW / MMYY are never written (sheet formulas own them)
