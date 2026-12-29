import apiClient from "../api/apiClient";

export const getLots = async ({ alcance } = {}) => {
  const response = await apiClient.get("/lotes", {
    params: alcance ? { alcance } : undefined,
  });
  return response.data;
};

/** Respuesta: { content, page, size, totalElements, totalPages, first, last } */
export const getLotsPaginado = async ({ page = 0, size = 20, alcance } = {}) => {
  const response = await apiClient.get("/lotes/paginado", {
    params: alcance ? { page, size, alcance } : { page, size },
  });
  return response.data;
};

export const getLotsByRemate = async (id) => {
  const response = await apiClient.get(`/lotes/${id}`);
  return response.data;
};

export const createLot = async (payload) => {
  const response = await apiClient.post("/lotes", payload);
  return response.data;
};

export const updateLot= async (id, payload) => {
  console.log(payload)
  const response = await apiClient.put(`/lotes/${id}`, payload);
  return response.data;
};

export const deleteLot = async (id) => {
  await apiClient.delete(`/lotes/${id}`);
};
