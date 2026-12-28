import React, { useEffect, useMemo, useState } from "react";
import { View, StyleSheet, Alert, TouchableOpacity } from "react-native";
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
  { key: "finalizados", label: "Cerrados" },
];

function Section({ step, title, subtitle, children, tone = "default" }) {
  return (
    <View
      style={[
        styles.section,
        tone === "primary" && styles.sectionPrimary,
        tone === "muted" && styles.sectionMuted,
      ]}
    >
      <View style={styles.sectionHead}>
        {step != null ? (
          <View style={[styles.stepBadge, tone === "primary" && styles.stepBadgePrimary]}>
            <Text style={styles.stepBadgeText}>{step}</Text>
          </View>
        ) : null}
        <View style={{ flex: 1 }}>
          <Text style={styles.sectionTitle}>{title}</Text>
          {subtitle ? <Text style={styles.sectionSub}>{subtitle}</Text> : null}
        </View>
      </View>
      {children}
    </View>
  );
}

/**
 * Controles de remate en vivo, en 3 bloques claros:
 * 1) Pista  2) Transmisión  3) Lista / orden de lotes
 */
export default function RemateEnVivoAdminCard({ remate, onUpdated }) {
  const [lotes, setLotes] = useState([]);
  const [url, setUrl] = useState(remate?.urlTransmision || "");
  const [busy, setBusy] = useState(false);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("pendientes");
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [showTx, setShowTx] = useState(false);
  const [showLista, setShowLista] = useState(true);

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
      Alert.alert(
        "Error",
        e?.response?.data?.error || e?.message || "Falló la operación"
      );
    } finally {
      setBusy(false);
    }
  };

  const loteActual = useMemo(
    () =>
      lotes.find((l) => Number(l.id) === Number(remate?.loteActualId)) || null,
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

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return lotes.filter((l) => {
      const cerrado = isLoteFinalizado(l);
      const activo = Number(remate?.loteActualId) === Number(l.id);

      if (filter === "pendientes" && cerrado) return false;
      if (filter === "finalizados" && !cerrado) return false;
      if (activo) return false;

      if (!q) return true;
      const haystack =
        `${l.numLote ?? ""} ${l.nombre ?? ""} ${l.id} ${l.ordenSalida ?? ""}`.toLowerCase();
      return haystack.includes(q);
    });
  }, [lotes, query, filter, remate?.loteActualId]);

  const moverLote = async (loteId, direccion) => {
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
          ? "El servidor no tiene el orden de salida todavía."
          : e?.response?.data?.error || e?.message || "No se pudo reordenar";
      Alert.alert("Error", msg);
      await loadLotes();
    } finally {
      setBusy(false);
    }
  };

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

  const siguientesParaActivar = useMemo(
    () => lotes.filter((l) => !isLoteFinalizado(l) && Number(l.id) !== Number(loteActual?.id)),
    [lotes, loteActual]
  );

  const siguientePendiente = useMemo(() => {
    const pendientes = lotes.filter((l) => !isLoteFinalizado(l));
    if (!loteActual) return pendientes[0] || null;
    const idx = pendientes.findIndex((l) => Number(l.id) === Number(loteActual.id));
    if (idx >= 0 && idx + 1 < pendientes.length) return pendientes[idx + 1];
    return pendientes.find((l) => Number(l.id) !== Number(loteActual.id)) || null;
  }, [lotes, loteActual]);

  const indexInOrden = (loteId) =>
    lotes.findIndex((l) => Number(l.id) === Number(loteId));

  const renderLotRow = (l, { highlight, showReorder, compact } = {}) => {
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
              <Chip compact style={styles.chipOn} textStyle={styles.chipText}>
                En pantalla
              </Chip>
            )}
            {cerrado && (
              <Chip compact style={styles.chipOff} textStyle={styles.chipText}>
                Cerrado
              </Chip>
            )}
          </View>
        </View>

        {!compact && (
          <View style={styles.actions}>
            {!cerrado && !activo && (
              <Button
                compact
                mode="contained"
                disabled={busy}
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
                    "Cerrar lote",
                    `¿Cerrar lote ${l.numLote ?? l.id}?`,
                    [
                      { text: "Cancelar", style: "cancel" },
                      {
                        text: "Cerrar",
                        style: "destructive",
                        onPress: () =>
                          run(() => finalizarLote(l.id), "Lote cerrado"),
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
        )}
      </View>
    );
  };

  return (
    <View style={styles.wrap}>
      <Text style={styles.blockLabel}>Operación en vivo</Text>

      {/* 1. PISTA — lo más importante */}
      <Section
        step="1"
        title="Pista"
        subtitle="Elegí qué lote está en pantalla para pujar"
        tone="primary"
      >
        {loteActual ? (
          <View style={styles.nowBox}>
            <Text style={styles.nowLabel}>Ahora en pantalla</Text>
            {renderLotRow(loteActual, { highlight: true, compact: true })}
            {siguientePendiente ? (
              <Button
                mode="contained"
                disabled={busy}
                style={styles.primaryBtn}
                icon="skip-next"
                onPress={() =>
                  run(
                    () => setLoteActual(remate.id, siguientePendiente.id),
                    `Lote ${siguientePendiente.numLote ?? siguientePendiente.id} en pantalla`
                  )
                }
              >
                Pasar al siguiente (N°{" "}
                {siguientePendiente.numLote ?? siguientePendiente.id})
              </Button>
            ) : (
              <Text style={styles.emptyHint}>No hay más lotes pendientes.</Text>
            )}
          </View>
        ) : (
          <View style={styles.emptyPista}>
            <Text style={styles.emptyTitle}>Nada en pantalla</Text>
            <Text style={styles.emptyHint}>
              Tocá Activar en un lote de abajo para empezar.
            </Text>
            {siguientesParaActivar.slice(0, 3).map((l) => (
              <Button
                key={l.id}
                mode="contained"
                disabled={busy}
                style={styles.primaryBtn}
                icon="play"
                onPress={() =>
                  run(
                    () => setLoteActual(remate.id, l.id),
                    `Lote ${l.numLote ?? l.id} en pantalla`
                  )
                }
              >
                Activar N° {l.numLote ?? l.id}
              </Button>
            ))}
            {siguientesParaActivar.length === 0 && (
              <Text style={styles.emptyHint}>
                No hay lotes pendientes en este remate.
              </Text>
            )}
          </View>
        )}
      </Section>

      {/* 2. Transmisión — colapsable */}
      <Section
        step="2"
        title="Transmisión"
        subtitle="URL de cámara / stream (opcional)"
        tone="muted"
      >
        <TouchableOpacity
          onPress={() => setShowTx((v) => !v)}
          style={styles.collapseBtn}
          activeOpacity={0.7}
        >
          <Text style={styles.collapseText}>
            {showTx ? "Ocultar URL" : "Mostrar / editar URL"}
          </Text>
          <IconButton
            icon={showTx ? "chevron-up" : "chevron-down"}
            size={18}
            style={{ margin: 0 }}
          />
        </TouchableOpacity>
        {showTx && (
          <>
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
              mode="outlined"
              disabled={busy}
              onPress={() =>
                run(
                  () => setUrlTransmision(remate.id, url),
                  "Transmisión guardada"
                )
              }
            >
              Guardar URL
            </Button>
          </>
        )}
      </Section>

      {/* 3. Lista de lotes */}
      <Section
        step="3"
        title="Lotes del remate"
        subtitle={`${counts.pendientes} pendientes · ${counts.finalizados} cerrados`}
      >
        <TouchableOpacity
          onPress={() => setShowLista((v) => !v)}
          style={styles.collapseBtn}
          activeOpacity={0.7}
        >
          <Text style={styles.collapseText}>
            {showLista ? "Ocultar lista" : "Ver lista y orden"}
          </Text>
          <IconButton
            icon={showLista ? "chevron-up" : "chevron-down"}
            size={18}
            style={{ margin: 0 }}
          />
        </TouchableOpacity>

        {showLista && (
          <>
            <Text style={styles.listHint}>
              Usá ▲▼ para el orden de salida. Activar pone el lote en pista.
            </Text>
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
                  style={[
                    styles.filterChip,
                    filter === f.key && styles.filterChipOn,
                  ]}
                  textStyle={filter === f.key ? styles.chipText : undefined}
                  showSelectedOverlay={false}
                >
                  {f.label}
                </Chip>
              ))}
            </View>

            {lotes.length === 0 && (
              <Text style={styles.emptyHint}>No hay lotes en este remate.</Text>
            )}
            {lotes.length > 0 && visible.length === 0 && (
              <Text style={styles.emptyHint}>
                Ningún lote con ese filtro/búsqueda.
              </Text>
            )}

            {visible.map((l) => renderLotRow(l, { showReorder: true }))}

            {remaining > 0 && (
              <Button
                mode="outlined"
                disabled={busy}
                style={{ marginTop: 8 }}
                onPress={() => setVisibleCount((n) => n + PAGE_SIZE)}
              >
                Ver más ({remaining})
              </Button>
            )}
          </>
        )}
      </Section>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    marginTop: 10,
  },
  blockLabel: {
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 0.8,
    textTransform: "uppercase",
    color: CattleColors.accent,
    marginBottom: 8,
  },
  section: {
    marginBottom: 10,
    padding: 12,
    borderRadius: 12,
    backgroundColor: "#F7F7F7",
    borderWidth: 1,
    borderColor: "#E0E0E0",
  },
  sectionPrimary: {
    backgroundColor: "#E8F5E9",
    borderColor: "#A5D6A7",
  },
  sectionMuted: {
    backgroundColor: "#FAFAFA",
  },
  sectionHead: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
    marginBottom: 10,
  },
  stepBadge: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: CattleColors.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  stepBadgePrimary: {
    backgroundColor: CattleColors.success,
  },
  stepBadgeText: {
    color: "#fff",
    fontWeight: "800",
    fontSize: 13,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: "700",
    color: CattleColors.primary,
  },
  sectionSub: {
    fontSize: 12,
    color: "#666",
    marginTop: 2,
  },
  nowBox: {
    gap: 4,
  },
  nowLabel: {
    fontSize: 12,
    fontWeight: "700",
    color: CattleColors.primary,
    marginBottom: 2,
  },
  emptyPista: {
    gap: 6,
  },
  emptyTitle: {
    fontWeight: "700",
    fontSize: 14,
    color: CattleColors.darkGray,
  },
  emptyHint: {
    fontSize: 12,
    color: "#666",
    marginBottom: 4,
  },
  primaryBtn: {
    marginTop: 6,
  },
  collapseBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  collapseText: {
    fontSize: 13,
    fontWeight: "600",
    color: CattleColors.secondary,
  },
  input: { marginTop: 8, marginBottom: 8, backgroundColor: "#fff" },
  listHint: {
    fontSize: 12,
    color: "#666",
    marginBottom: 8,
  },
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
    paddingVertical: 8,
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
  chipOn: { backgroundColor: "#047857" },
  chipOff: { backgroundColor: "#4B5563" },
  chipText: { color: "#FFFFFF", fontWeight: "700" },
  filterChipOn: { backgroundColor: "#1F7A54" },
  actions: { alignItems: "flex-end", gap: 2 },
});
