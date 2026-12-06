/**
 * Service worker: OAuth token helpers for the popup.
 */

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type === "GET_AUTH_TOKEN") {
    getAuthToken(Boolean(message.interactive))
      .then((token) => sendResponse({ ok: true, token }))
      .catch((err) => sendResponse({ ok: false, error: err.message || String(err) }));
    return true;
  }
  if (message?.type === "CLEAR_AUTH_TOKEN") {
    clearAuthToken()
      .then(() => sendResponse({ ok: true }))
      .catch((err) => sendResponse({ ok: false, error: err.message || String(err) }));
    return true;
  }
  return false;
});

function getAuthToken(interactive) {
  return new Promise((resolve, reject) => {
    chrome.identity.getAuthToken({ interactive }, (token) => {
      if (chrome.runtime.lastError || !token) {
        reject(new Error(chrome.runtime.lastError?.message || "OAuth token unavailable"));
        return;
      }
      resolve(token);
    });
  });
}

async function clearAuthToken() {
  const token = await new Promise((resolve) => {
    chrome.identity.getAuthToken({ interactive: false }, (t) => resolve(t || null));
  });
  if (!token) return;
  await new Promise((resolve) => {
    chrome.identity.removeCachedAuthToken({ token }, () => resolve());
  });
  try {
    await fetch(`https://accounts.google.com/o/oauth2/revoke?token=${encodeURIComponent(token)}`);
  } catch {
    // ignore revoke network errors
  }
}
