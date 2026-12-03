import AsyncStorage from "@react-native-async-storage/async-storage";
import { apiBaseUrl } from "../config/env";

/** Resuelve el userId numérico (cache AsyncStorage o /api/usuarios/id/{username}). */
export async function resolveUserId() {
  const stored = await AsyncStorage.getItem("userId");
  if (stored) return Number(stored);

  const username = await AsyncStorage.getItem("usuario");
  const token = await AsyncStorage.getItem("authToken");
  if (!username || !token) return null;

  const res = await fetch(`${apiBaseUrl}/api/usuarios/id/${username}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) return null;
  const data = await res.json();
  const id = data?.id ?? data;
  if (id != null) await AsyncStorage.setItem("userId", String(id));
  return id != null ? Number(id) : null;
}
