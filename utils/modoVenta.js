export const MODOS_VENTA = [
  {
    value: "NORMAL",
    label: "Normal",
    hint: "Puja en Bs totales del lote",
  },
  {
    value: "AL_PESO",
    label: "Al peso",
    hint: "Puja en Bs/kg · total = precio × peso total",
  },
  {
    value: "POR_BULTO",
    label: "Por bulto",
    hint: "Puja en Bs/animal · total = precio × cantidad",
  },
];

export function normalizeModoVenta(raw) {
  const n = String(raw ?? "")
    .trim()
    .toUpperCase()
    .replace(/[-\s]+/g, "_");
  if (n === "AL_PESO" || n === "PESO" || n === "POR_PESO") return "AL_PESO";
  if (n === "POR_BULTO" || n === "BULTO" || n === "POR_ANIMAL") return "POR_BULTO";
  return "NORMAL";
}

export function etiquetaUnidad(modo) {
  const m = normalizeModoVenta(modo);
  if (m === "AL_PESO") return "Bs/kg";
  if (m === "POR_BULTO") return "Bs/animal";
  return "Bs";
}

export function pesoTotalDeLote(lote) {
  if (!lote) return null;
  if (lote.pesoTotalKg != null && Number.isFinite(Number(lote.pesoTotalKg))) {
    return Number(lote.pesoTotalKg);
  }
  const prom = lote.pesoPromedioKg != null ? Number(lote.pesoPromedioKg) : null;
  const cant = lote.cantidadCabezas != null ? Number(lote.cantidadCabezas) : null;
  if (prom != null && cant != null && cant > 0) return prom * cant;
  return null;
}

export function totalDesdeContador(valor, lote) {
  if (valor == null || !Number.isFinite(Number(valor))) return null;
  const v = Number(valor);
  const modo = normalizeModoVenta(lote?.modoVenta);
  if (modo === "AL_PESO") {
    const peso = pesoTotalDeLote(lote);
    return peso != null ? v * peso : null;
  }
  if (modo === "POR_BULTO") {
    const cant = lote?.cantidadCabezas != null ? Number(lote.cantidadCabezas) : null;
    return cant != null && cant > 0 ? v * cant : null;
  }
  return v;
}

/**
 * Texto corto que explica cómo se llegó al total (para UI).
 * Ej: "6.200 Bs/kg × 2.000 kg"
 */
export function formulaTotalDesdePuja(valorContador, lote) {
  const valor = Number(valorContador);
  if (!Number.isFinite(valor) || valor < 0 || !lote) return null;
  const modo = normalizeModoVenta(lote.modoVenta);
  const fmt = (n) =>
    Number(n).toLocaleString("es-BO", {
      minimumFractionDigits: 0,
      maximumFractionDigits: 2,
    });

  if (modo === "AL_PESO") {
    const peso = pesoTotalDeLote(lote);
    if (peso == null) return null;
    return `${fmt(valor)} Bs/kg × ${fmt(peso)} kg`;
  }
  if (modo === "POR_BULTO") {
    const cant = Number(lote.cantidadCabezas);
    if (!Number.isFinite(cant) || cant <= 0) return null;
    return `${fmt(valor)} Bs/animal × ${fmt(cant)} animales`;
  }
  return `${fmt(valor)} Bs (total del lote)`;
}

export function formulaPromedioAnimal(valorContador, lote) {
  const valor = Number(valorContador);
  if (!Number.isFinite(valor) || valor < 0 || !lote) return null;
  const modo = normalizeModoVenta(lote.modoVenta);
  const fmt = (n) =>
    Number(n).toLocaleString("es-BO", {
      minimumFractionDigits: 0,
      maximumFractionDigits: 2,
    });

  if (modo === "AL_PESO") {
    const pesoProm = Number(lote.pesoPromedioKg);
    if (!Number.isFinite(pesoProm) || pesoProm <= 0) return null;
    return `${fmt(valor)} Bs/kg × ${fmt(pesoProm)} kg/animal`;
  }
  if (modo === "POR_BULTO") {
    return `${fmt(valor)} Bs/animal (puja)`;
  }
  const cant = Number(lote.cantidadCabezas);
  if (!Number.isFinite(cant) || cant <= 0) return null;
  return `${fmt(valor)} Bs ÷ ${fmt(cant)} animales`;
}
