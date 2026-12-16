import AsyncStorage from "@react-native-async-storage/async-storage";
import { apiBaseUrl } from "../config/env";
import { authFetch } from "../services/authSession";

/** Resuelve el userId numérico (cache AsyncStorage o /api/usuarios/id/{username}). */
export async function resolveUserId() {
  const stored = await AsyncStorage.getItem("userId");
  if (stored) return Number(stored);

  const username = await AsyncStorage.getItem("usuario");
  if (!username) return null;

  const res = await authFetch(`${apiBaseUrl}/api/usuarios/id/${username}`);
  if (!res.ok) return null;
  const data = await res.json();
  const id = data?.id ?? data;
  if (id != null) await AsyncStorage.setItem("userId", String(id));
  return id != null ? Number(id) : null;
}
