import apiClient from "../../../api/apiClient";

export const isModoEnVivo = (remate) =>
  String(remate?.modoOperacion ?? "")
    .trim()
    .toUpperCase() === "EN_VIVO";

export const isLoteFinalizado = (lote) =>
  String(lote?.estado ?? "")
    .trim()
    .toLowerCase() === "finalizado";

export async function setLoteActual(remateId, loteId) {
  const { data } = await apiClient.put(`/remates/${remateId}/lote-actual/${loteId}`);
  return data;
}

export async function setUrlTransmision(remateId, urlTransmision) {
  const { data } = await apiClient.put(`/remates/${remateId}/transmision`, {
    urlTransmision: urlTransmision ?? null,
  });
  return data;
}

export async function finalizarLote(loteId) {
  const { data } = await apiClient.put(`/lotes/${loteId}/finalizar`);
  return data;
}

export async function reactivarLote(loteId) {
  const { data } = await apiClient.put(`/lotes/${loteId}/reactivar`);
  return data;
}

export async function getLotesDeRemate(remateId) {
  const { data } = await apiClient.get("/lotes");
  const list = Array.isArray(data) ? data : data?.content ?? [];
  return list.filter(
    (l) =>
      l.visible !== false &&
      (l.remate?.id === remateId || l.remateId === remateId)
  );
}

/** Guarda el orden de salida. ids[0] = primer lote en pista. */
export async function setOrdenSalida(remateId, ids, lotesById = null) {
  const orderedIds = Array.isArray(ids) ? ids : [];
  try {
    const { data } = await apiClient.put(`/remates/${remateId}/orden-salida`, {
      ids: orderedIds,
    });
    return data;
  } catch (e) {
    const status = e?.response?.status;
    // Backend viejo sin el endpoint: intenta persistir ordenSalida lote a lote
    if (status !== 404 || !lotesById) throw e;
    const results = [];
    for (let i = 0; i < orderedIds.length; i += 1) {
      const id = orderedIds[i];
      const prev = lotesById.get?.(id) || lotesById[id];
      if (!prev) continue;
      const { data } = await apiClient.put(`/lotes/${id}`, {
        ...prev,
        id,
        ordenSalida: i + 1,
        remate: prev.remate?.id ? { id: prev.remate.id } : prev.remate,
        cabana: prev.cabana?.id ? { id: prev.cabana.id } : prev.cabana,
      });
      results.push(data);
    }
    return results;
  }
}

/** Compara por ordenSalida (1..n); si falta, cae a N° de lote. */
export function compareLotesPorSalida(a, b) {
  const oa = Number(a?.ordenSalida);
  const ob = Number(b?.ordenSalida);
  const ha = Number.isFinite(oa) && oa > 0;
  const hb = Number.isFinite(ob) && ob > 0;
  if (ha && hb && oa !== ob) return oa - ob;
  if (ha && !hb) return -1;
  if (!ha && hb) return 1;

  const na = Number(a?.numLote);
  const nb = Number(b?.numLote);
  if (Number.isFinite(na) && Number.isFinite(nb) && na !== nb) return na - nb;
  return String(a?.numLote ?? a?.id).localeCompare(
    String(b?.numLote ?? b?.id),
    "es",
    { numeric: true }
  );
}
