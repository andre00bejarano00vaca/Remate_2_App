import React, { useCallback, useRef, useState } from "react";
import {
  View,
  FlatList,
  StyleSheet,
  ActivityIndicator,
  RefreshControl,
  TouchableOpacity,
} from "react-native";
import { Text, Card, IconButton } from "react-native-paper";
import { useFocusEffect } from "@react-navigation/native";
import AsyncStorage from "@react-native-async-storage/async-storage";

import AppHeader from "../components/AppHeader";
import SideMenu from "../components/SideMenu";
import LoteExtraInfo from "../components/LoteExtraInfo";
import { getLotesGanadosPorRemate } from "../services/bidService";
import { getAuctionById } from "../services/auctionService";
import { resolveUserId } from "../utils/resolveUserId";
import { CattleColors, CattleShadows } from "../styles/colors";
import { loadPanelAccess, SESSION_KEYS } from "../utils/loadPanelAccess";
import { etiquetaUnidad, normalizeModoVenta, totalDesdeContador } from "../utils/modoVenta";

const PAGE_SIZE = 20;

function formatMonto(monto) {
  if (monto == null || Number.isNaN(Number(monto))) return "—";
  return `${Number(monto).toLocaleString("es-BO", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })} Bs`;
}

function formatPct(pct) {
  if (pct == null || Number.isNaN(Number(pct))) return null;
  return `${Number(pct).toLocaleString("es-BO", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })} %`;
}

