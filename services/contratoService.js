import { apiBaseUrl } from "../config/env";
import { generarContratoLote } from "../components/generarContratoLote";
import { authFetch } from "./authSession";

/**
 * Obtiene los datos del contrato de venta FEGASARAM y genera el PDF.
 * El lote tiene que estar cerrado y, si la puja fue de pista, con comprador asignado.
 */
export async function generarContratoParaLote(remateId, loteId) {
  if (remateId == null || loteId == null) {
    throw new Error("Faltan remate o lote para el contrato");
  }

  const res = await authFetch(`${apiBaseUrl}/api/contratos/${remateId}/${loteId}`);

  if (res.status === 404 || res.status === 409 || res.status === 403) {
    let message = "Este lote todavía no admite contrato.";
    try {
      const body = await res.json();
      if (body?.error) message = body.error;
    } catch {
      /* el cuerpo no era JSON */
    }
    throw new Error(message);
  }
  if (!res.ok) {
    const body = await res.text();
    throw new Error(body || `No se pudo obtener el contrato (${res.status})`);
  }

  const contrato = await res.json();
  return generarContratoLote(contrato);
}
