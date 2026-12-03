import React from "react";
import { View, Text, StyleSheet } from "react-native";
import { getFilledLoteExtraFields } from "../utils/loteExtraFields";
import { CattleColors } from "../styles/colors";

/**
 * Muestra solo los campos opcionales del lote que tienen valor.
 * mode: "rows" (detalle) | "inline" (cards compactas) | "lines" (una línea por campo)
 */
export default function LoteExtraInfo({
  lote,
  mode = "lines",
  labelStyle,
  valueStyle,
  lineStyle,
  style,
}) {
  const fields = getFilledLoteExtraFields(lote);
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
