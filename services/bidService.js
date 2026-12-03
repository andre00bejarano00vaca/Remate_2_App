import apiClient from "../api/apiClient";

export const getBids = () => apiClient.get("/pujas");

/** Respuesta: { content, page, size, totalElements, totalPages, first, last } */
export const getBidsPaginado = async ({ page = 0, size = 20 } = {}) => {
  const response = await apiClient.get("/pujas/paginado", {
    params: { page, size },
  });
  return response.data;
};

/** Lotes adjudicados al usuario (backend: mayor puja + lote/remate FINALIZADO). */
export const getLotesGanados = async (usuarioId) => {
  if (usuarioId == null || usuarioId === "") return [];
  const response = await apiClient.get(`/pujas/ganadas/${usuarioId}`);
  return Array.isArray(response.data) ? response.data : [];
};

/** Remates paginados donde el usuario tiene lotes adjudicados. */
export const getRematesConLotesGanados = async (
  usuarioId,
  { page = 0, size = 20 } = {}
) => {
  if (usuarioId == null || usuarioId === "") {
    return { content: [], page: 0, size, totalElements: 0, totalPages: 0, last: true };
  }
  const response = await apiClient.get(`/pujas/ganadas/${usuarioId}/remates`, {
    params: { page, size },
  });
  return response.data;
};

/** Lotes adjudicados del usuario en un remate, paginados. */
export const getLotesGanadosPorRemate = async (
  usuarioId,
  remateId,
  { page = 0, size = 20 } = {}
) => {
  if (usuarioId == null || usuarioId === "" || remateId == null || remateId === "") {
    return { content: [], page: 0, size, totalElements: 0, totalPages: 0, last: true };
  }
  const response = await apiClient.get(
    `/pujas/ganadas/${usuarioId}/remate/${remateId}`,
    { params: { page, size } }
  );
  return response.data;
};

export const createBid = (data) => apiClient.post("/pujas", data);
export const updateBid = (id, data) => apiClient.put(`/pujas/${id}`, data);
export const deleteBid = (id) => apiClient.delete(`/pujas/${id}`);
