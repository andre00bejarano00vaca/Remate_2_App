import axios from "axios";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { apiBaseUrl } from "../config/env";
import { endSession, refreshSession } from "../services/authSession";

const apiClient = axios.create({
  baseURL: `${apiBaseUrl}/api`,
});

apiClient.interceptors.request.use(async (config) => {
  const token = await AsyncStorage.getItem("authToken");
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

apiClient.interceptors.response.use(
  (response) => response,
  async (error) => {
    const original = error?.config;
    const url = String(original?.url || "");
    if (
      error?.response?.status === 401 &&
      original &&
      !original._retry &&
      !url.includes("/usuarios/refresh") &&
      !url.includes("/usuarios/login")
    ) {
      original._retry = true;
      const renewed = await refreshSession();
      if (renewed) {
        const token = await AsyncStorage.getItem("authToken");
        original.headers = original.headers || {};
        original.headers.Authorization = `Bearer ${token}`;
        return apiClient(original);
      }
      await endSession();
    }
    return Promise.reject(error);
  }
);

export default apiClient;
