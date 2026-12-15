import apiClient from "../api/apiClient";

function apiError(error, fallback) {
  const status = error?.response?.status;
  if (status === 404) {
    return "La bitácora aún no está disponible en el servidor. Hay que desplegar el backend actualizado.";
  }
  if (status === 403) {
    return "Solo personal autorizado puede ver la bitácora.";
  }
  if (status === 401) {
    return "Sesión expirada. Volvé a iniciar sesión.";
  }
  const data = error?.response?.data;
  if (typeof data === "string" && data.trim() && !/^not\s*found$/i.test(data.trim())) {
    return data;
  }
  if (data?.error) return String(data.error);
  if (data?.message) return String(data.message);
  const msg = error?.message || "";
  if (/request failed with status code 404/i.test(msg) || /^not\s*found$/i.test(msg.trim())) {
    return "La bitácora aún no está disponible en el servidor. Hay que desplegar el backend actualizado.";
  }
  return msg || fallback;
}

/** Lista eventos de adjudicación. Opcional: filtrar por remateId. */
export async function getBitacoraAdjudicacion({ remateId } = {}) {
  try {
    const response = await apiClient.get("/bitacora-adjudicacion", {
      params: remateId != null ? { remateId } : undefined,
    });
    return Array.isArray(response.data) ? response.data : [];
  } catch (error) {
    throw new Error(apiError(error, "No se pudo cargar la bitácora"));
  }
}

export async function getBitacoraPorRemate(remateId) {
  try {
    const response = await apiClient.get(
      `/bitacora-adjudicacion/remate/${remateId}`
    );
    return Array.isArray(response.data) ? response.data : [];
  } catch (error) {
    throw new Error(apiError(error, "No se pudo cargar la bitácora del remate"));
  }
}
