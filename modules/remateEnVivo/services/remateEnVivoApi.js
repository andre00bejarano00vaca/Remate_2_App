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
