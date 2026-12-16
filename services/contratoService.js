import { apiBaseUrl } from "../config/env";
import { generarContratoLote } from "../components/generarContratoLote";
import { authFetch } from "./authSession";

/**
 * Obtiene la puja ganadora del lote y genera el PDF del contrato.
 * Funciona con el remate aún en curso.
 */
export async function generarContratoParaLote(remateId, loteId) {
  if (remateId == null || loteId == null) {
    throw new Error("Faltan remate o lote para el contrato");
  }

  const res = await authFetch(
    `${apiBaseUrl}/api/pujas/contrato/${remateId}/${loteId}`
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
