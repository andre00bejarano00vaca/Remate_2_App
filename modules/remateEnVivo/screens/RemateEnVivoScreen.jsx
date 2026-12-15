import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Alert,
  AppState,
} from "react-native";
import { Button } from "react-native-paper";
import AsyncStorage from "@react-native-async-storage/async-storage";

import AppHeader from "../../../components/AppHeader";
import SideMenu from "../../../components/SideMenu";
import LiveTransmision from "../components/LiveTransmision";
import LoteExtraInfo from "../../../components/LoteExtraInfo";
import PujaPanel from "../../../components/PujaPanel";
import useEventosWS from "../../../services/useEventosWS";
import { procesarEvento } from "../../../services/procesarEvento";
import usePujaWebSocket from "../../../hook/usePujaWebSocket";
import { usePuja } from "../../../hook/usePuja";
import { apiBaseUrl, wsBaseUrl } from "../../../config/env";
import apiClient from "../../../api/apiClient";
import { CattleColors } from "../../../styles/colors";
import {
  formulaPromedioAnimal,
  formulaTotalDesdePuja,
} from "../../../utils/modoVenta";
import {
  getMyPuja,
  markNotifiedOutbid,
  markPujaOutbid,
  saveMyPuja,
} from "../../../services/pujaPersistence";
import { notifyOutbid } from "../../../services/auctionAlerts";
import { getAuctionById } from "../../../services/auctionService";
import { isLoteFinalizado } from "../services/remateEnVivoApi";

/**
 * Sala única del remate en vivo: una transmisión + el lote que el admin pone en pantalla.
 * No reemplaza el flujo de prelance (HomeScreen / LotesList).
 */
