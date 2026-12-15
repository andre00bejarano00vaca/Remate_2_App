import React, { useState, useCallback, useRef } from "react";
import DefaultRemate from "../assets/images/modelo-vacuno.webp";
import {
  View,
  FlatList,
  TouchableOpacity,
  StyleSheet,
  Image,
  ActivityIndicator,
  SafeAreaView,
  RefreshControl,
} from "react-native";
import { Card, Text } from "react-native-paper";
import { useFocusEffect } from "@react-navigation/native";
import AsyncStorage from "@react-native-async-storage/async-storage";

import { getAuctionsPaginado } from "../services/auctionService";
import { apiBaseUrl } from "../config/env";
import { CattleColors, CattleShadows } from "../styles/colors";
import { isFechaInicioAlcanzada } from "../utils/businessDateTime";

import AppHeader from "../components/AppHeader";
import SideMenu from "../components/SideMenu";
import EmptyState from "../components/EmptyState";
import StatusBadge from "../components/StatusBadge";
import { isModoEnVivo } from "../modules/remateEnVivo/services/remateEnVivoApi";

const PAGE_SIZE = 20;

const isRemateFinalizado = (estado) =>
  String(estado ?? "")
    .trim()
    .toLowerCase() === "finalizado";

/** Remates que ve el cliente: visibles, iniciados y no finalizados */
const rematesParaListado = (lista) =>
  (Array.isArray(lista) ? lista : []).filter(
    (remate) =>
      remate?.visible === true &&
      !isRemateFinalizado(remate?.estado) &&
      isFechaInicioAlcanzada(remate?.fecha)
  );

