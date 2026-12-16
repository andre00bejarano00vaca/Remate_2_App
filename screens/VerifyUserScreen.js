// screens/VerifyUserScreen.js
import React, { useEffect, useState } from "react";
import { View, ActivityIndicator, Alert } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { apiBaseUrl } from "../config/env";
import { setupPushForUser } from "../services/pushNotifications";
import { authFetch, endSession, refreshSession } from "../services/authSession";

/**
 * Solo restaura sesión si hay JWT válido.
 * Sin token → Login (evita entrar a Remates por el atajo /auth/verificar sin JWT).
 */
export default function VerifyUserScreen({ navigation }) {
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const verifyUser = async () => {
      try {
        let token = await AsyncStorage.getItem("authToken");
        if (!token) {
          const renewed = await refreshSession();
          if (!renewed) {
            await endSession();
            navigation.replace("Login");
            return;
          }
          token = await AsyncStorage.getItem("authToken");
        }

        const response = await authFetch(`${apiBaseUrl}/api/usuarios/me`, {
          method: "GET",
        });

        if (response.status === 401) {
          await endSession();
          navigation.replace("Login");
          return;
        }

        if (!response.ok) {
          navigation.replace("Login");
          return;
        }

        const data = await response.json();
        if (data.confirmed) {
          const userId =
            data.userId ?? data.id ?? (await AsyncStorage.getItem("userId"));
          if (userId != null) {
            await AsyncStorage.setItem("userId", String(userId));
          }
          setupPushForUser(userId).catch((err) =>
            console.log("[PUSH] post-verify:", err?.message || err)
          );
          navigation.replace("RematesList");
          return;
        }

        // Token sin aprobación: limpiar y pedir login cuando lo aprueben
        await endSession();
        Alert.alert(
          "Aprobación requerida",
          "Tu cuenta debe ser aprobada por un administrador antes de ingresar. Cuando te aprueben, inicia sesión con tus datos."
        );
        navigation.replace("Login");
      } catch (error) {
        console.error("Error verificando usuario:", error);
        Alert.alert("Error", "No se pudo verificar al usuario");
        navigation.replace("Login");
      } finally {
        setLoading(false);
      }
    };

    verifyUser();
  }, [navigation]);

  return (
    <View style={{ flex: 1, justifyContent: "center", alignItems: "center" }}>
      <ActivityIndicator size="large" color="#000" />
    </View>
  );
}
