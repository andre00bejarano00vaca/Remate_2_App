import React, { useEffect, useState } from "react";
import { View, Image, StyleSheet, Text, ActivityIndicator } from "react-native";
import { CattleColors } from "../styles/colors";

const REFRESH_MS = 2000;

/**
 * Muestra una imagen en vivo (URL de cámara / snapshot).
 * El campo lote.video se usa como URL de la imagen.
 */
export default function LiveImageScreen({ imageUri }) {
  const base = String(imageUri || "").trim();
  const [tick, setTick] = useState(0);
  const [loading, setLoading] = useState(Boolean(base));
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!base) return undefined;
    setFailed(false);
    setLoading(true);
    const id = setInterval(() => setTick((t) => t + 1), REFRESH_MS);
    return () => clearInterval(id);
  }, [base]);

  if (!base) {
    return (
      <View style={styles.placeholder}>
        <Text style={styles.placeholderText}>Sin imagen en vivo configurada</Text>
      </View>
    );
  }

  const uri = `${base}${base.includes("?") ? "&" : "?"}t=${tick}`;

  return (
    <View style={styles.container}>
      {loading && !failed && (
        <ActivityIndicator
          style={styles.loader}
          size="large"
          color={CattleColors.primary}
        />
      )}
      {failed ? (
        <View style={styles.placeholder}>
          <Text style={styles.placeholderText}>No se pudo cargar la imagen en vivo</Text>
        </View>
      ) : (
        <Image
          source={{ uri }}
          style={styles.image}
          resizeMode="cover"
          onLoadStart={() => setLoading(true)}
          onLoad={() => {
            setLoading(false);
            setFailed(false);
          }}
          onError={() => {
            setLoading(false);
            setFailed(true);
          }}
        />
      )}
      <Text style={styles.liveBadge}>EN VIVO</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: "100%",
    height: 220,
    marginVertical: 16,
    backgroundColor: "#111",
    borderRadius: 8,
    overflow: "hidden",
    position: "relative",
  },
  image: {
    width: "100%",
    height: "100%",
  },
  loader: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 1,
  },
  liveBadge: {
    position: "absolute",
    top: 10,
    left: 10,
    backgroundColor: "#C62828",
    color: "#fff",
    fontSize: 11,
    fontWeight: "700",
    paddingHorizontal: 8,
    paddingVertical: 3,
    overflow: "hidden",
    borderRadius: 4,
  },
  placeholder: {
    height: 220,
    marginVertical: 16,
    backgroundColor: "#1a1a1a",
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 16,
  },
  placeholderText: {
    color: "#bbb",
    textAlign: "center",
    fontSize: 14,
  },
});
