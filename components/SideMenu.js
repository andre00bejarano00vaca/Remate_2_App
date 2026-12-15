import React, { useEffect, useState } from "react";
import { Modal, View, StyleSheet, TouchableOpacity, Image } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { IconButton, Icon, Text, Divider } from "react-native-paper";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { CattleColors, CattleShadows } from "../styles/colors";
import { isStaffRolId } from "../utils/roles";

export default function SideMenu({
  visible,
  onClose,
  navigation,
  isAdmin,
  remate,
}) {
  const [isStaff, setIsStaff] = useState(false);

  useEffect(() => {
    if (!visible) return;
    let cancelled = false;
    (async () => {
      const rol = await AsyncStorage.getItem("rol");
      const rolId = rol != null && rol !== "" ? Number(rol) : null;
      if (!cancelled) setIsStaff(isStaffRolId(rolId));
    })();
    return () => {
      cancelled = true;
    };
  }, [visible]);

  const navigateTo = (name, params) => {
    onClose?.();
    navigation.navigate(name, params);
  };

  const logout = async () => {
    try {
      await AsyncStorage.multiRemove([
        "usuario",
        "isLoggedIn",
        "rol",
        "rolName",
        "authToken",
        "userId",
      ]);
    } finally {
      onClose?.();
      navigation.reset({
        index: 0,
        routes: [{ name: "Login" }],
      });
    }
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <SafeAreaView style={styles.menuSafe}>
          <View style={styles.menu}>
            <View style={styles.header}>
              <View style={styles.brandRow}>
                <Image
                  source={require("../assets/header.png")}
                  style={styles.brandLogo}
                  accessibilityLabel="FERCOGAN Eventos Élite Prelance"
                />
                <IconButton icon="close" size={20} onPress={onClose} iconColor={CattleColors.white} />
              </View>
            </View>
            <Divider style={styles.divider} />

            <TouchableOpacity
              style={styles.item}
              onPress={() => navigateTo("RematesList")}
              accessibilityRole="button"
              accessibilityLabel="Prelances"
            >
              <View style={styles.itemIcon}>
                <Icon source="home" size={22} color={CattleColors.primary} />
              </View>
              <Text style={styles.itemText}>Prelances</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.item}
              onPress={() => navigateTo("MisLotesGanados")}
              accessibilityRole="button"
              accessibilityLabel="Mis lotes ganados"
            >
              <View style={styles.itemIcon}>
                <Icon source="trophy" size={22} color={CattleColors.primary} />
              </View>
              <Text style={styles.itemText}>Mis lotes ganados</Text>
            </TouchableOpacity>

            {remate && (
              <TouchableOpacity
                style={styles.item}
                onPress={() => navigateTo("LotesList", { remate })}
                accessibilityRole="button"
                accessibilityLabel="Lotes"
              >
                <View style={styles.itemIcon}>
                  <Icon
                    source="format-list-bulleted"
                    size={22}
                    color={CattleColors.primary}
                  />
                </View>
                <Text style={styles.itemText}>Lotes</Text>
              </TouchableOpacity>
            )}

            {isAdmin && (
              <TouchableOpacity
                style={styles.item}
                onPress={() => navigateTo("AdminPanel")}
                accessibilityRole="button"
                accessibilityLabel="Panel de administración"
              >
                <View style={styles.itemIcon}>
                  <Icon
                    source="shield-account"
                    size={22}
                    color={CattleColors.primary}
                  />
                </View>
                <Text style={styles.itemText}>Panel</Text>
              </TouchableOpacity>
            )}

            {isStaff && (
              <TouchableOpacity
                style={styles.item}
                onPress={() => navigateTo("BitacoraAdjudicacion")}
                accessibilityRole="button"
                accessibilityLabel="Bitácora de adjudicación"
              >
                <View style={styles.itemIcon}>
                  <Icon
                    source="clipboard-text-clock"
                    size={22}
                    color={CattleColors.primary}
                  />
                </View>
                <Text style={styles.itemText}>Bitácora</Text>
              </TouchableOpacity>
            )}

            <View style={styles.footer}>
              <TouchableOpacity
                style={styles.item}
                onPress={logout}
                accessibilityRole="button"
                accessibilityLabel="Cerrar sesión"
              >
                <View style={styles.itemIcon}>
                  <Icon source="logout" size={22} color={CattleColors.error} />
                </View>
                <Text style={[styles.itemText, { color: CattleColors.error }]}>
                  Cerrar sesión
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </SafeAreaView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.35)",
    justifyContent: "flex-start",
  },
  menuSafe: {
    width: "78%",
    maxWidth: 320,
  },
  menu: {
    backgroundColor: CattleColors.white,
    paddingTop: 12,
    paddingHorizontal: 12,
    paddingBottom: 16,
    minHeight: "100%",
    ...CattleShadows.card,
  },
  header: {
    backgroundColor: CattleColors.primary,
    borderRadius: 10,
    paddingVertical: 8,
    paddingHorizontal: 4,
    marginBottom: 4,
  },
  brandRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  brandLogo: {
    flex: 1,
    height: 56,
    resizeMode: "contain",
  },
  divider: {
    marginVertical: 12,
    backgroundColor: CattleColors.mediumLightGray,
  },
  item: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: 48,
    paddingVertical: 8,
    paddingHorizontal: 4,
    borderRadius: 10,
    gap: 2,
  },
  itemIcon: {
    width: 40,
    height: 40,
    alignItems: "center",
    justifyContent: "center",
  },
  itemText: {
    fontSize: 15,
    color: CattleColors.black,
    fontWeight: "500",
    flexShrink: 1,
  },
  footer: {
    marginTop: 12,
    borderTopWidth: 1,
    borderTopColor: CattleColors.mediumLightGray,
    paddingTop: 8,
  },
});