export default function RematesListScreen({ navigation }) {
  const [remates, setRemates] = useState([]);
  const [page, setPage] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [menuVisible, setMenuVisible] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [inicioTick, setInicioTick] = useState(0);
  /** ratio width/height por remate — el frame se adapta al flyer real */
  const [bannerRatios, setBannerRatios] = useState({});
  const bannerRatioFetching = useRef(new Set());
  const hasLoadedRef = useRef(false);
  const rematesRef = useRef(remates);
  rematesRef.current = remates;

  const rememberBannerRatio = useCallback((id, w, h) => {
    if (!id || !w || !h) return;
    const next = w / h;
    if (!(next > 0.15 && next < 6)) return;
    setBannerRatios((prev) =>
      prev[id] === next ? prev : { ...prev, [id]: next }
    );
  }, []);

  const resolveBannerUrl = useCallback((item) => {
    const rawImageUrl = [
      item?.bannerUrl,
      item?.banner,
      item?.imagenUrl,
      item?.flyerUrl,
    ].find((value) => typeof value === "string" && value.trim() !== "");

    if (!rawImageUrl) return "";
    if (
      rawImageUrl.startsWith("http://") ||
      rawImageUrl.startsWith("https://") ||
      rawImageUrl.startsWith("data:")
    ) {
      return rawImageUrl;
    }
    return `${apiBaseUrl}${rawImageUrl.startsWith("/") ? "" : "/"}${rawImageUrl}`;
  }, []);

  // Precargar ratios reales (en Android onLoad a veces no trae width/height)
  useFocusEffect(
    useCallback(() => {
      rematesParaListado(remates).forEach((item) => {
        const id = item?.id;
        const url = resolveBannerUrl(item);
        if (!id || !url || bannerRatios[id] || bannerRatioFetching.current.has(id)) {
          return;
        }
        bannerRatioFetching.current.add(id);
        Image.getSize(
          url,
          (w, h) => {
            rememberBannerRatio(id, w, h);
            bannerRatioFetching.current.delete(id);
          },
          () => {
            bannerRatioFetching.current.delete(id);
          }
        );
      });
    }, [remates, bannerRatios, resolveBannerUrl, rememberBannerRatio, inicioTick])
  );

  const loadRole = useCallback(async () => {
    try {
      const { loadPanelAccess } = await import("../utils/loadPanelAccess");
      const { canAccess } = await loadPanelAccess();
      setIsAdmin(canAccess);
    } catch {
      setIsAdmin(false);
    }
  }, []);

  const loadRemates = useCallback(async ({
    showLoader = false,
    pageToLoad = 0,
    append = false,
  } = {}) => {
    try {
      if (showLoader) {
        setLoading(true);
      } else if (append) {
        setLoadingMore(true);
      }

      const data = await getAuctionsPaginado({ page: pageToLoad, size: PAGE_SIZE });
      const content = Array.isArray(data?.content) ? data.content : [];

      setRemates((prev) => (append ? [...prev, ...content] : content));
      setPage(data?.page ?? pageToLoad);
      setTotalPages(data?.totalPages ?? 0);
      hasLoadedRef.current = true;
    } catch (error) {
      console.log("Error cargando remates:", error);
      if (!append) setRemates([]);
    } finally {
      if (showLoader) {
        setLoading(false);
      }
      setLoadingMore(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadRole();
      loadRemates({ showLoader: !hasLoadedRef.current, pageToLoad: 0, append: false });

      // Si hay prelances futuros en memoria, re-filtrar cada 15s al llegar la hora de inicio
      const id = setInterval(() => {
        const lista = rematesRef.current;
        const hayFuturos = (Array.isArray(lista) ? lista : []).some(
          (r) =>
            r?.visible === true &&
            !isRemateFinalizado(r?.estado) &&
            !isFechaInicioAlcanzada(r?.fecha)
        );
        if (hayFuturos) setInicioTick((t) => t + 1);
      }, 15000);

      return () => clearInterval(id);
    }, [loadRole, loadRemates])
  );

  const onRefresh = useCallback(async () => {
    setRefreshing(true);

    await loadRemates({ showLoader: false, pageToLoad: 0, append: false });

    setRefreshing(false);
  }, [loadRemates]);

  const loadMore = useCallback(() => {
    if (loadingMore || loading || page + 1 >= totalPages) return;
    loadRemates({ pageToLoad: page + 1, append: true });
  }, [loadingMore, loading, page, totalPages, loadRemates]);

  const logout = async () => {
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
  };

  const renderItem = useCallback(
    ({ item }) => {
      const imageUrl = resolveBannerUrl(item);
      const ratio = bannerRatios[item.id];
      // Sin ratio aún: marco neutro (no landscape 3:2 que “zoomeaba” flyers).
      const aspectRatio =
        typeof ratio === "number" && ratio > 0.15 && ratio < 6 ? ratio : 1;
      const knownRatio = typeof ratio === "number";

      return (
        <TouchableOpacity
          activeOpacity={0.88}
          accessibilityRole="button"
          accessibilityLabel={
            isModoEnVivo(item)
              ? `${item?.nombre || "Prelance"}, en vivo`
              : item?.nombre || "Prelance"
          }
          accessibilityHint="Abrir lotes del prelance"
          onPress={async () => {
            await AsyncStorage.setItem("remate", `${item.id}`);
            if (isModoEnVivo(item)) {
              navigation.navigate("RemateEnVivo", { remate: item });
            } else {
              navigation.navigate("LotesList", { remate: item });
            }
          }}
        >
          <Card style={styles.card} mode="contained">
            <View style={styles.cardClip}>
              <View style={[styles.bannerFrame, { aspectRatio }]}>
                <Image
                  source={imageUrl ? { uri: imageUrl } : DefaultRemate}
                  resizeMode={knownRatio ? "cover" : "contain"}
                  style={styles.banner}
                  onLoad={(e) => {
                    if (!imageUrl) return;
                    const src = e?.nativeEvent?.source;
                    rememberBannerRatio(
                      item.id,
                      Number(src?.width),
                      Number(src?.height)
                    );
                  }}
                />
                {isModoEnVivo(item) ? (
                  <View style={styles.vivoBadgeWrap}>
                    <StatusBadge label="EN VIVO" tone="live" liveDot />
                  </View>
                ) : null}
              </View>
              {!!item?.nombre && (
                <View style={styles.cardFooter}>
                  <Text style={styles.cardTitle} numberOfLines={2}>
                    {item.nombre}
                  </Text>
                  <Text style={styles.cardHint}>
                    {isModoEnVivo(item) ? "Entrar a la sala en vivo" : "Ver lotes"}
                  </Text>
                </View>
              )}
            </View>
          </Card>
        </TouchableOpacity>
      );
    },
    [navigation, bannerRatios, resolveBannerUrl, rememberBannerRatio]
  );

  if (loading) {
    return (
      <SafeAreaView style={styles.container}>
        <AppHeader
          title="PRELANCES"
          onMenu={() => setMenuVisible(true)}
          onLogout={logout}
        />

        <View style={styles.loader}>
          <ActivityIndicator
            size="large"
            color={CattleColors.primary}
          />
        </View>

        <SideMenu
          visible={menuVisible}
          onClose={() => setMenuVisible(false)}
          navigation={navigation}
          isAdmin={isAdmin}
        />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <AppHeader
        title="PRELANCES"
        onMenu={() => setMenuVisible(true)}
        onLogout={logout}
      />

      <FlatList
        data={rematesParaListado(remates)}
        extraData={inicioTick}
        renderItem={renderItem}
        keyExtractor={(item) => String(item.id)}
        contentContainerStyle={[
          styles.list,
          rematesParaListado(remates).length === 0 && styles.listEmpty,
        ]}
        showsVerticalScrollIndicator={false}
        initialNumToRender={5}
        maxToRenderPerBatch={4}
        windowSize={8}
        removeClippedSubviews
        onEndReached={loadMore}
        onEndReachedThreshold={0.4}
        ListFooterComponent={
          loadingMore ? (
            <View style={{ paddingVertical: 16 }}>
              <ActivityIndicator color={CattleColors.primary} />
            </View>
          ) : null
        }
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={CattleColors.primary}
            colors={[CattleColors.primary]}
          />
        }
        ListEmptyComponent={() => (
          <EmptyState
            icon="gavel"
            title="Sin prelances por ahora"
            message="Cuando haya un prelance activo aparecerá aquí. Podés deslizar hacia abajo para actualizar."
            actionLabel="Actualizar"
            onAction={onRefresh}
          />
        )}
      />

      <SideMenu
        visible={menuVisible}
        onClose={() => setMenuVisible(false)}
        navigation={navigation}
        isAdmin={isAdmin}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: CattleColors.neutral,
  },

  loader: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
  },

  list: {
    padding: 14,
    paddingBottom: 30,
  },

  listEmpty: {
    flexGrow: 1,
    justifyContent: "center",
  },

  card: {
    marginBottom: 18,
    borderRadius: 18,
    backgroundColor: CattleColors.white,
    ...CattleShadows.card,
  },

  cardClip: {
    borderRadius: 18,
    overflow: "hidden",
    backgroundColor: CattleColors.white,
  },

  bannerFrame: {
    width: "100%",
    maxHeight: 480,
    backgroundColor: CattleColors.lightGray,
    justifyContent: "center",
    alignItems: "center",
    position: "relative",
  },

  banner: {
    width: "100%",
    height: "100%",
  },

  cardFooter: {
    paddingHorizontal: 14,
    paddingTop: 10,
    paddingBottom: 14,
    backgroundColor: CattleColors.white,
  },

  cardTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: CattleColors.primary,
  },

  cardHint: {
    marginTop: 4,
    fontSize: 12,
    fontWeight: "500",
    color: CattleColors.mediumGray,
  },

  vivoBadgeWrap: {
    position: "absolute",
    top: 12,
    left: 12,
    zIndex: 2,
  },
});


