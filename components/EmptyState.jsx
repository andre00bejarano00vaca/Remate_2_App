import React from "react";
import { View, StyleSheet } from "react-native";
import { Button, Icon, Text } from "react-native-paper";
import { CattleColors } from "../styles/colors";

/**
 * Empty state con icono, mensaje útil y CTA opcional (UI Design Brain / UX Pro Max).
 */
export default function EmptyState({
  icon = "inbox-outline",
  title,
  message,
  actionLabel,
  onAction,
  style,
}) {
  return (
    <View style={[styles.wrap, style]} accessibilityRole="summary">
      <View style={styles.iconWrap}>
        <Icon source={icon} size={36} color={CattleColors.primary} />
      </View>
      {!!title && <Text style={styles.title}>{title}</Text>}
      {!!message && <Text style={styles.message}>{message}</Text>}
      {actionLabel && onAction ? (
        <Button
          mode="contained"
          onPress={onAction}
          style={styles.button}
          contentStyle={styles.buttonContent}
          buttonColor={CattleColors.primary}
          textColor={CattleColors.white}
          labelStyle={styles.buttonLabel}
        >
          {actionLabel}
        </Button>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignItems: "center",
    paddingHorizontal: 28,
    paddingVertical: 48,
  },
  iconWrap: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: "#E8F2EC",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 16,
  },
  title: {
    fontSize: 18,
    fontWeight: "700",
    color: CattleColors.primary,
    textAlign: "center",
  },
  message: {
    marginTop: 8,
    fontSize: 14,
    lineHeight: 20,
    color: CattleColors.mediumGray,
    textAlign: "center",
    maxWidth: 280,
  },
  button: {
    marginTop: 20,
    borderRadius: 12,
    minWidth: 160,
  },
  buttonContent: {
    minHeight: 48,
    paddingHorizontal: 8,
  },
  buttonLabel: {
    fontSize: 14,
    fontWeight: "700",
  },
});
