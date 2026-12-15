import { normalizeModoVenta, pesoTotalDeLote } from "./modoVenta";

/** "13599.02" → "13.599,02". Devuelve "" si no es un número. */
export function formatBs(value) {
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n)) return "";
  return n.toLocaleString("es-BO", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

/** Cabezas: campo numérico o primer número del texto "5 (vacas)". */
export function resolveCantidadCabezas(lote) {
  if (!lote) return null;
  const n = Number(lote.cantidadCabezas);
  if (Number.isFinite(n) && n > 0) return n;
  const m = String(lote.cantidadAnimales || "").match(/(\d+(?:[.,]\d+)?)/);
  if (!m) return null;
  const parsed = Number(String(m[1]).replace(",", "."));
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

function positive(n) {
  return Number.isFinite(n) && n > 0 ? n : null;
}

/**
 * Montos de catálogo (precio inicial del lote), no la puja en vivo.
 * Ignora ceros: no inventa 0,00 Bs.
 */
export function calcularMontosLote(lote) {
  if (!lote) return null;
  const modo = normalizeModoVenta(lote.modoVenta);
  const cantidad = resolveCantidadCabezas(lote);

  if (modo === "AL_PESO") {
    const precioKg = positive(Number(lote.precioPorKg ?? lote.precio));
    const pesoTotal = positive(pesoTotalDeLote(lote));
    const pesoProm = positive(Number(lote.pesoPromedioKg));
    if (precioKg == null) return null;
    return {
      porUnidad: pesoProm != null ? pesoProm * precioKg : null,
      total: pesoTotal != null ? pesoTotal * precioKg : null,
      pesoTotal,
      pesoPromedio: pesoProm,
    };
  }

  if (modo === "POR_BULTO") {
    const unitario = positive(Number(lote.precio));
    if (unitario == null) return null;
    return {
      porUnidad: unitario,
      total: cantidad != null ? unitario * cantidad : null,
    };
  }

  const peso = positive(Number(lote.pesoPromedioKg));
  const precio = positive(Number(lote.precioPorKg));
  if (peso == null || precio == null) return null;
  const porUnidad = peso * precio;
  return {
    porUnidad,
    total: cantidad != null ? porUnidad * cantidad : null,
  };
}

/**
 * Montos en vivo a partir del valor del contador/puja.
 * NORMAL: total = valor; promedio = valor / animales
 * POR_BULTO: unitario = valor; total = valor × animales
 * AL_PESO: Bs/kg = valor; total = valor × pesoTotal; promedio animal = valor × pesoPromedio
 */
export function calcularMontosDesdePuja(lote, valorContador) {
  const valor = Number(valorContador);
  if (!Number.isFinite(valor) || valor < 0) return null;
  if (!lote) {
    return { porUnidad: null, total: valor };
  }

  const modo = normalizeModoVenta(lote.modoVenta);
  const cantidad = resolveCantidadCabezas(lote);

  if (modo === "AL_PESO") {
    const pesoTotal = positive(pesoTotalDeLote(lote));
    const pesoProm = positive(Number(lote.pesoPromedioKg));
    return {
      porUnidad: pesoProm != null ? valor * pesoProm : null,
      total: pesoTotal != null ? valor * pesoTotal : null,
      precioKg: valor,
      pesoTotal,
      pesoPromedio: pesoProm,
    };
  }

  if (modo === "POR_BULTO") {
    return {
      porUnidad: valor,
      total: cantidad != null ? valor * cantidad : null,
    };
  }

  // NORMAL: la puja es el total del lote
  return {
    porUnidad: cantidad != null ? valor / cantidad : null,
    total: valor,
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
