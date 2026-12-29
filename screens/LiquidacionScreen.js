import React, { useCallback, useState } from "react";
import {
  View,
  ScrollView,
  StyleSheet,
  ActivityIndicator,
  TouchableOpacity,
} from "react-native";
import { Text } from "react-native-paper";
import { useFocusEffect } from "@react-navigation/native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import AppHeader from "../components/AppHeader";
import SideMenu from "../components/SideMenu";
import { apiClientGet } from "../services/liquidacionService";
import { puedeVerLiquidacion } from "../utils/roles";
import { CattleColors } from "../styles/colors";

function bs(valor) {
  if (valor == null || !Number.isFinite(Number(valor))) return "—";
  return `${Number(valor).toLocaleString("es-BO", { maximumFractionDigits: 2 })} Bs`;
}

export default function LiquidacionScreen({ navigation }) {
  const [menuVisible, setMenuVisible] = useState(false);
  const [permitido, setPermitido] = useState(null);
  const [remates, setRemates] = useState([]);
  const [remateId, setRemateId] = useState(null);
  const [liquidacion, setLiquidacion] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const cargar = useCallback(async (idElegido) => {
    setLoading(true);
    setError("");
    try {
      const rolName = await AsyncStorage.getItem("rolName");
      if (!puedeVerLiquidacion(rolName)) {
        setPermitido(false);
        setRemates([]);
        setLiquidacion(null);
        return;
      }
      setPermitido(true);
      const lista = await apiClientGet("/liquidacion/remates");
      const rematesLista = Array.isArray(lista) ? lista : [];
      setRemates(rematesLista);
      const id = idElegido ?? rematesLista[0]?.id ?? null;
      setRemateId(id);
      if (id == null) {
        setLiquidacion(null);
        return;
      }
      setLiquidacion(await apiClientGet(`/liquidacion/${id}`));
    } catch (e) {
      setError(e?.response?.data?.error || "No se pudo cargar la liquidación");
      setLiquidacion(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      cargar(null);
    }, [cargar])
  );

  return (
    <View style={styles.container}>
      <AppHeader title="Liquidación" onMenu={() => setMenuVisible(true)} />
      <SideMenu
        visible={menuVisible}
        onClose={() => setMenuVisible(false)}
        navigation={navigation}
      />
      <ScrollView contentContainerStyle={styles.content}>
        {permitido === false ? (
          <Text style={styles.error}>La liquidación es solo para el dueño y el administrador de cabaña.</Text>
        ) : null}
        {error ? <Text style={styles.error}>{error}</Text> : null}
        {loading ? <ActivityIndicator color={CattleColors.primary} /> : null}
        {permitido && !loading ? (
          <>
            <Text style={styles.ayuda}>
              Lotes vendidos de tu cabaña. El total descuenta la comisión de venta o la de defensa.
            </Text>
            <View style={styles.remates}>
              {remates.map((remate) => (
                <TouchableOpacity
                  key={remate.id}
                  style={[styles.chip, remateId === remate.id && styles.chipActivo]}
                  onPress={() => cargar(remate.id)}
                >
                  <Text style={[styles.chipTexto, remateId === remate.id && styles.chipTextoActivo]}>
                    {remate.nombre || `Remate ${remate.id}`}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
            {(liquidacion?.filas ?? []).map((fila) => (
              <View key={fila.loteId} style={styles.card}>
                <Text style={styles.lote}>
                  Lote {fila.numLote}
                  {fila.nombreLote ? ` — ${fila.nombreLote}` : ""}
                </Text>
                <Text style={styles.meta}>{fila.cabanaNombre || "Cabaña"}</Text>
                <Text style={styles.linea}>Monto: {bs(fila.monto)}</Text>
                <Text style={styles.linea}>
                  {fila.defensa ? "Defensa" : "Venta"}
                </Text>
                <Text style={styles.linea}>
                  Comisión por venta: {fila.comisionVentaPct != null ? `${fila.comisionVentaPct} % · ` : ""}
                  {bs(fila.comisionVenta)}
                </Text>
                <Text style={styles.linea}>
                  Comisión por defensa: {fila.comisionDefensaPct != null ? `${fila.comisionDefensaPct} % · ` : ""}
                  {bs(fila.comisionDefensa)}
                </Text>
                <Text style={styles.neto}>Total a cobrar: {bs(fila.neto)}</Text>
              </View>
            ))}
            {liquidacion && (liquidacion.filas ?? []).length === 0 ? (
              <Text style={styles.ayuda}>Este remate todavía no tiene lotes vendidos de tu cabaña.</Text>
            ) : null}
            {liquidacion && (liquidacion.filas ?? []).length > 0 ? (
              <View style={styles.totales}>
                <Text style={styles.linea}>Comisión por venta: {bs(liquidacion.totalComisionVenta)}</Text>
                <Text style={styles.linea}>Comisión por defensa: {bs(liquidacion.totalComisionDefensa)}</Text>
                <Text style={styles.neto}>Total a cobrar: {bs(liquidacion.totalNeto)}</Text>
              </View>
            ) : null}
          </>
        ) : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#f4f7f5" },
  content: { padding: 16, paddingBottom: 40 },
  ayuda: { color: "#3d4f46", marginBottom: 12, lineHeight: 20 },
  error: { color: "#9b2c2c", marginBottom: 12 },
  remates: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 12 },
  chip: {
    borderWidth: 1,
    borderColor: CattleColors.primary,
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  chipActivo: { backgroundColor: CattleColors.primary },
  chipTexto: { color: CattleColors.primary },
  chipTextoActivo: { color: "#fff" },
  card: {
    backgroundColor: "#fff",
    borderRadius: 12,
    padding: 14,
    marginBottom: 10,
  },
  lote: { fontWeight: "700", color: "#16382b", marginBottom: 4 },
  meta: { color: "#5c6f66", marginBottom: 6 },
  linea: { color: "#24352d", marginBottom: 2 },
  neto: { color: "#16382b", fontWeight: "700", marginTop: 4 },
  totales: {
    backgroundColor: "#fff",
    borderRadius: 12,
    padding: 14,
    marginTop: 4,
  },
});