export default function RemateEnVivoScreen({ route, navigation }) {
  const remateParam = route?.params?.remate;
  const remateIdFromRoute = remateParam?.id ?? route?.params?.remateId;

  const [menuVisible, setMenuVisible] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [remate, setRemate] = useState(remateParam || null);
  const [loteActual, setLoteActual] = useState(null);
  const [loteFinalizadoLocal, setLoteFinalizadoLocal] = useState(false);
  const [remateFinalizado, setRemateFinalizado] = useState(false);

  const [counter, setCounter] = useState(0);
  const [isWinning, setIsWinning] = useState(false);
  const [showStatus, setShowStatus] = useState(false);
  const [statusMessage, setStatusMessage] = useState("");
  const [leaderUserId, setLeaderUserId] = useState(null);
  const [incrementoServidor, setIncrementoServidor] = useState(null);
  const [contadorMeta, setContadorMeta] = useState({
    modoVenta: null,
    unidad: null,
    totalPagar: null,
    precioUnitario: null,
    factor: null,
  });
  const [connectionStatus, setConnectionStatus] = useState("connecting");
  const [isBidding, setIsBidding] = useState(false);
  const [myBidMonto, setMyBidMonto] = useState(null);
  const [userId, setUserId] = useState(null);

  const isBiddingRef = useRef(false);
  const userIdRef = useRef(null);
  const pendingUserBidRef = useRef(false);
  const lastUserBidValueRef = useRef(null);

  const remateId = remate?.id ?? remateIdFromRoute;
  const loteId = loteActual?.id ?? null;
  const transmisionUrl = remate?.urlTransmision || "";
  const remateNombre = remate?.nombre || "Remate en vivo";
  const numeroLote = loteActual?.numLote ?? loteActual?.id ?? "—";
  const baseInicial =
    Number(loteActual?.prelance) || Number(loteActual?.precio) || 200;

  const displayCounter = Number(counter) || 0;
  const { siguientePuja: siguienteLocal, incremento: incrementoLocal } = usePuja(
    displayCounter,
    baseInicial
  );
  const incremento =
    incrementoServidor != null ? Number(incrementoServidor) : incrementoLocal;
  const siguientePuja =
    incrementoServidor != null
      ? displayCounter + Number(incrementoServidor)
      : siguienteLocal;

  const puedePujar =
    Boolean(loteId) &&
    !remateFinalizado &&
    !loteFinalizadoLocal &&
    !isLoteFinalizado(loteActual);

  const refreshRemate = useCallback(async () => {
    if (!remateId) return;
    try {
      const data = await getAuctionById(remateId);
      setRemate(data);
      if (String(data?.estado || "").toLowerCase() === "finalizado") {
        setRemateFinalizado(true);
      }
      const actualId = data?.loteActualId;
      if (actualId == null) {
        setLoteActual(null);
        setLoteFinalizadoLocal(false);
        return;
      }
      const loteRes = await apiClient.get(`/lotes/${actualId}`);
      setLoteActual(loteRes.data);
      setLoteFinalizadoLocal(isLoteFinalizado(loteRes.data));
    } catch (e) {
      console.log("[EN_VIVO] refresh remate:", e?.message || e);
    }
  }, [remateId]);

  useEffect(() => {
    (async () => {
      try {
        const { loadPanelAccess } = await import("../../../utils/loadPanelAccess");
        const { canAccess } = await loadPanelAccess();
        setIsAdmin(canAccess);
        const uid = await AsyncStorage.getItem("userId");
        if (uid) {
          setUserId(Number(uid));
          userIdRef.current = Number(uid);
        }
      } catch {
        setIsAdmin(false);
      }
    })();
  }, []);

  useEffect(() => {
    refreshRemate();
  }, [refreshRemate]);

  useEffect(() => {
    if (!loteId || !userId) return;
    getMyPuja(userId, loteId).then((mine) => {
      if (mine?.monto != null) setMyBidMonto(Number(mine.monto));
    });
  }, [loteId, userId]);

  useEventosWS(remateId, (mensaje) => {
    if (mensaje === "FIN_REMATE") {
      setRemateFinalizado(true);
      procesarEvento(mensaje, navigation, remateId, remateNombre);
      return;
    }
    try {
      const data = typeof mensaje === "string" ? JSON.parse(mensaje) : mensaje;
      if (data?.tipo === "LOTE_ACTUAL") {
        refreshRemate();
        return;
      }
      if (data?.tipo === "LOTE_FINALIZADO") {
        if (Number(data.loteId) === Number(loteId)) {
          setLoteFinalizadoLocal(true);
          setStatusMessage("Lote finalizado");
          setShowStatus(true);
        }
        refreshRemate();
        return;
      }
      if (data?.tipo === "LOTE_REACTIVADO") {
        refreshRemate();
        return;
      }
      if (data?.tipo === "TRANSMISION") {
        setRemate((prev) =>
          prev ? { ...prev, urlTransmision: data.urlTransmision } : prev
        );
        return;
      }
      if (data?.tipo === "FECHA_FIN" && data.fechaFin) {
        setRemate((prev) =>
          prev ? { ...prev, fechaFin: data.fechaFin } : prev
        );
      }
    } catch {
      /* texto plano */
    }
    procesarEvento(mensaje, navigation, remateId, remateNombre);
  });

  usePujaWebSocket({
    loteid: loteId,
    remateid: remateId,
    wsBaseUrl,
    apiBaseUrl,
    setCounter,
    setIsWinning,
    setStatusMessage,
    setShowStatus,
    setLeaderUserId,
    setIncrementoSiguiente: setIncrementoServidor,
    setFechaFin: () => {},
    setContadorMeta,
    setConnectionStatus,
    pendingUserBidRef,
    lastUserBidValueRef,
    userIdRef,
    isWinning,
    onOutbid: async (valor) => {
      const uid = userIdRef.current;
      if (!uid || !loteId) return;
      await markPujaOutbid({ userId: uid, loteId, currentMonto: valor });
      if (AppState.currentState === "active") return;
      await notifyOutbid({
        numeroLote,
        montoActual: valor,
        loteId,
        remateId,
        nombreRemate: remateNombre,
      });
      await markNotifiedOutbid(uid, loteId);
    },
    onFinalizado: () => {
      setLoteFinalizadoLocal(true);
      setIsWinning(false);
      setStatusMessage("Lote finalizado");
      setShowStatus(true);
    },
  });

  const incrementCounter = async () => {
    if (!puedePujar) {
      Alert.alert("Puja", "Este lote no está disponible para pujar.");
      return;
    }
    if (isBiddingRef.current) return;

    isBiddingRef.current = true;
    setIsBidding(true);
    const counterAntes = Number(counter);

    try {
      let uid = userIdRef.current;
      if (!uid) {
        const username = await AsyncStorage.getItem("usuario");
        if (!username) return;
        const userRes = await fetch(`${apiBaseUrl}/api/usuarios/id/${username}`, {
          headers: {
            Authorization: `Bearer ${await AsyncStorage.getItem("authToken")}`,
          },
        });
        if (!userRes.ok) return;
        const userData = await userRes.json();
        uid = userData.id ?? userData;
        userIdRef.current = uid;
        setUserId(uid);
        await AsyncStorage.setItem("userId", String(uid));
      }

      const token = await AsyncStorage.getItem("authToken");
      const incRes = await fetch(
        `${apiBaseUrl}/contador/incrementar/${remateId}/${loteId}?userId=${encodeURIComponent(uid)}`,
        {
          method: "POST",
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        }
      );
      const incBody = await incRes.text();
      if (!incRes.ok) {
        if (incRes.status === 409) {
          const msg = String(incBody || "");
          if (msg.toLowerCase().includes("lote")) {
            setLoteFinalizadoLocal(true);
          } else {
            setRemateFinalizado(true);
          }
        }
        throw new Error(incBody || `No se pudo pujar (${incRes.status})`);
      }

      let finalMonto = null;
      let incrementoSrv = null;
      try {
        const data = JSON.parse(incBody);
        finalMonto = Number(data.valor);
        if (data.incrementoSiguiente != null) {
          incrementoSrv = Number(data.incrementoSiguiente);
        }
        setContadorMeta({
          modoVenta: data.modoVenta ?? null,
          unidad: data.unidad ?? null,
          totalPagar: data.totalPagar != null ? Number(data.totalPagar) : null,
          precioUnitario:
            data.precioUnitario != null ? Number(data.precioUnitario) : null,
          factor: data.factor != null ? Number(data.factor) : null,
        });
      } catch {
        finalMonto = Number(incBody);
      }
      if (!Number.isFinite(finalMonto)) {
        throw new Error("Respuesta de puja inválida");
      }

      setCounter(finalMonto);
      if (incrementoSrv != null) setIncrementoServidor(incrementoSrv);
      lastUserBidValueRef.current = finalMonto;
      pendingUserBidRef.current = true;
      setMyBidMonto(finalMonto);
      setLeaderUserId(Number(uid));
      setIsWinning(true);
      setStatusMessage("¡Vas ganando el lote!");
      setShowStatus(true);

      saveMyPuja({
        userId: uid,
        loteId,
        remateId,
        monto: finalMonto,
        numeroLote,
      }).catch(() => {});
    } catch (err) {
      setCounter(Number.isFinite(counterAntes) ? counterAntes : counter);
      Alert.alert("Puja", err?.message || "No se pudo registrar la puja");
    } finally {
      isBiddingRef.current = false;
      setIsBidding(false);
    }
  };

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

  return (
    <View style={styles.container}>
      <AppHeader
        title={remateNombre}
        onMenu={() => setMenuVisible(true)}
        onLogout={logout}
      />
      <ScrollView contentContainerStyle={styles.content}>
        <LiveTransmision url={transmisionUrl} />

        <View style={styles.info}>
          <Text style={styles.label}>Lote en pantalla</Text>
          {loteActual ? (
            <>
              <Text style={styles.value}>
                N° {numeroLote} — {loteActual.nombre || "Sin nombre"}
              </Text>
              {(loteActual.raza || loteActual.cabana?.nombre) ? (
                <Text style={styles.meta}>
                  {[
                    loteActual.raza ? `Raza: ${loteActual.raza}` : null,
                    loteActual.cabana?.nombre
                      ? `Cabaña: ${loteActual.cabana.nombre}`
                      : null,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </Text>
              ) : null}
              <LoteExtraInfo
                lote={loteActual}
                mode="lines"
                valorPuja={displayCounter > 0 ? displayCounter : null}
              />
              {(loteFinalizadoLocal || isLoteFinalizado(loteActual)) && (
                <Text style={styles.closed}>Lote finalizado</Text>
              )}
            </>
          ) : (
            <Text style={styles.waiting}>
              Esperando que el administrador active un lote…
            </Text>
          )}
        </View>

        {loteActual && (
          <PujaPanel
            counter={displayCounter}
            siguientePuja={siguientePuja}
            incremento={incremento}
            isBidding={isBidding}
            isWinning={isWinning}
            showStatus={showStatus}
            finalizado={!puedePujar}
            onPujar={incrementCounter}
            unidad={contadorMeta?.unidad || "Bs"}
            totalPagar={contadorMeta?.totalPagar}
            precioUnitario={contadorMeta?.precioUnitario}
            formulaTotal={
              displayCounter > 0
                ? formulaTotalDesdePuja(displayCounter, loteActual)
                : null
            }
            formulaUnitario={
              displayCounter > 0
                ? formulaPromedioAnimal(displayCounter, loteActual)
                : null
            }
            connectionStatus={connectionStatus}
          />
        )}

        <Button mode="outlined" onPress={refreshRemate} style={styles.refresh}>
          Actualizar
        </Button>
      </ScrollView>

      <SideMenu
        visible={menuVisible}
        onClose={() => setMenuVisible(false)}
        navigation={navigation}
        isAdmin={isAdmin}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: CattleColors.neutral },
  content: { padding: 16, paddingBottom: 40 },
  info: {
    backgroundColor: "#fff",
    borderRadius: 10,
    padding: 14,
    marginBottom: 14,
  },
  label: {
    fontSize: 12,
    color: CattleColors.mediumGray,
    textTransform: "uppercase",
    marginBottom: 4,
  },
  value: { fontSize: 18, fontWeight: "700", color: CattleColors.primary },
  meta: { marginTop: 4, color: "#555" },
  waiting: { color: "#666", fontStyle: "italic" },
  closed: { marginTop: 8, color: "#C62828", fontWeight: "700" },
  refresh: { marginTop: 8 },
});