export default function MisLotesGanadosDetalleScreen({ route, navigation }) {
  const remateId = route?.params?.remateId;
  const remateNombre = route?.params?.remateNombre || `Remate #${remateId ?? ""}`;

  const [items, setItems] = useState([]);
  const [page, setPage] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);
  const [menuVisible, setMenuVisible] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [comisionPct, setComisionPct] = useState(null);
  const hasLoadedRef = useRef(false);

  const load = useCallback(
    async ({ pageToLoad = 0, append = false, soft = false } = {}) => {
      if (!remateId) {
        setError("Remate no especificado");
        setLoading(false);
        return;
      }
      if (append) setLoadingMore(true);
      else if (soft) setRefreshing(true);
      else setLoading(true);
      setError(null);
      try {
        const { canAccess } = await loadPanelAccess();
        setIsAdmin(canAccess);

        if (!append) {
          try {
            const remate = await getAuctionById(remateId);
            const pct =
              remate?.comisionCompra != null ? Number(remate.comisionCompra) : null;
            setComisionPct(Number.isFinite(pct) ? pct : null);
          } catch {
            setComisionPct(null);
          }
        }

        const userId = await resolveUserId();
        if (!userId) {
          setItems([]);
          setError("No se pudo identificar tu usuario. Volvé a iniciar sesión.");
          return;
        }
        const data = await getLotesGanadosPorRemate(userId, remateId, {
          page: pageToLoad,
          size: PAGE_SIZE,
        });
        const content = Array.isArray(data?.content) ? data.content : [];
        setItems((prev) => (append ? [...prev, ...content] : content));
        setPage(data?.page ?? pageToLoad);
        setTotalPages(data?.totalPages ?? 0);
        hasLoadedRef.current = true;
      } catch (e) {
        console.log("[GANADOS lotes]", e?.message || e);
        setError(
          e?.response?.data?.error ||
            e?.message ||
            "No se pudieron cargar los lotes ganados"
        );
        if (!append) setItems([]);
      } finally {
        setLoading(false);
        setLoadingMore(false);
        setRefreshing(false);
      }
    },
    [remateId]
  );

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
    await AsyncStorage.multiRemove(SESSION_KEYS);
    navigation.reset({ index: 0, routes: [{ name: "Login" }] });
  };

  const renderItem = ({ item }) => {
    const lote = item?.lote || {};
    const num = lote.numLote ?? lote.id ?? "—";
    const modo = normalizeModoVenta(lote.modoVenta);
    const valorContador =
      item?.monto != null && Number.isFinite(Number(item.monto))
        ? Number(item.monto)
        : null;
    const adjudicado =
      valorContador != null
        ? totalDesdeContador(valorContador, lote) ?? valorContador
        : null;
    const comisionMonto =
      adjudicado != null && comisionPct != null
        ? (adjudicado * comisionPct) / 100
        : null;
    const totalPagar =
      adjudicado == null ? null : adjudicado + (comisionMonto ?? 0);
    return (
      <Card style={styles.card}>
        <Card.Content>
          <Text style={styles.badge}>Adjudicado</Text>
          <Text style={styles.loteTitle}>
            Lote N° {num}
            {lote.nombre ? ` — ${lote.nombre}` : ""}
          </Text>
          <Text style={styles.meta}>
            Modo:{" "}
            {modo === "AL_PESO"
              ? "Al peso"
              : modo === "POR_BULTO"
                ? "Por bulto"
                : "Normal"}
          </Text>
          {lote.raza ? <Text style={styles.meta}>Raza: {lote.raza}</Text> : null}
          {lote.cabana?.nombre ? (
            <Text style={styles.meta}>Cabaña: {lote.cabana.nombre}</Text>
          ) : null}
          <LoteExtraInfo lote={lote} mode="lines" />
          {valorContador != null && modo !== "NORMAL" ? (
            <Text style={styles.meta}>
              Puja: {formatMonto(valorContador).replace(" Bs", "")}{" "}
              {etiquetaUnidad(modo)}
            </Text>
          ) : null}
          <Text style={styles.monto}>Monto adjudicado: {formatMonto(adjudicado)}</Text>
          <Text style={styles.meta}>
            Comisión
            {formatPct(comisionPct) ? ` (${formatPct(comisionPct)})` : ""}
            : {formatMonto(comisionMonto)}
          </Text>
          <Text style={styles.total}>Total a pagar: {formatMonto(totalPagar)}</Text>
        </Card.Content>
      </Card>
    );
  };

  return (
    <View style={styles.container}>
      <AppHeader
        title={remateNombre}
        onMenu={() => setMenuVisible(true)}
        onLogout={logout}
      />
      <SideMenu
        visible={menuVisible}
        onClose={() => setMenuVisible(false)}
        navigation={navigation}
        isAdmin={isAdmin}
      />

      <View style={styles.backRow}>
        <TouchableOpacity
          style={styles.backBtn}
          onPress={() => navigation.goBack()}
          accessibilityRole="button"
          accessibilityLabel="Volver a remates ganados"
        >
          <IconButton icon="arrow-left" size={18} iconColor={CattleColors.primary} style={{ margin: 0 }} />
          <Text style={styles.backText}>Volver a remates</Text>
        </TouchableOpacity>
      </View>

      {loading && !hasLoadedRef.current ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={CattleColors.primary} />
        </View>
      ) : (
        <FlatList
          data={items}
          keyExtractor={(item, index) =>
            String(item?.id ?? `${item?.lote?.id}-${index}`)
          }
          contentContainerStyle={styles.list}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => load({ pageToLoad: 0, append: false, soft: true })}
              colors={[CattleColors.primary]}
            />
          }
          onEndReached={loadMore}
          onEndReachedThreshold={0.35}
          ListHeaderComponent={
            error ? (
              <Text style={styles.error}>{error}</Text>
            ) : (
              <Text style={styles.hint}>
                Lotes adjudicados. Total a pagar = monto adjudicado + comisión del remate
                {formatPct(comisionPct) ? ` (${formatPct(comisionPct)})` : ""}.
              </Text>
            )
          }
          ListEmptyComponent={
            !error ? (
              <View style={styles.empty}>
                <Text style={styles.emptyTitle}>Sin lotes en este remate</Text>
              </View>
            ) : null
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
  backRow: {
    paddingHorizontal: 8,
    paddingTop: 4,
    backgroundColor: CattleColors.white,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: "#ddd",
  },
  backBtn: {
    flexDirection: "row",
    alignItems: "center",
  },
  backText: {
    color: CattleColors.primary,
    fontWeight: "600",
    fontSize: 14,
  },
  list: { padding: 16, paddingBottom: 32 },
  hint: {
    color: "#666",
    fontSize: 13,
    marginBottom: 12,
    lineHeight: 18,
  },
  error: {
    color: CattleColors.error,
    marginBottom: 12,
    fontSize: 13,
  },
  card: {
    marginBottom: 12,
    backgroundColor: CattleColors.white,
    ...CattleShadows.card,
  },
  badge: {
    alignSelf: "flex-start",
    backgroundColor: "#C8E6C9",
    color: "#1B5E20",
    fontSize: 11,
    fontWeight: "700",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 4,
    overflow: "hidden",
    marginBottom: 8,
  },
  loteTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: CattleColors.primary,
    marginBottom: 4,
  },
  meta: { fontSize: 13, color: "#555", marginBottom: 2 },
  monto: {
    marginTop: 8,
    fontSize: 15,
    fontWeight: "700",
    color: CattleColors.black,
  },
  total: {
    marginTop: 4,
    fontSize: 16,
    fontWeight: "800",
    color: "#1B5E20",
  },
  empty: {
    paddingVertical: 48,
    paddingHorizontal: 12,
    alignItems: "center",
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: CattleColors.primary,
    textAlign: "center",
  },
});
