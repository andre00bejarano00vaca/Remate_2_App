import React from "react";
import { View, StyleSheet, Image } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { IconButton, Text } from "react-native-paper";
import { CattleColors } from "../styles/colors";

export default function AppHeader({ title, onMenu, onLogout }) {
  return (
    <SafeAreaView edges={["top"]} style={styles.safeArea}>
      <View style={styles.bar}>
        <IconButton
          icon="menu"
          size={24}
          iconColor={CattleColors.primary}
          onPress={onMenu}
          style={styles.iconButton}
          accessibilityLabel="Abrir menú"
        />
        <View style={styles.center}>
          <Image
            source={require("../assets/logo.png")}
            style={styles.logo}
            accessibilityLabel="Remates San Ramón — FEGASARAM"
          />
          {title ? (
            <Text style={styles.title} numberOfLines={1}>
              {title}
            </Text>
          ) : null}
        </View>
        <IconButton
          icon="logout"
          size={22}
          iconColor={CattleColors.primary}
          onPress={onLogout}
          style={styles.iconButton}
          accessibilityLabel="Cerrar sesión"
        />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    backgroundColor: CattleColors.white,
  },
  bar: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 4,
    paddingTop: 2,
    paddingBottom: 6,
    backgroundColor: CattleColors.white,
    borderBottomWidth: 1,
    borderBottomColor: CattleColors.mediumLightGray,
  },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  logo: {
    width: "100%",
    maxWidth: 110,
    height: 52,
    resizeMode: "contain",
  },
  title: {
    marginTop: 1,
    fontSize: 13,
    fontWeight: "600",
    color: CattleColors.primary,
    textAlign: "center",
  },
  iconButton: {
    margin: 0,
    width: 44,
    height: 44,
  },
});
