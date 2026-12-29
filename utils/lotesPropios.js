import { isPersonalCabanaRolName, normalizeRolName } from "./roles";

export function esCabanero(rolName) {
  return normalizeRolName(rolName) === "CABANERO";
}

/** Cabañas que este usuario puede defender: la asignada, o las que tiene a cargo. */
export function idsCabanasPropias({ userId, rolName, cabanaId, cabanaIds, cabanas }) {
  const ids = new Set();
  const deCabana = isPersonalCabanaRolName(rolName) || esCabanero(rolName);
  if (!deCabana) return ids;
  for (const id of cabanaIds ?? []) {
    if (id != null) ids.add(Number(id));
  }
  if (cabanaId != null) {
    ids.add(Number(cabanaId));
  }
  if (esCabanero(rolName) && userId != null) {
    for (const cabana of cabanas ?? []) {
      if (cabana?.id != null && Number(cabana?.responsable?.id) === Number(userId)) {
        ids.add(Number(cabana.id));
      }
    }
  }
  return ids;
}

export function loteEsDeCabanas(lote, cabanaIds) {
  const id = lote?.cabana?.id;
  return id != null && cabanaIds.has(Number(id));
}

export function lotesPropiosDelRemate(lotes, remateId, cabanaIds) {
  return (lotes ?? [])
    .filter((lote) => Number(lote?.remate?.id) === Number(remateId))
    .filter((lote) => loteEsDeCabanas(lote, cabanaIds))
    .filter((lote) => lote?.visible !== false)
    .sort((a, b) =>
      String(a.numLote || a.id).localeCompare(String(b.numLote || b.id), "es", {
        numeric: true,
      })
    );
}

export function estadoLotePropio(lote, loteActualId) {
  const estado = String(lote?.estado || "")
    .trim()
    .toUpperCase();
  if (loteActualId != null && Number(lote?.id) === Number(loteActualId) && estado !== "FINALIZADO") {
    return "En pista";
  }
  if (estado === "FINALIZADO") return "Vendido";
  return "Pendiente";
}
