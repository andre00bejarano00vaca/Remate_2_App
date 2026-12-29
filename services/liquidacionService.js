import apiClient from "../api/apiClient";

export async function apiClientGet(path) {
  const response = await apiClient.get(path);
  return response.data;
}
