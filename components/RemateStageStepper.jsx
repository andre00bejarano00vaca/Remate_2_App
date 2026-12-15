import React from "react";
import { View, Text, StyleSheet } from "react-native";
import { CattleColors } from "../styles/colors";

const STEPS = [
  { key: "preparacion", label: "Preparación" },
  { key: "publicado", label: "Publicado" },
  { key: "activo", label: "En operación" },
  { key: "finalizado", label: "Finalizado" },
];

function resolveStep(remate) {
  const estado = String(remate?.estado || "")
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}+/gu, "");
  if (estado === "finalizado") return "finalizado";
  if (estado === "preparacion") return "preparacion";
  // Publicado / ACTIVO / vacío histórico: en operación si tiene lote en pista o está visible activo
  if (remate?.loteActualId != null) return "activo";
  return "publicado";
}

/**
 * Barra de etapas del remate: Preparación → Publicado → En operación → Finalizado.
 */
export default function RemateStageStepper({ remate, hint }) {
  const current = resolveStep(remate);
  const idx = STEPS.findIndex((s) => s.key === current);

  return (
    <View style={styles.wrap}>
      <View style={styles.row}>
        {STEPS.map((step, i) => {
          const done = i < idx;
          const active = i === idx;
          return (
            <View key={step.key} style={styles.step}>
              <View
                style={[
                  styles.dot,
                  done && styles.dotDone,
                  active && styles.dotActive,
                ]}
              >
                <Text
                  style={[
                    styles.dotText,
                    (done || active) && styles.dotTextOn,
                  ]}
                >
                  {i + 1}
                </Text>
              </View>
              <Text
                style={[
                  styles.label,
                  active && styles.labelActive,
                  done && styles.labelDone,
                ]}
                numberOfLines={1}
              >
                {step.label}
              </Text>
              {i < STEPS.length - 1 ? (
                <View
                  style={[styles.line, (done || active) && styles.lineDone]}
                />
              ) : null}
            </View>
          );
        })}
      </View>
      {hint ? <Text style={styles.hint}>{hint}</Text> : null}
    </View>
  );
}

export function hintForRemateStage(remate) {
  const step = resolveStep(remate);
  if (step === "finalizado") {
    return "Cerrado. Reabrí → Publicá → operá de nuevo.";
  }
  if (step === "preparacion") {
    return "Todavía no se ve en la app. Siguiente paso: Publicar.";
  }
  if (step === "publicado") {
    return "Ya visible. Si es en vivo, activá un lote en pista.";
  }
  return "Hay un lote en pista. Podés cerrar lotes o finalizar el remate.";
}

const styles = StyleSheet.create({
  wrap: {
    marginBottom: 10,
    paddingVertical: 8,
    paddingHorizontal: 4,
  },
  row: {
    flexDirection: "row",
    alignItems: "flex-start",
  },
  step: {
    flex: 1,
    alignItems: "center",
    position: "relative",
  },
  dot: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: CattleColors.mediumLightGray,
    alignItems: "center",
    justifyContent: "center",
    zIndex: 1,
  },
  dotDone: {
    backgroundColor: CattleColors.success,
  },
  dotActive: {
    backgroundColor: CattleColors.primary,
  },
  dotText: {
    fontSize: 11,
    fontWeight: "700",
    color: CattleColors.darkGray,
  },
  dotTextOn: {
    color: CattleColors.white,
  },
  label: {
    marginTop: 4,
    fontSize: 10,
    color: CattleColors.mediumGray,
    textAlign: "center",
  },
  labelActive: {
    color: CattleColors.primary,
    fontWeight: "700",
  },
  labelDone: {
    color: CattleColors.success,
  },
  line: {
    position: "absolute",
    top: 10,
    left: "55%",
    right: "-45%",
    height: 2,
    backgroundColor: CattleColors.mediumLightGray,
    zIndex: 0,
  },
  lineDone: {
    backgroundColor: CattleColors.success,
  },
  hint: {
    marginTop: 8,
    fontSize: 12,
    color: CattleColors.darkGray,
    lineHeight: 16,
  },
});
