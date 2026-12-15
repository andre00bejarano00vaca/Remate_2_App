import React, { useCallback, useRef, useState } from "react";
import {
  View,
  FlatList,
  StyleSheet,
  ActivityIndicator,
  RefreshControl,
  TouchableOpacity,
  Image,
} from "react-native";
import { Text, Card } from "react-native-paper";
import { useFocusEffect } from "@react-navigation/native";
import AsyncStorage from "@react-native-async-storage/async-storage";

import AppHeader from "../components/AppHeader";
import SideMenu from "../components/SideMenu";
import EmptyState from "../components/EmptyState";
import StatusBadge from "../components/StatusBadge";
import { getRematesConLotesGanados } from "../services/bidService";
import { resolveUserId } from "../utils/resolveUserId";
import { apiBaseUrl } from "../config/env";
import { CattleColors, CattleShadows } from "../styles/colors";
import SinBannerPlaceholder from "../assets/images/sin-banner-placeholder.jpg";

const PAGE_SIZE = 20;

function resolveBannerUrl(item) {
  const raw = item?.bannerUrl;
  if (!raw || typeof raw !== "string") return "";
  if (raw.startsWith("http://") || raw.startsWith("https://") || raw.startsWith("data:")) {
    return raw;
  }
  return `${apiBaseUrl}${raw.startsWith("/") ? "" : "/"}${raw}`;
}