// import React, { useEffect, useState } from 'react';
// import { View, FlatList, TouchableOpacity, StyleSheet, Image } from 'react-native';
// import { Card, Text } from 'react-native-paper';
// import { getAuctions } from '../services/auctionService';
// import AsyncStorage from '@react-native-async-storage/async-storage';
// import { CattleColors, CattleShadows } from "../styles/colors";
// import AppHeader from "../components/AppHeader";
// import SideMenu from "../components/SideMenu";

// export default function RematesListScreen({ navigation }) {
//   const [remates, setRemates] = useState([]);
//   const [menuVisible, setMenuVisible] = useState(false);
//   const [isAdmin, setIsAdmin] = useState(false);

//   const formatDate = (isoDate) => {
//     if (!isoDate) return { day: "--", month: "--", time: "--:--" };
//     const date = new Date(isoDate);
//     const day = String(date.getDate()).padStart(2, "0");
//     const month = date.toLocaleString("es-ES", { month: "short" }).replace(".", "");
//     const time = date.toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" });
//     return { day, month, time };
//   };

//   useEffect(() => {
//     loadRemates();
//   }, []);

//   useEffect(() => {
//     const loadRole = async () => {
//       try {
//         const stored = await AsyncStorage.getItem("rol");
//         if (!stored) return setIsAdmin(false);
//         const rolId = parseInt(stored, 10);
//         if (Number.isNaN(rolId)) return setIsAdmin(false);
//         setIsAdmin(rolId === 2 || rolId === 4);
//       } catch {
//         setIsAdmin(false);
//       }
//     };
//     loadRole();
//   }, []);

//   const loadRemates = async () => {
//     const data = await getAuctions();
//     setRemates(data);
//   };

//   const renderItem = ({ item }) => {
//     const { day, month, time } = formatDate(item.fecha);

