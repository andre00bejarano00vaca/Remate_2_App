/** "13599.02" → "13.599,02". Devuelve "" si no es un número. */
export function formatBs(value) {
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n)) return "";
  return n.toLocaleString("es-BO", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

/**
 * Montos del lote a partir de peso promedio, precio por kg y cantidad.
 * Devuelve null si faltan datos para calcular.
 */
export function calcularMontosLote(lote) {
  if (!lote) return null;
  const peso = Number(lote.pesoPromedioKg);
  const precio = Number(lote.precioPorKg);
  if (!Number.isFinite(peso) || !Number.isFinite(precio)) return null;
  const porUnidad = peso * precio;
  const cantidad = Number(lote.cantidadCabezas);
  return {
    porUnidad,
    total: Number.isFinite(cantidad) ? porUnidad * cantidad : null,
  };
}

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
