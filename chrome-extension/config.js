/**
 * Google Cloud OAuth client ID for a "Chrome Extension" application type.
 *
 * 1. Open https://console.cloud.google.com/apis/credentials
 * 2. Create OAuth client → Application type: Chrome Extension
 * 3. Item ID = your extension id from chrome://extensions (after Load unpacked)
 * 4. Paste the client id below (…apps.googleusercontent.com)
 * 5. Also put the same value in manifest.json → oauth2.client_id
 * 6. Enable Google Sheets API (+ Drive API if using drive.file)
 */
export const OAUTH_CLIENT_ID = "YOUR_CHROME_EXTENSION_CLIENT_ID.apps.googleusercontent.com";

export const DEFAULT_SPREADSHEET_ID = "1M4X9kFTgdTYL68QnBRIUkSA2IhV3hz00opUqaOC8Rcw";
