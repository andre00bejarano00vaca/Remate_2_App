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
import { authFetch, endSession } from "../../../services/authSession";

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
import {
  estadoLotePropio,
  idsCabanasPropias,
  loteEsDeCabanas,
  lotesPropiosDelRemate,
} from "../../../utils/lotesPropios";
import { formatWallClockDisplay } from "../../../utils/businessDateTime";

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
  const [cabanaIds, setCabanaIds] = useState(() => new Set());
  const [lotesPropios, setLotesPropios] = useState([]);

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
  const lotePropioEnPantalla = loteEsDeCabanas(loteActual, cabanaIds);

  const aplicarFechaFin = useCallback((fechaFin) => {
    if (fechaFin == null || String(fechaFin).trim() === "") return;
    setRemate((prev) =>
      prev ? { ...prev, fechaFin: String(fechaFin).trim() } : prev
    );
  }, []);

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

  const cargarLotesPropios = useCallback(async () => {
    if (!remateId) return;
    try {
      const me = await apiClient.get("/usuarios/me");
      const [cabanasRes, lotesRes] = await Promise.all([
        apiClient.get("/cabanas"),
        apiClient.get("/lotes"),
      ]);
      const ids = idsCabanasPropias({
        userId: me.data?.userId,
        rolName: me.data?.rol,
        cabanaId: me.data?.cabanaId,
        cabanaIds: me.data?.cabanaIds,
        cabanas: Array.isArray(cabanasRes.data) ? cabanasRes.data : [],
      });
      setCabanaIds(ids);
      setLotesPropios(
        lotesPropiosDelRemate(
          Array.isArray(lotesRes.data) ? lotesRes.data : [],
          remateId,
          ids
        )
      );
    } catch (e) {
      console.log("[EN_VIVO] lotes propios:", e?.message || e);
      setCabanaIds(new Set());
      setLotesPropios([]);
    }
  }, [remateId]);

  useEffect(() => {
    cargarLotesPropios();
  }, [cargarLotesPropios, loteId, loteFinalizadoLocal]);

  useEffect(() => {
    if (!loteId || !userId) return;
    getMyPuja(userId, loteId).then((mine) => {
      if (mine?.monto != null) setMyBidMonto(Number(mine.monto));
    });
  }, [loteId, userId]);

  useEventosWS(remateId, (mensaje) => {
    if (mensaje === "FIN_REMATE") {
      getAuctionById(remateId)
        .then((data) => {
          const cerrado =
            String(data?.estado || "").toLowerCase() === "finalizado";
          if (!cerrado) {
            setRemate(data);
            if (data?.fechaFin) aplicarFechaFin(data.fechaFin);
            return;
          }
          setRemateFinalizado(true);
          procesarEvento(mensaje, navigation, remateId, remateNombre);
        })
        .catch(() => {
          refreshRemate();
        });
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
        aplicarFechaFin(data.fechaFin);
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
    setFechaFin: aplicarFechaFin,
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
        const userRes = await authFetch(`${apiBaseUrl}/api/usuarios/id/${username}`);
        if (!userRes.ok) return;
        const userData = await userRes.json();
        uid = userData.id ?? userData;
        userIdRef.current = uid;
        setUserId(uid);
        await AsyncStorage.setItem("userId", String(uid));
      }

      const incRes = await authFetch(
        `${apiBaseUrl}/contador/incrementar/${remateId}/${loteId}?userId=${encodeURIComponent(uid)}`,
        { method: "POST" }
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
        if (data.fechaFin) {
          aplicarFechaFin(data.fechaFin);
        }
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
    await endSession();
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

        {lotePropioEnPantalla ? (
          <View style={styles.aviso} accessibilityRole="text">
            <View style={styles.avisoMarca}>
              <Text style={styles.avisoMarcaTexto}>!</Text>
            </View>
            <View style={styles.avisoTexto}>
              <Text style={styles.avisoTitulo}>LOTE DE TU CABAÑA</Text>
              <Text style={styles.avisoDetalle}>
                Este lote es de tu cabaña. Podés defenderlo.
              </Text>
            </View>
          </View>
        ) : null}

        {remate?.fechaFin ? (
          <View style={styles.info}>
            <Text style={styles.label}>Finaliza</Text>
            <Text style={styles.value}>
              {formatWallClockDisplay(remate.fechaFin) || "—"}
            </Text>
          </View>
        ) : null}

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

        {lotesPropios.length > 0 ? (
          <View style={styles.propios}>
            <Text style={styles.propiosKicker}>Solo vos ves esta lista</Text>
            <Text style={styles.propiosTitulo}>Mis lotes</Text>
            {lotesPropios.map((lote) => {
              const estado = estadoLotePropio(lote, loteId);
              const enPista = estado === "En pista";
              return (
                <View
                  key={lote.id}
                  style={[styles.loteCard, enPista && styles.loteCardActual]}
                >
                  <View style={styles.loteNum}>
                    <Text style={styles.loteNumLabel}>Lote</Text>
                    <Text style={styles.loteNumValor}>{lote.numLote || lote.id}</Text>
                  </View>
                  <View style={styles.loteBody}>
                    <Text style={styles.loteNombre}>{lote.nombre || "Sin nombre"}</Text>
                    <Text style={styles.loteMeta}>
                      {[
                        lote.raza || null,
                        lote.cantidadCabezas != null
                          ? `${lote.cantidadCabezas} cabezas`
                          : null,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </Text>
                  </View>
                  <Text style={[styles.loteEstado, enPista && styles.loteEstadoPista]}>
                    {estado}
                  </Text>
                </View>
              );
            })}
          </View>
        ) : null}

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
  aviso: {
    backgroundColor: "#0F2E24",
    borderWidth: 1,
    borderColor: CattleColors.accent,
    borderRadius: 16,
    paddingVertical: 12,
    paddingHorizontal: 14,
    marginBottom: 12,
    flexDirection: "row",
    alignItems: "center",
  },
  avisoMarca: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: CattleColors.accent,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 12,
  },
  avisoMarcaTexto: {
    color: CattleColors.primary,
    fontWeight: "800",
    fontSize: 18,
  },
  avisoTexto: { flex: 1 },
  avisoTitulo: {
    color: CattleColors.accent,
    fontSize: 13,
    fontWeight: "800",
    letterSpacing: 0.4,
  },
  avisoDetalle: {
    marginTop: 2,
    color: "#E8F0EC",
    fontSize: 13,
    fontWeight: "500",
  },
  propios: { marginBottom: 8 },
  propiosKicker: {
    fontSize: 12,
    color: CattleColors.mediumGray,
    letterSpacing: 0.6,
    textTransform: "uppercase",
  },
  propiosTitulo: {
    marginTop: 2,
    marginBottom: 10,
    fontSize: 18,
    fontWeight: "700",
    color: CattleColors.primary,
  },
  loteCard: {
    backgroundColor: CattleColors.white,
    borderWidth: 1,
    borderColor: CattleColors.mediumLightGray,
    borderRadius: 16,
    padding: 12,
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 10,
  },
  loteCardActual: {
    borderColor: CattleColors.accent,
    backgroundColor: "#FBF8EE",
  },
  loteNum: {
    width: 64,
    height: 72,
    borderRadius: 12,
    backgroundColor: CattleColors.accent,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 10,
  },
  loteNumLabel: { fontSize: 12, fontWeight: "700", color: CattleColors.white },
  loteNumValor: { fontSize: 22, fontWeight: "800", color: CattleColors.white },
  loteBody: { flex: 1, paddingRight: 6 },
  loteNombre: { fontSize: 16, fontWeight: "700", color: CattleColors.primary },
  loteMeta: { marginTop: 6, fontSize: 13, color: CattleColors.darkGray },
  loteEstado: {
    fontSize: 11,
    fontWeight: "700",
    color: CattleColors.primary,
    backgroundColor: "#E8F2EC",
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 5,
    overflow: "hidden",
  },
  loteEstadoPista: {
    backgroundColor: CattleColors.primary,
    color: CattleColors.accent,
  },
});
