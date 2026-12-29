import React, { useState, useEffect } from "react";
import { View, Text, Alert, StyleSheet } from "react-native";
import { Modal, Button, TextInput } from "react-native-paper";
import { apiBaseUrl } from "../config/env";
import { authFetch } from "../services/authSession";

export default function BidCorrectionModal({
  visible,
  onDismiss,
  onCorrect,
  id,
  remateId: remateIdProp,
  loteId: loteIdProp,
  initialValue,
}) {
  const [newValue, setNewValue] = useState("");

  useEffect(() => {
    if (!visible) {
      setNewValue("");
      return;
    }
    if (initialValue != null && initialValue !== "") {
      setNewValue(String(initialValue));
    }
  }, [visible, initialValue]);

  const handleSubmit = async () => {
    try {
      const remateFromStorage = await AsyncStorage.getItem("remate");
      const loteFromStorage = await AsyncStorage.getItem("Lote");

      const remateId = remateIdProp != null ? String(remateIdProp) : remateFromStorage;
      const loteId = loteIdProp != null ? String(loteIdProp) : loteFromStorage;

      if (!id) {
        Alert.alert("Error", "No se pudo identificar la puja");
        return;
      }

      if (!remateId || !loteId) {
        Alert.alert(
          "Error",
          "No se pudo obtener el prelance o el lote de esta puja. Abrí un prelance/lote o elegí otra puja."
        );
        return;
      }

      const normalizado = String(newValue).trim().replace(",", ".");
      const numericValue = Number(normalizado);

      if (!newValue || isNaN(numericValue) || numericValue <= 0) {
        Alert.alert(
          "Error",
          "Ingrese un valor numérico válido"
        );
        return;
      }

      const response = await authFetch(
        `${apiBaseUrl}/contador/corregir/pujaid/${id}/remateid/${remateId}/loteid/${loteId}`,
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ nuevoValor: Math.round(numericValue * 100) / 100 }),
        }
      );
      if (!response.ok) {
        let message = "Ocurrió un error al corregir la puja";
        try {
          const data = await response.json();
          message = data?.error || data?.message || message;
        } catch {
          /* el cuerpo no era JSON */
        }
        throw new Error(message);
      }

      onCorrect?.();
      onDismiss();

    } catch (error) {
      console.error("Error al corregir la puja:", error);
      const msg = error?.message || "Ocurrió un error al corregir la puja";
      Alert.alert("Error", typeof msg === "string" ? msg : "Ocurrió un error al corregir la puja");
    }
  };

  return (
    <Modal
      visible={visible}
      onDismiss={onDismiss}
      contentContainerStyle={styles.container}
      dismissable={true}
    >
      <Text style={styles.title}>
        Corregir puja del lote
      </Text>

      <TextInput
        mode="outlined"
        label="Nuevo valor de la puja"
        keyboardType="decimal-pad"
        value={newValue}
        onChangeText={setNewValue}
        style={styles.input}
      />

      <Button
        mode="contained"
        onPress={handleSubmit}
      >
        Guardar corrección
      </Button>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: "white",
    padding: 20,
    margin: 20,
    borderRadius: 10,
  },
  title: {
    fontSize: 18,
    marginBottom: 12,
    fontWeight: "bold",
  },
  input: {
    marginBottom: 16,
  },
});
