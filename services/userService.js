import apiClient from "../api/apiClient";

export const getUsers = async () => {
  const response = await apiClient.get("/usuarios");
  return response.data;
};

/** Respuesta: { content, page, size, totalElements, totalPages, first, last } */
/** Usuarios con rol CABAÑERO (candidatos a responsable de una cabaña). */
export const getCabaneros = async () => {
  const response = await apiClient.get("/usuarios/cabaneros");
  return response.data;
};

/** Usuarios con rol JEFE_DE_CORRALES (asignables a un remate). */
export const getJefesCorrales = async () => {
  const response = await apiClient.get("/usuarios/jefes-corrales");
  return response.data;
};

/** Catálogo de roles (incluye JEFE_DE_CORRALES si está sembrado). */
export const getRoles = async () => {
  const response = await apiClient.get("/roles");
  return response.data;
};

export const getUsersPaginado = async ({ page = 0, size = 20 } = {}) => {
  const response = await apiClient.get("/usuarios/paginado", {
    params: { page, size },
  });
  return response.data;
};

export const createteUser = async (payload) => {
  const response = await apiClient.post(`/usuarios/registrar`, payload);
  return response.data;
};

export const updateUser = async (id, payload) => {
  console.log("🟢 Enviando actualización de usuario:");
  console.log("ID:", id);
  console.log("Payload:", payload);

  const response = await apiClient.put(`/usuarios/${id}`, payload);

  console.log("✅ Respuesta del servidor:", response.data);
  return response.data;
};


export const deleteUser = async (id) => {
  await apiClient.delete(`/usuarios/${id}`);
};
