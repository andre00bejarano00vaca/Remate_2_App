import AsyncStorage from "@react-native-async-storage/async-storage";
import { apiBaseUrl } from "../config/env";
import { generarContratoLote } from "../components/generarContratoLote";

/**
 * Obtiene la puja ganadora del lote y genera el PDF del contrato.
 * Funciona con el remate aún en curso.
 */
export async function generarContratoParaLote(remateId, loteId) {
  if (remateId == null || loteId == null) {
    throw new Error("Faltan remate o lote para el contrato");
  }

  const token = await AsyncStorage.getItem("authToken");
  const res = await fetch(
    `${apiBaseUrl}/api/pujas/contrato/${remateId}/${loteId}`,
    {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    }
  );

  if (res.status === 404) {
    throw new Error("Este lote aún no tiene puja ganadora.");
  }
  if (!res.ok) {
    const body = await res.text();
    throw new Error(body || `No se pudo obtener el ganador (${res.status})`);
  }

  const puja = await res.json();
  return generarContratoLote(puja);
}
