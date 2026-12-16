import AsyncStorage from "@react-native-async-storage/async-storage";
import { apiBaseUrl } from "../config/env";

export const REFRESH_KEY = "refreshToken";

export const SESSION_KEYS = [
  "usuario",
  "isLoggedIn",
  "rol",
  "rolName",
  "authToken",
  "userId",
  REFRESH_KEY,
];

let refreshInFlight = null;

export async function saveAuthTokens(data) {
  if (data?.token) {
    await AsyncStorage.setItem("authToken", String(data.token));
  }
  if (data?.refreshToken) {
    await AsyncStorage.setItem(REFRESH_KEY, String(data.refreshToken));
  } else {
    await AsyncStorage.removeItem(REFRESH_KEY);
  }
}

/**
 * Canjea el refresh token por un access token nuevo.
 * Si varias llamadas vencen juntas, solo se renueva una vez.
 */
export function refreshSession() {
  if (!refreshInFlight) {
    refreshInFlight = doRefresh().finally(() => {
      refreshInFlight = null;
    });
  }
  return refreshInFlight;
}

async function doRefresh() {
  const refreshToken = await AsyncStorage.getItem(REFRESH_KEY);
  if (!refreshToken) return false;
  try {
    const response = await fetch(`${apiBaseUrl}/api/usuarios/refresh`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refreshToken }),
    });
    if (!response.ok) return false;
    const data = await response.json();
    if (!data?.token || !data?.refreshToken) return false;
    await saveAuthTokens(data);
    return true;
  } catch {
    return false;
  }
}

/** Borra la sesión local y anula el refresh token en el servidor. */
export async function endSession() {
  const refreshToken = await AsyncStorage.getItem(REFRESH_KEY);
  await AsyncStorage.multiRemove(SESSION_KEYS);
  if (!refreshToken) return;
  try {
    await fetch(`${apiBaseUrl}/api/usuarios/logout`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refreshToken }),
    });
  } catch {
    /* la sesión local ya se borró */
  }
}

/** fetch con Bearer. Si el access token venció, lo renueva y reintenta una vez. */
export async function authFetch(url, options = {}) {
  const run = async () => {
    const headers = new Headers(options.headers || {});
    headers.delete("Authorization");
    const token = await AsyncStorage.getItem("authToken");
    if (token) headers.set("Authorization", `Bearer ${token}`);
    return fetch(url, { ...options, headers });
  };

  let response = await run();
  if (response.status === 401 && !options.skipRefresh) {
    const renewed = await refreshSession();
    if (renewed) response = await run();
  }
  return response;
}
