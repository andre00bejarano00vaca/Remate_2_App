import React, { useEffect, useMemo, useState } from "react";
import { View, StyleSheet, Alert } from "react-native";
import { Text, Button, TextInput, Chip, IconButton } from "react-native-paper";
import { CattleColors } from "../../../styles/colors";
import {
  compareLotesPorSalida,
  finalizarLote,
  getLotesDeRemate,
  isLoteFinalizado,
  reactivarLote,
  setLoteActual,
  setOrdenSalida,
  setUrlTransmision,
} from "../services/remateEnVivoApi";

const PAGE_SIZE = 8;

const FILTERS = [
  { key: "pendientes", label: "Pendientes" },
  { key: "todos", label: "Todos" },
  { key: "finalizados", label: "Finalizados" },
];

/**
 * Controles de remate en vivo dentro del panel admin (no reemplaza prelance).
 * Orden de salida editable (▲▼) + búsqueda + filtros + paginación.
 */
export default function RemateEnVivoAdminCard({ remate, onUpdated }) {
  const [lotes, setLotes] = useState([]);
  const [url, setUrl] = useState(remate?.urlTransmision || "");
  const [busy, setBusy] = useState(false);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("pendientes");
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  const loadLotes = async () => {
    try {
      const list = await getLotesDeRemate(remate.id);
      setLotes([...list].sort(compareLotesPorSalida));
    } catch (e) {
      console.log("[EN_VIVO admin] lotes:", e?.message || e);
    }
  };

  useEffect(() => {
    setUrl(remate?.urlTransmision || "");
    loadLotes();
  }, [remate?.id, remate?.urlTransmision, remate?.loteActualId]);

  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [query, filter, remate?.id]);

  const run = async (fn, okMsg) => {
    setBusy(true);
    try {
      await fn();
      if (okMsg) Alert.alert("Listo", okMsg);
      await loadLotes();
      onUpdated?.();
    } catch (e) {
      Alert.alert("Error", e?.response?.data?.error || e?.message || "Falló la operación");
    } finally {
      setBusy(false);
    }
  };

  const loteActual = useMemo(
    () => lotes.find((l) => Number(l.id) === Number(remate?.loteActualId)) || null,
    [lotes, remate?.loteActualId]
  );

  const persistOrden = async (orderedList) => {
    const ids = orderedList.map((l) => l.id);
    const byId = new Map(orderedList.map((l) => [l.id, l]));
    await setOrdenSalida(remate.id, ids, byId);
    setLotes(
      orderedList.map((l, i) => ({
        ...l,
        ordenSalida: i + 1,
      }))
    );
  };

  const moverLote = async (loteId, direccion) => {
    // Se intercambia con el vecino VISIBLE (según filtro/búsqueda), no con uno oculto.
    const vIdx = filtered.findIndex((l) => Number(l.id) === Number(loteId));
    if (vIdx < 0) return;
    const vecino = filtered[direccion === "up" ? vIdx - 1 : vIdx + 1];
    if (!vecino) return;
    const idx = lotes.findIndex((l) => Number(l.id) === Number(loteId));
    const swapWith = lotes.findIndex((l) => Number(l.id) === Number(vecino.id));
    if (idx < 0 || swapWith < 0) return;

    const next = [...lotes];
    [next[idx], next[swapWith]] = [next[swapWith], next[idx]];

    setBusy(true);
    try {
      await persistOrden(next);
    } catch (e) {
      const status = e?.response?.status;
      const msg =
        status === 404
          ? "El servidor no tiene el orden de salida todavía. Hay que desplegar el backend actualizado."
          : e?.response?.data?.error || e?.message || "No se pudo reordenar";
      Alert.alert("Error", msg);
      await loadLotes();
    } finally {
      setBusy(false);
    }
  };

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return lotes.filter((l) => {
      const cerrado = isLoteFinalizado(l);
      const activo = Number(remate?.loteActualId) === Number(l.id);

      if (filter === "pendientes" && cerrado) return false;
      if (filter === "finalizados" && !cerrado) return false;
      if (activo) return false;

      if (!q) return true;
      const haystack = `${l.numLote ?? ""} ${l.nombre ?? ""} ${l.id} ${l.ordenSalida ?? ""}`.toLowerCase();
      return haystack.includes(q);
    });
  }, [lotes, query, filter, remate?.loteActualId]);

  const visible = filtered.slice(0, visibleCount);
  const remaining = Math.max(0, filtered.length - visible.length);

  const counts = useMemo(() => {
    let pendientes = 0;
    let finalizados = 0;
    for (const l of lotes) {
      if (isLoteFinalizado(l)) finalizados += 1;
      else pendientes += 1;
    }
    return { pendientes, finalizados, total: lotes.length };
  }, [lotes]);

  const siguientePendiente = useMemo(() => {
    const pendientes = lotes.filter((l) => !isLoteFinalizado(l));
    if (!loteActual) return pendientes[0] || null;
    const idx = pendientes.findIndex((l) => Number(l.id) === Number(loteActual.id));
    if (idx >= 0 && idx + 1 < pendientes.length) return pendientes[idx + 1];
    return pendientes.find((l) => Number(l.id) !== Number(loteActual.id)) || null;
  }, [lotes, loteActual]);

  const indexInOrden = (loteId) =>
    lotes.findIndex((l) => Number(l.id) === Number(loteId));

  const renderLotRow = (l, { highlight, showReorder } = {}) => {
    const activo = Number(remate.loteActualId) === Number(l.id);
    const cerrado = isLoteFinalizado(l);
    const pos = indexInOrden(l.id);
    const fPos = filtered.findIndex((x) => Number(x.id) === Number(l.id));
    const ordenLabel =
      Number.isFinite(Number(l.ordenSalida)) && Number(l.ordenSalida) > 0
        ? Number(l.ordenSalida)
        : pos >= 0
          ? pos + 1
          : "—";

    return (
      <View
        key={l.id}
        style={[styles.lotRow, highlight && styles.lotRowActive]}
      >
        {showReorder ? (
          <View style={styles.reorderCol}>
            <IconButton
              icon="chevron-up"
              size={18}
              disabled={busy || fPos <= 0}
              onPress={() => moverLote(l.id, "up")}
              style={styles.reorderBtn}
            />
            <Text style={styles.ordenNum}>{ordenLabel}</Text>
            <IconButton
              icon="chevron-down"
              size={18}
              disabled={busy || fPos < 0 || fPos >= filtered.length - 1}
              onPress={() => moverLote(l.id, "down")}
              style={styles.reorderBtn}
            />
          </View>
        ) : (
          <View style={styles.ordenBadge}>
            <Text style={styles.ordenNum}>{ordenLabel}</Text>
          </View>
        )}

        <View style={{ flex: 1 }}>
          <Text style={styles.lotName}>
            N° {l.numLote ?? l.id} — {l.nombre}
          </Text>
          <View style={styles.chips}>
            {activo && (
              <Chip compact style={styles.chipOn}>
                En pantalla
              </Chip>
            )}
            {cerrado && (
              <Chip compact style={styles.chipOff}>
                Finalizado
              </Chip>
            )}
          </View>
        </View>
        <View style={styles.actions}>
          {!cerrado && (
            <Button
              compact
              mode={activo ? "outlined" : "contained"}
              disabled={busy || activo}
              onPress={() =>
                run(
                  () => setLoteActual(remate.id, l.id),
                  `Lote ${l.numLote ?? l.id} en pantalla`
                )
              }
            >
              Activar
            </Button>
          )}
          {!cerrado ? (
            <Button
              compact
              textColor="#C62828"
              disabled={busy}
              onPress={() =>
                Alert.alert(
                  "Finalizar lote",
                  `¿Cerrar lote ${l.numLote ?? l.id}? Nadie podrá pujar hasta reactivarlo.`,
                  [
                    { text: "Cancelar", style: "cancel" },
                    {
                      text: "Finalizar",
                      style: "destructive",
                      onPress: () =>
                        run(() => finalizarLote(l.id), "Lote finalizado"),
                    },
                  ]
                )
              }
            >
              Cerrar
            </Button>
          ) : (
            <Button
              compact
              disabled={busy}
              onPress={() =>
                run(() => reactivarLote(l.id), "Lote reactivado")
              }
            >
              Reactivar
            </Button>
          )}
        </View>
      </View>
    );
  };

  return (
    <View style={styles.box}>
      <Text style={styles.title}>Remate en vivo</Text>
      <Text style={styles.hint}>
        Una transmisión para todo el remate. Activá el lote que está en pantalla.
      </Text>
      <Text style={styles.hint}>
        Orden de salida: usá ▲▼. “Siguiente lote” sigue ese orden (no el N° de catálogo).
      </Text>
      <Text style={styles.hint}>
        Snapshot: …/snapshot.jpg · WebRTC (WHEP): …/whep · HLS: …/index.m3u8
      </Text>

      <TextInput
        label="URL transmisión"
        value={url}
        onChangeText={setUrl}
        style={styles.input}
        placeholder="https://…/whep o …/snapshot.jpg"
        autoCapitalize="none"
        dense
      />
      <Button
        mode="contained"
        disabled={busy}
        onPress={() =>
          run(
            () => setUrlTransmision(remate.id, url),
            "Transmisión actualizada"
          )
        }
        style={styles.btn}
      >
        Guardar transmisión
      </Button>

      <View style={styles.subRow}>
        <Text style={styles.sub}>Lotes</Text>
        <Text style={styles.count}>
          {counts.pendientes} pend. · {counts.finalizados} fin. · {counts.total} total
        </Text>
      </View>

      {loteActual ? (
        <View style={styles.nowBox}>
          <Text style={styles.nowLabel}>Ahora en pantalla</Text>
          {renderLotRow(loteActual, { highlight: true, showReorder: false })}
          {siguientePendiente ? (
            <Button
              mode="contained"
              disabled={busy}
              style={styles.nextBtn}
              onPress={() =>
                run(
                  () => setLoteActual(remate.id, siguientePendiente.id),
                  `Lote ${siguientePendiente.numLote ?? siguientePendiente.id} en pantalla`
                )
              }
            >
              Siguiente lote (N° {siguientePendiente.numLote ?? siguientePendiente.id})
            </Button>
          ) : null}
        </View>
      ) : (
        <Text style={styles.hint}>Ningún lote en pantalla todavía.</Text>
      )}

      <TextInput
        label="Buscar por N° o nombre"
        value={query}
        onChangeText={setQuery}
        style={styles.input}
        dense
        autoCapitalize="none"
        right={
          query ? (
            <TextInput.Icon icon="close" onPress={() => setQuery("")} />
          ) : undefined
        }
      />

      <View style={styles.filterRow}>
        {FILTERS.map((f) => (
          <Chip
            key={f.key}
            compact
            selected={filter === f.key}
            onPress={() => setFilter(f.key)}
            style={styles.filterChip}
            showSelectedOverlay
          >
            {f.label}
          </Chip>
        ))}
      </View>

      {lotes.length === 0 && (
        <Text style={styles.hint}>No hay lotes en este remate.</Text>
      )}
      {lotes.length > 0 && visible.length === 0 && (
        <Text style={styles.hint}>Ningún lote con ese filtro/búsqueda.</Text>
      )}

      {visible.map((l) => renderLotRow(l, { showReorder: true }))}

      {remaining > 0 && (
        <Button
          mode="outlined"
          disabled={busy}
          style={styles.moreBtn}
          onPress={() => setVisibleCount((n) => n + PAGE_SIZE)}
        >
          Ver más ({remaining} restantes)
        </Button>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    marginTop: 12,
    padding: 12,
    backgroundColor: "#F7F7F7",
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "#E0E0E0",
  },
  title: { fontWeight: "700", color: CattleColors.primary, marginBottom: 4 },
  hint: { fontSize: 12, color: "#666", marginBottom: 8 },
  input: { marginBottom: 8, backgroundColor: "#fff" },
  btn: { marginBottom: 12 },
  subRow: {
    flexDirection: "row",
    alignItems: "baseline",
    justifyContent: "space-between",
    marginBottom: 6,
  },
  sub: { fontWeight: "600" },
  count: { fontSize: 11, color: "#666" },
  nowBox: {
    marginBottom: 10,
    padding: 8,
    borderRadius: 8,
    backgroundColor: "#E8F5E9",
    borderWidth: 1,
    borderColor: "#A5D6A7",
  },
  nowLabel: {
    fontSize: 12,
    fontWeight: "700",
    color: CattleColors.primary,
    marginBottom: 4,
  },
  nextBtn: { marginTop: 6 },
  filterRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
    marginBottom: 8,
  },
  filterChip: { marginRight: 0 },
  lotRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingVertical: 6,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: "#ddd",
  },
  lotRowActive: {
    borderTopWidth: 0,
    paddingTop: 0,
  },
  reorderCol: {
    width: 40,
    alignItems: "center",
    justifyContent: "center",
  },
  reorderBtn: {
    margin: 0,
    width: 28,
    height: 28,
  },
  ordenBadge: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: "#E0E0E0",
    alignItems: "center",
    justifyContent: "center",
    marginRight: 4,
  },
  ordenNum: {
    fontSize: 12,
    fontWeight: "700",
    color: CattleColors.primary,
  },
  lotName: { fontWeight: "600", fontSize: 13 },
  chips: { flexDirection: "row", gap: 6, marginTop: 4 },
  chipOn: { backgroundColor: "#C8E6C9" },
  chipOff: { backgroundColor: "#FFCDD2" },
  actions: { alignItems: "flex-end", gap: 2 },
  moreBtn: { marginTop: 8 },
});
