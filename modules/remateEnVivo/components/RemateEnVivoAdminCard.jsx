import React, { useEffect, useState } from "react";
import { View, StyleSheet, Alert } from "react-native";
import { Text, Button, TextInput, Chip } from "react-native-paper";
import { CattleColors } from "../../../styles/colors";
import {
  finalizarLote,
  getLotesDeRemate,
  isLoteFinalizado,
  reactivarLote,
  setLoteActual,
  setUrlTransmision,
} from "../services/remateEnVivoApi";

/**
 * Controles de remate en vivo dentro del panel admin (no reemplaza prelance).
 */
export default function RemateEnVivoAdminCard({ remate, onUpdated }) {
  const [lotes, setLotes] = useState([]);
  const [url, setUrl] = useState(remate?.urlTransmision || "");
  const [busy, setBusy] = useState(false);

  const loadLotes = async () => {
    try {
      const list = await getLotesDeRemate(remate.id);
      setLotes(list);
    } catch (e) {
      console.log("[EN_VIVO admin] lotes:", e?.message || e);
    }
  };

  useEffect(() => {
    setUrl(remate?.urlTransmision || "");
    loadLotes();
  }, [remate?.id, remate?.urlTransmision, remate?.loteActualId]);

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

  return (
    <View style={styles.box}>
      <Text style={styles.title}>Remate en vivo</Text>
      <Text style={styles.hint}>
        Una transmisión para todo el remate. Activá el lote que está en pantalla.
      </Text>

      <TextInput
        label="URL transmisión"
        value={url}
        onChangeText={setUrl}
        style={styles.input}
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

      <Text style={styles.sub}>Lotes</Text>
      {lotes.length === 0 && (
        <Text style={styles.hint}>No hay lotes en este remate.</Text>
      )}
      {lotes.map((l) => {
        const activo = Number(remate.loteActualId) === Number(l.id);
        const cerrado = isLoteFinalizado(l);
        return (
          <View key={l.id} style={styles.lotRow}>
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
      })}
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
  sub: { fontWeight: "600", marginBottom: 6 },
  lotRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingVertical: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: "#ddd",
  },
  lotName: { fontWeight: "600" },
  chips: { flexDirection: "row", gap: 6, marginTop: 4 },
  chipOn: { backgroundColor: "#C8E6C9" },
  chipOff: { backgroundColor: "#FFCDD2" },
  actions: { alignItems: "flex-end", gap: 2 },
});