//     return (
//       <TouchableOpacity
//         onPress={async () => {
//           await AsyncStorage.setItem('remate', `${item.id}`);
//           navigation.navigate('LotesList', { remate: item });
//         }}
//       >
//         <Card style={styles.card}>
//           <Card.Content style={styles.cardContent}>
//             <View style={styles.dateBadge}>
//               <Text style={styles.dateDay}>{day}</Text>
//               <Text style={styles.dateMonth}>{month}</Text>
//             </View>
//             <View style={styles.cardBody}>
//               <Text style={styles.title} numberOfLines={2}>{item.nombre}</Text>
//               <Text style={styles.subtitle} numberOfLines={1}>{item?.descripcion || "Oferta especial de remate"}</Text>
//               <View style={styles.timeRow}>
//                 <Text style={styles.timeIcon}>⏰</Text>
//                 <Text style={styles.timeText}>{time}</Text>
//               </View>
//             </View>
//             <Image
//               source={{ uri: item?.imagen || item?.banner || item?.imagenUrl || item?.flyerUrl || "https://via.placeholder.com/140x100.png?text=Remate" }}
//               style={styles.thumbnail}
//             />
//           </Card.Content>
//         </Card>
//       </TouchableOpacity>
//     );
//   };

//   const logout = async () => {
//     try {
//       await AsyncStorage.multiRemove(["usuario", "isLoggedIn", "rol", "authToken"]);
//     } finally {
//       navigation.reset({
//         index: 0,
//         routes: [{ name: "Login" }],
//       });
//     }
//   };

//   return (
//     <View style={styles.container}>
//       <AppHeader
//         title="Remates"
//         onMenu={() => setMenuVisible(true)}
//         onLogout={logout}
//       />
//       <FlatList
//         data={remates}
//         keyExtractor={(item) => item.id.toString()}
//         renderItem={renderItem}
//         contentContainerStyle={styles.list}
//         ListEmptyComponent={() => (
//           <View style={styles.empty}>
//             <Text style={styles.emptyTitle}>Sin remates</Text>
//             <Text style={styles.emptyText}>Aún no hay remates disponibles.</Text>
//           </View>
//         )}
//       />
//       <SideMenu
//         visible={menuVisible}
//         onClose={() => setMenuVisible(false)}
//         navigation={navigation}
//         isAdmin={isAdmin}
//       />
//     </View>
//   );
// }

// const styles = StyleSheet.create({
//   container: {
//     flex: 1,
//     backgroundColor: CattleColors.neutral,
//   },
//   list: {
//     padding: 12,
//     paddingBottom: 24,
//   },
//   card: {
//     marginBottom: 12,
//     borderRadius: 16,
//     backgroundColor: CattleColors.white,
//     borderWidth: 1,
//     borderColor: CattleColors.mediumLightGray,
//     ...CattleShadows.card,
//   },
//   cardContent: {
//     flexDirection: "row",
//     alignItems: "center",
//     gap: 10,
//   },
//   dateBadge: {
//     width: 64,
//     height: 72,
//     borderRadius: 12,
//     backgroundColor: CattleColors.accent,
//     alignItems: "center",
//     justifyContent: "center",
//   },
//   dateDay: {
//     fontSize: 24,
//     fontWeight: "800",
//     color: CattleColors.white,
//   },
//   dateMonth: {
//     fontSize: 12,
//     fontWeight: "700",
//     color: CattleColors.white,
//     textTransform: "capitalize",
//   },
//   cardBody: {
//     flex: 1,
//     paddingRight: 6,
//   },
//   title: {
//     fontSize: 16,
//     fontWeight: "700",
//     color: CattleColors.primary,
//   },
//   subtitle: {
//     marginTop: 6,
//     fontSize: 13,
//     color: CattleColors.darkGray,
//   },
//   timeRow: {
//     marginTop: 8,
//     flexDirection: "row",
//     alignItems: "center",
//   },
//   timeIcon: {
//     marginRight: 6,
//     fontSize: 12,
//   },
//   timeText: {
//     fontSize: 12,
//     color: CattleColors.mediumGray,
//     fontWeight: "600",
//   },
//   thumbnail: {
//     width: 88,
//     height: 72,
//     borderRadius: 10,
//     backgroundColor: CattleColors.lightGray,
//   },
//   empty: {
//     paddingTop: 40,
//     alignItems: "center",
//   },
//   emptyTitle: {
//     fontSize: 16,
//     fontWeight: "700",
//     color: CattleColors.primary,
//   },
//   emptyText: {
//     marginTop: 6,
//     fontSize: 12,
//     color: CattleColors.mediumGray,
//   },
// });
