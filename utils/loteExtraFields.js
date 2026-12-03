/** Campos descriptivos opcionales del lote (solo se muestran si tienen valor). */
export const LOTE_EXTRA_FIELD_DEFS = [
  { key: "cantidadAnimales", label: "Cantidad" },
  { key: "clase", label: "Clase" },
  { key: "edad", label: "Edad" },
  { key: "lugarProcedencia", label: "Lugar de procedencia" },
  { key: "horaLlegada", label: "Hora de llegada" },
];

export function hasLoteExtraValue(value) {
  if (value == null) return false;
  return String(value).trim() !== "";
}

/** Devuelve [{ key, label, value }] solo con campos rellenados. */
export function getFilledLoteExtraFields(lote) {
  if (!lote || typeof lote !== "object") return [];
  return LOTE_EXTRA_FIELD_DEFS.filter((def) => hasLoteExtraValue(lote[def.key])).map(
    (def) => ({
      key: def.key,
      label: def.label,
      value: String(lote[def.key]).trim(),
    })
  );
}
