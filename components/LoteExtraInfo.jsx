import React from "react";
import { View, Text, StyleSheet } from "react-native";
import {
  calcularMontosDesdePuja,
  calcularMontosLote,
  formatBs,
  getFilledLoteExtraFields,
  resolveCantidadCabezas,
} from "../utils/loteExtraFields";
import {
  formulaPromedioAnimal,
  formulaTotalDesdePuja,
  normalizeModoVenta,
  pesoTotalDeLote,
} from "../utils/modoVenta";
import { CattleColors } from "../styles/colors";

/**
 * Campos opcionales del lote.
 * mode: "rows" | "inline" | "lines"
 * valorPuja: si viene, calcula promedio/total desde la puja en vivo (no el catálogo).
 */
export default function LoteExtraInfo({
  lote,
  mode = "lines",
  valorPuja = null,
  labelStyle,
  valueStyle,
  lineStyle,
  style,
}) {
  const fields = [
    ...getFilledLoteExtraFields(lote),
    ...getMontosLote(lote, valorPuja),
  ];
  if (fields.length === 0) return null;

  if (mode === "inline") {
    return (
      <Text style={[styles.inline, style]} numberOfLines={2}>
        {fields.map((f) => `${f.label}: ${f.value}`).join(" · ")}
      </Text>
    );
  }

  if (mode === "rows") {
    return (
      <View style={style}>
        {fields.map((f, index) => (
          <View key={f.key}>
            {index > 0 ? <View style={styles.divider} /> : null}
            <View style={styles.row}>
              <Text style={[styles.rowLabel, labelStyle]}>{f.label}</Text>
              <Text style={[styles.rowValue, valueStyle]} numberOfLines={2}>
                {f.value}
              </Text>
            </View>
          </View>
        ))}
      </View>
    );
  }

  return (
    <View style={style}>
      {fields.map((f) => (
        <Text key={f.key} style={[styles.line, lineStyle]}>
          <Text style={[styles.lineLabel, labelStyle]}>{f.label}: </Text>
          <Text style={[styles.lineValue, valueStyle]}>{f.value}</Text>
        </Text>
      ))}
    </View>
  );
}

function pushIfPositive(items, key, label, value, suffix = " Bs") {
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) return;
  const formatted = formatBs(n);
  if (!formatted) return;
  items.push({ key, label, value: `${formatted}${suffix}` });
}

/** Peso / precios / montos. Con valorPuja usa la puja en vivo. */
function getMontosLote(lote, valorPuja) {
  const items = [];
  if (!lote) return items;
  const modo = normalizeModoVenta(lote.modoVenta);
  const live = valorPuja != null && Number.isFinite(Number(valorPuja));
  const montos = live
    ? calcularMontosDesdePuja(lote, valorPuja)
    : calcularMontosLote(lote);

  const cabezas = resolveCantidadCabezas(lote);
  if (cabezas != null && lote.cantidadAnimales == null) {
    items.push({ key: "cabezas", label: "Animales", value: String(cabezas) });
  }

  const pesoT = pesoTotalDeLote(lote);
  const pesoProm = Number(lote.pesoPromedioKg);

  if (modo === "AL_PESO" || (Number.isFinite(pesoProm) && pesoProm > 0)) {
    if (Number.isFinite(pesoProm) && pesoProm > 0) {
      items.push({
        key: "peso",
        label: "Peso unitario promedio",
        value: `${formatBs(pesoProm)} kg`,
      });
    }
    if (pesoT != null && pesoT > 0) {
      items.push({
        key: "pesoTotal",
        label: "Peso total",
        value: `${formatBs(pesoT)} kg`,
      });
    }
  }

  if (modo === "AL_PESO") {
    items.push({
      key: "modoHint",
      label: "Modo de venta",
      value: "Al peso (la puja es Bs por kilo)",
    });
  } else if (modo === "POR_BULTO") {
    items.push({
      key: "modoHint",
      label: "Modo de venta",
      value: "Por bulto (la puja es Bs por animal)",
    });
  }

  if (live && modo === "AL_PESO") {
    pushIfPositive(items, "precioKg", "Precio por kg (puja)", Number(valorPuja));
  } else if (!live && modo === "AL_PESO") {
    const precioKg = lote.precioPorKg ?? lote.precio;
    pushIfPositive(items, "precioKg", "Precio por kg", precioKg);
  } else if (!live && lote.precioPorKg != null && Number(lote.precioPorKg) > 0) {
    pushIfPositive(items, "precioKg", "Precio por kg", lote.precioPorKg);
  }

  if (montos) {
    const labelUnidad =
      modo === "POR_BULTO"
        ? live
          ? "Precio unitario (puja)"
          : "Precio unitario"
        : modo === "AL_PESO"
          ? "Precio promedio / animal"
          : live
            ? "Precio promedio / animal"
            : "Precio promedio / animal";
    pushIfPositive(items, "porUnidad", labelUnidad, montos.porUnidad);
    if (live) {
      const fProm = formulaPromedioAnimal(valorPuja, lote);
      if (fProm && montos.porUnidad != null) {
        items.push({
          key: "formulaProm",
          label: "Cálculo promedio",
          value: fProm,
        });
      }
    }
    pushIfPositive(
      items,
      "total",
      live ? "Precio total (puja)" : "Precio total",
      montos.total
    );
    if (live) {
      const fTot = formulaTotalDesdePuja(valorPuja, lote);
      if (fTot && montos.total != null) {
        items.push({
          key: "formulaTotal",
          label: "Cálculo total",
          value: fTot,
        });
      }
    }
  }

  return items;
}

const styles = StyleSheet.create({
  inline: {
    fontSize: 12,
    color: "#666",
    marginTop: 4,
  },
  line: {
    fontSize: 13,
    color: "#555",
    marginTop: 2,
  },
  lineLabel: {
    fontWeight: "600",
    color: "#444",
  },
  lineValue: {
    fontWeight: "400",
  },
  row: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    gap: 12,
    paddingVertical: 6,
  },
  rowLabel: {
    fontSize: 13,
    color: CattleColors.mediumGray || "#666",
    flexShrink: 0,
  },
  rowValue: {
    fontSize: 14,
    fontWeight: "600",
    color: CattleColors.black || "#111",
    flex: 1,
    textAlign: "right",
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: "#ddd",
  },
});
