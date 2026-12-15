import AsyncStorage from "@react-native-async-storage/async-storage";
import { canOpenAdminPanel } from "./roles";

/** Lee rolId + rolName del storage y decide si puede abrir el panel admin/jefe. */
export async function loadPanelAccess() {
  const [rol, rolName] = await AsyncStorage.multiGet(["rol", "rolName"]).then(
    (pairs) => pairs.map(([, v]) => v)
  );
  const rolId = rol != null && rol !== "" ? Number(rol) : null;
  const canAccess = canOpenAdminPanel({
    rolId: Number.isFinite(rolId) ? rolId : null,
    rolName,
  });
  return { rolId, rolName, canAccess };
}

export const SESSION_KEYS = [
  "usuario",
  "isLoggedIn",
  "rol",
  "rolName",
  "authToken",
  "userId",
];
