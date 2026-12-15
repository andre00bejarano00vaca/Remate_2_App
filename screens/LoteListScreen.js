import React, { useEffect, useState, useCallback } from "react";
import {
  View,
  FlatList,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  StyleSheet,
} from "react-native";
import { Card, Text, Searchbar } from "react-native-paper";
import { getLots } from "../services/lotService";
import { getAuctionById } from "../services/auctionService";
import { CattleColors, CattleShadows } from "../styles/colors";
import AsyncStorage from "@react-native-async-storage/async-storage";
import AppHeader from "../components/AppHeader";
import SideMenu from "../components/SideMenu";
import LoteExtraInfo from "../components/LoteExtraInfo";
import EmptyState from "../components/EmptyState";
import StatusBadge from "../components/StatusBadge";
import useEventosWS from "../services/useEventosWS";
import { procesarEvento } from "../services/procesarEvento";
export default function LotesListScreen({ route, navigation }) {
  const remateParam = route?.params?.remate;
  const remateId = remateParam?.id != null ? String(remateParam.id) : null;
  const [remateInfo, setRemateInfo] = useState(remateParam ?? null);
  const [lotes, setLotes] = useState([]);
  const [loading, setLoading] = useState(false);
  const [query, setQuery] = useState("");
  const [menuVisible, setMenuVisible] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const remateNombre =
    remateInfo?.nombre || remateInfo?.name || remateParam?.nombre || remateParam?.name || "";
  const loadLotes = useCallback(async (targetRemateId, isActive) => {
    if (!targetRemateId) return;
    setLoading(true);
    try {
      const res = await getLots();
      const data = res?.data ?? res;
      const filtered = Array.isArray(data)
        ? data.filter((lote) => String(lote?.remate?.id) === targetRemateId)
        : [];
      if (isActive()) {
        setLotes(filtered);
      }
    } catch (err) {
      console.error("Error cargando lotes:", err);
      if (isActive()) {
        Alert.alert("Error", "No se pudieron cargar los lotes");
      }
    } finally {
      if (isActive()) {
        setLoading(false);
      }
    }
  }, []);
  useEffect(() => {
    if (!remateId) {
      Alert.alert("Error", "Prelance no especificado");
      navigation.goBack();
      return;
    }
    setQuery("");
    setLotes([]);
    setRemateInfo(remateParam ?? null);
    let active = true;
    const isActive = () => active;
    loadLotes(remateId, isActive);
    (async () => {
      try {
        const data = await getAuctionById(remateId);
        if (isActive() && data) {
          setRemateInfo((prev) => ({ ...(prev || {}), ...data }));
        }
      } catch (error) {
        console.log("[LOTES] no se pudo cargar remate:", error?.message || error);
      }
    })();
    return () => {
      active = false;
    };
  }, [remateId, remateParam, loadLotes, navigation]);
  useEffect(() => {
    const loadRole = async () => {
      try {
        const { loadPanelAccess } = await import("../utils/loadPanelAccess");
        const { canAccess } = await loadPanelAccess();
        setIsAdmin(canAccess);
      } catch {
        setIsAdmin(false);
      }
    };
    loadRole();
  }, []);
  useEventosWS(remateId, (mensaje) => {
    if (mensaje !== "FIN_REMATE") {
      try {
        const data = typeof mensaje === "string" ? JSON.parse(mensaje) : mensaje;
        if (data?.tipo === "FECHA_FIN" && data.fechaFin) {
          setRemateInfo((prev) =>
            prev
              ? { ...prev, fechaFin: String(data.fechaFin) }
              : { fechaFin: String(data.fechaFin) }
          );
        }
      } catch {
        /* mensaje plano u otro evento */
      }
    }
    procesarEvento(mensaje, navigation, remateId, remateNombre);
  });
  if (!remateParam && !remateId) {
    return (
      <View style={styles.center}>
        <Text>No se recibieron datos del prelance.</Text>
      </View>
    );
  }
  const remate = remateInfo || remateParam;
  const filtered = lotes.filter((l) =>
    (l.nombre || l.name || "")
      .toString()
      .toLowerCase()
      .includes(query.toLowerCase())
  );
  return (
    <View key={remateId} style={styles.container}>
      <AppHeader
        title={remateNombre ? remateNombre : "Lotes"}
        onMenu={() => setMenuVisible(true)}
        onLogout={async () => {
          try {
            await AsyncStorage.multiRemove([
              "usuario",
              "isLoggedIn",
              "rol",
              "authToken",
              "userId",
            ]);
          } finally {
            navigation.reset({
              index: 0,
              routes: [{ name: "Login" }],
            });
          }
        }}
      />
      <View style={styles.content}>
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionLabel}>Prelance</Text>
          <Text style={styles.sectionTitle}>{remateNombre || "—"}</Text>
        </View>
        <Searchbar
          placeholder="Buscar lote..."
          value={query}
          onChangeText={setQuery}
          style={styles.searchbar}
          iconColor={CattleColors.primary}
          inputStyle={styles.searchInput}
        />
        <FlatList
          data={filtered}
          keyExtractor={(item) => String(item.id)}
          contentContainerStyle={
            filtered.length === 0 ? styles.listEmpty : undefined
          }
          ListEmptyComponent={() =>
            loading ? null : (
              <EmptyState
                icon={query ? "magnify" : "view-list-outline"}
                title={query ? "Sin resultados" : "Sin lotes todavía"}
                message={
                  query
                    ? `No encontramos lotes que coincidan con “${query}”. Probá otro término.`
                    : "Cuando se publiquen lotes para este prelance aparecerán aquí."
                }
                actionLabel={query ? "Limpiar búsqueda" : undefined}
                onAction={query ? () => setQuery("") : undefined}
              />
            )
          }
          renderItem={({ item }) => (
            <TouchableOpacity
              activeOpacity={0.88}
              accessibilityRole="button"
              accessibilityLabel={`Lote ${item.numLote || ""}, ${item.nombre || item.name || ""}`}
              accessibilityHint="Abrir detalle y pujar"
              onPress={async () => {
                const remateForLote = {
                  ...(item.remate || {}),
                  ...(remate || {}),
                  nombre: remateNombre || item.remate?.nombre || remate?.nombre,
                  name: remateNombre || item.remate?.name || remate?.name,
                };
                await AsyncStorage.setItem("Lote", `${item.id}`);
                if (remateForLote?.id != null) {
                  await AsyncStorage.setItem("remate", String(remateForLote.id));
                }
                navigation.navigate("LoteDetail", {
                  lote: { ...item, remate: remateForLote },
                  remate: remateForLote,
                });
              }}
            >
              <Card style={styles.card}>
                <Card.Content style={styles.cardContent}>
                  <View style={styles.lotBadge}>
                    <Text style={styles.lotBadgeLabel}>Lote</Text>
                    <Text style={styles.lotBadgeNumber}>{item.numLote || "-"}</Text>
                  </View>
                  <View style={styles.cardBody}>
                    <Text style={styles.cardTitle} numberOfLines={2}>
                      {item.nombre || item.name}
                    </Text>
                    <Text style={styles.cardSubtitle} numberOfLines={2}>
                      {[
                        item.cabana?.nombre
                          ? `Cabaña: ${item.cabana.nombre}`
                          : null,
                        item.raza || null,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </Text>
                    {(item.pesoPromedio || item.peso || item.prelance) ? (
                      <Text style={styles.cardMeta}>
                        {[
                          item.pesoPromedio || item.peso
                            ? `Peso: ${item.pesoPromedio || item.peso} kg`
                            : null,
                          item.prelance != null && item.prelance !== ""
                            ? `Prelance: ${item.prelance} Bs`
                            : null,
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </Text>
                    ) : null}
                    <LoteExtraInfo lote={item} mode="inline" />
                  </View>
                  <StatusBadge label={item.estado || "Disponible"} />
                </Card.Content>
              </Card>
            </TouchableOpacity>
          )}
        />
      </View>
      {loading && (
        <View style={styles.loadingOverlay} pointerEvents="auto">
          <ActivityIndicator size="large" color={CattleColors.primary} />
        </View>
      )}
      <SideMenu
        visible={menuVisible}
        onClose={() => setMenuVisible(false)}
        navigation={navigation}
        isAdmin={isAdmin}
        remate={remate}
      />
    </View>
  );
}
const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: CattleColors.neutral,
  },
  content: {
    flex: 1,
    padding: 12,
  },
  center: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  loadingOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(255,255,255,0.75)",
    justifyContent: "center",
    alignItems: "center",
    zIndex: 10,
  },
  sectionHeader: {
    marginBottom: 10,
  },
  sectionLabel: {
    fontSize: 12,
    color: CattleColors.mediumGray,
    letterSpacing: 0.6,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: CattleColors.primary,
  },
  searchbar: {
    marginBottom: 12,
    backgroundColor: CattleColors.white,
    borderWidth: 1,
    borderColor: CattleColors.mediumLightGray,
  },
  searchInput: {
    fontSize: 14,
    color: CattleColors.black,
  },
  card: {
    marginBottom: 12,
    borderRadius: 16,
    backgroundColor: CattleColors.white,
    borderWidth: 1,
    borderColor: CattleColors.mediumLightGray,
    ...CattleShadows.card,
  },
  cardContent: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  lotBadge: {
    width: 64,
    height: 72,
    borderRadius: 12,
    backgroundColor: CattleColors.accent,
    alignItems: "center",
    justifyContent: "center",
  },
  lotBadgeLabel: {
    fontSize: 12,
    fontWeight: "700",
    color: CattleColors.white,
  },
  lotBadgeNumber: {
    fontSize: 22,
    fontWeight: "800",
    color: CattleColors.white,
  },
  cardBody: {
    flex: 1,
    paddingRight: 6,
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: CattleColors.primary,
  },
  cardSubtitle: {
    marginTop: 6,
    fontSize: 13,
    color: CattleColors.darkGray,
  },
  cardMeta: {
    marginTop: 6,
    fontSize: 12,
    color: CattleColors.mediumGray,
  },
  listEmpty: {
    flexGrow: 1,
    justifyContent: "center",
  },
});