export default function MisLotesGanadosScreen({ navigation }) {
  const [items, setItems] = useState([]);
  const [page, setPage] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);
  const [menuVisible, setMenuVisible] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const hasLoadedRef = useRef(false);

  const load = useCallback(async ({ pageToLoad = 0, append = false, soft = false } = {}) => {
    if (append) setLoadingMore(true);
    else if (soft) setRefreshing(true);
    else setLoading(true);
    setError(null);
    try {
      const { loadPanelAccess } = await import("../utils/loadPanelAccess");
      const { canAccess } = await loadPanelAccess();
      setIsAdmin(canAccess);

      const userId = await resolveUserId();
      if (!userId) {
        setItems([]);
        setError("No se pudo identificar tu usuario. Volvé a iniciar sesión.");
        return;
      }
      const data = await getRematesConLotesGanados(userId, {
        page: pageToLoad,
        size: PAGE_SIZE,
      });
      const content = Array.isArray(data?.content) ? data.content : [];
      setItems((prev) => (append ? [...prev, ...content] : content));
      setPage(data?.page ?? pageToLoad);
      setTotalPages(data?.totalPages ?? 0);
      hasLoadedRef.current = true;
    } catch (e) {
      console.log("[GANADOS remates]", e?.message || e);
      setError(
        e?.response?.data?.error ||
          e?.message ||
          "No se pudieron cargar los remates con lotes ganados"
      );
      if (!append) setItems([]);
    } finally {
      setLoading(false);
      setLoadingMore(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load({ pageToLoad: 0, append: false, soft: hasLoadedRef.current });
    }, [load])
  );

  const loadMore = useCallback(() => {
    if (loading || loadingMore || page + 1 >= totalPages) return;
    load({ pageToLoad: page + 1, append: true });
  }, [loading, loadingMore, page, totalPages, load]);

  const logout = async () => {
    await AsyncStorage.multiRemove([
      "usuario",
      "isLoggedIn",
      "rol",
      "rolName",
      "authToken",
      "userId",
    ]);
    navigation.reset({ index: 0, routes: [{ name: "Login" }] });
  };

  const renderItem = ({ item }) => {
    const banner = resolveBannerUrl(item);
    const count = Number(item?.lotesGanados ?? 0);
    return (
      <TouchableOpacity
        activeOpacity={0.85}
        accessibilityRole="button"
        accessibilityLabel={`${item?.nombre || "Remate"}, ${count} lotes ganados`}
        accessibilityHint="Ver detalle de lotes adjudicados"
        onPress={() =>
          navigation.navigate("MisLotesGanadosDetalle", {
            remateId: item.remateId,
            remateNombre: item.nombre,
          })
        }
      >
        <Card style={styles.card}>
          <View style={[styles.bannerWrap, !banner && styles.bannerWrapEmpty]}>
            <Image
              source={banner ? { uri: banner } : SinBannerPlaceholder}
              style={styles.banner}
              resizeMode={banner ? "cover" : "contain"}
            />
          </View>
          <Card.Content style={styles.cardBody}>
            <Text style={styles.remateTitle}>{item?.nombre || `Remate #${item?.remateId}`}</Text>
            <Text style={styles.meta}>
              {count === 1 ? "1 lote ganado" : `${count} lotes ganados`}
            </Text>
            {item?.estado ? (
              <View style={styles.estadoRow}>
                <StatusBadge label={item.estado} />
              </View>
            ) : null}
            <Text style={styles.cta}>Ver lotes →</Text>
          </Card.Content>
        </Card>
      </TouchableOpacity>
    );
  };

  return (
    <View style={styles.container}>
      <AppHeader
        title="Mis lotes ganados"
        onMenu={() => setMenuVisible(true)}
        onLogout={logout}
      />
      <SideMenu
        visible={menuVisible}
        onClose={() => setMenuVisible(false)}
        navigation={navigation}
        isAdmin={isAdmin}
      />

      {loading && !hasLoadedRef.current ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={CattleColors.primary} />
        </View>
      ) : (
        <FlatList
          data={items}
          keyExtractor={(item, index) => String(item?.remateId ?? index)}
          contentContainerStyle={[
            styles.list,
            items.length === 0 && styles.listEmpty,
          ]}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => load({ pageToLoad: 0, append: false, soft: true })}
              colors={[CattleColors.primary]}
              tintColor={CattleColors.primary}
            />
          }
          onEndReached={loadMore}
          onEndReachedThreshold={0.35}
          ListHeaderComponent={
            !error && items.length > 0 ? (
              <Text style={styles.hint}>
                Primero elegí el remate; después ves los lotes que se te adjudicaron.
              </Text>
            ) : null
          }
          ListEmptyComponent={
            !error ? (
              <EmptyState
                icon="trophy-outline"
                title="Todavía no tenés lotes ganados"
                message="Cuando un lote se adjudique a tu favor, el remate aparecerá acá."
                actionLabel="Ver prelances"
                onAction={() => navigation.navigate("RematesList")}
              />
            ) : (
              <EmptyState
                icon="alert-circle-outline"
                title="No se pudo cargar"
                message={error}
                actionLabel="Reintentar"
                onAction={() => load({ pageToLoad: 0, append: false })}
              />
            )
          }
          ListFooterComponent={
            loadingMore ? (
              <ActivityIndicator
                style={{ marginVertical: 16 }}
                color={CattleColors.primary}
              />
            ) : null
          }
          renderItem={renderItem}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: CattleColors.neutral },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  list: { padding: 16, paddingBottom: 32 },
  listEmpty: { flexGrow: 1, justifyContent: "center" },
  hint: {
    color: CattleColors.mediumGray,
    fontSize: 13,
    marginBottom: 12,
    lineHeight: 18,
  },
  errorBanner: {
    backgroundColor: "#FDECEC",
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "#F0C0BE",
    padding: 12,
    marginBottom: 12,
  },
  error: {
    color: CattleColors.error,
    fontSize: 13,
    fontWeight: "600",
    lineHeight: 18,
  },
  estadoRow: {
    marginTop: 8,
  },
  card: {
    marginBottom: 12,
    backgroundColor: CattleColors.white,
    overflow: "hidden",
    ...CattleShadows.card,
  },
  bannerWrap: {
    width: "100%",
    height: 110,
    backgroundColor: "#111",
    overflow: "hidden",
  },
  bannerWrapEmpty: {
    backgroundColor: "#E8E8E8",
    alignItems: "center",
    justifyContent: "center",
  },
  banner: { width: "100%", height: "100%" },
  cardBody: { paddingTop: 12 },
  remateTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: CattleColors.primary,
    marginBottom: 4,
  },
  meta: { fontSize: 14, color: "#333", fontWeight: "600" },
  cta: {
    marginTop: 10,
    fontSize: 13,
    fontWeight: "700",
    color: CattleColors.primary,
  },
});
