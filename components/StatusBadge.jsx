import React from "react";
import { View, StyleSheet } from "react-native";
import { Text } from "react-native-paper";
import { CattleColors } from "../styles/colors";

const TONE = {
  success: {
    bg: "#E6F4EC",
    fg: CattleColors.success,
    border: "#B7DFC8",
  },
  warning: {
    bg: "#FBF3DC",
    fg: "#8A6B12",
    border: "#E8D59A",
  },
  danger: {
    bg: "#FDECEC",
    fg: CattleColors.error,
    border: "#F0C0BE",
  },
  info: {
    bg: "#E8F2EC",
    fg: CattleColors.info,
    border: "#C5D9D0",
  },
  muted: {
    bg: CattleColors.lightGray,
    fg: CattleColors.darkGray,
    border: CattleColors.mediumLightGray,
  },
  live: {
    bg: "#C62828",
    fg: CattleColors.white,
    border: "#C62828",
  },
};

function resolveTone(label) {
  const key = String(label || "")
    .trim()
    .toLowerCase();
  if (!key) return "muted";
  if (key.includes("vivo") || key === "en vivo") return "live";
  if (
    key.includes("ganado") ||
    key.includes("adjudic") ||
    key.includes("activo") ||
    key.includes("disponible")
  ) {
    return "success";
  }
  if (key.includes("finaliz") || key.includes("cerrado") || key.includes("vendido")) {
    return "muted";
  }
  if (key.includes("suspend") || key.includes("cancel") || key.includes("rechaz")) {
    return "danger";
  }
  if (key.includes("pendiente") || key.includes("prepar") || key.includes("borrador")) {
    return "warning";
  }
  return "info";
}

/**
 * Badge de estado semántico (color por significado, no decorativo).
 */
export default function StatusBadge({ label, tone, liveDot = false, style }) {
  const resolved = tone || resolveTone(label);
  const palette = TONE[resolved] || TONE.muted;
  const text = String(label || "").trim();
  if (!text) return null;

  return (
    <View
      style={[
        styles.badge,
        { backgroundColor: palette.bg, borderColor: palette.border },
        style,
      ]}
      accessibilityRole="text"
      accessibilityLabel={text}
    >
      {liveDot || resolved === "live" ? (
        <View
          style={[
            styles.dot,
            { backgroundColor: resolved === "live" ? CattleColors.white : palette.fg },
          ]}
        />
      ) : null}
      <Text style={[styles.text, { color: palette.fg }]} numberOfLines={1}>
        {text.toUpperCase()}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    borderRadius: 8,
    borderWidth: 1,
    paddingHorizontal: 8,
    paddingVertical: 4,
    maxWidth: 120,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    marginRight: 5,
  },
  text: {
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 0.6,
  },
});
