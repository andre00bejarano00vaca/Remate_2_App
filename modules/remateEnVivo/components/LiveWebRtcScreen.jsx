import React, { useCallback, useEffect, useRef, useState } from "react";
import { View, Text, StyleSheet, ActivityIndicator, Platform } from "react-native";
import { CattleColors } from "../../../styles/colors";
import { extractAuthFromUrl } from "../utils/detectTransmisionKind";

/**
 * Reproductor WHEP (WebRTC). Compatible con Flussonic y otros servidores WHEP.
 * Requiere development build (no Expo Go).
 */
export default function LiveWebRtcScreen({ whepUrl }) {
  const url = String(whepUrl || "").trim();
  const viewRef = useRef(null);
  const connectedUrlRef = useRef(null);
  const [status, setStatus] = useState("idle");
  const [error, setError] = useState(null);
  const [WhepClientView, setWhepClientView] = useState(null);
  const [viewReady, setViewReady] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const mod = await import("react-native-whip-whep");
        if (!cancelled) setWhepClientView(() => mod.WhepClientView);
      } catch (e) {
        if (!cancelled) {
          setError(
            "WebRTC no disponible en este build. Generá un development build con react-native-whip-whep."
          );
          setStatus("failed");
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const disconnectSafe = useCallback(async () => {
    const ref = viewRef.current;
    connectedUrlRef.current = null;
    if (ref?.disconnect) {
      try {
        await ref.disconnect();
      } catch {
        /* ignore */
      }
    }
  }, []);

  useEffect(() => {
    if (!url || !WhepClientView || !viewReady) return undefined;

    let alive = true;
    const authToken = extractAuthFromUrl(url);

    (async () => {
      try {
        if (connectedUrlRef.current && connectedUrlRef.current !== url) {
          await disconnectSafe();
        }
        if (!alive) return;

        setStatus("connecting");
        setError(null);
        const ref = viewRef.current;
        if (!ref?.createWhepClient || !ref?.connect) {
          throw new Error("Vista WHEP no lista");
        }

        await ref.createWhepClient({
          audioEnabled: true,
          videoEnabled: true,
        });
        if (!alive) return;

        await ref.connect({
          serverUrl: url,
          ...(authToken ? { authToken } : {}),
        });
        if (!alive) return;

        connectedUrlRef.current = url;
        setStatus("connected");
      } catch (e) {
        if (!alive) return;
        console.log("[WEBRTC] connect error:", e?.message || e);
        setError(e?.message || "No se pudo conectar al stream WebRTC");
        setStatus("failed");
      }
    })();

    return () => {
      alive = false;
      disconnectSafe();
    };
  }, [url, WhepClientView, viewReady, disconnectSafe]);

  if (!url) {
    return (
      <View style={styles.placeholder}>
        <Text style={styles.placeholderText}>Sin URL WebRTC configurada</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {WhepClientView ? (
        <WhepClientView
          ref={(r) => {
            viewRef.current = r;
            if (r && !viewReady) {
              // Native view montada: conectar en el siguiente tick
              setTimeout(() => setViewReady(true), 50);
            }
          }}
          style={styles.video}
          pipEnabled={false}
          autoStartPip={false}
        />
      ) : (
        <ActivityIndicator size="large" color={CattleColors.primary} />
      )}

      {(status === "connecting" || status === "idle") && !error && (
        <ActivityIndicator style={styles.loader} size="large" color="#fff" />
      )}

      {error ? (
        <View style={styles.errorBox}>
          <Text style={styles.errorText}>{error}</Text>
        </View>
      ) : null}

      <Text style={styles.liveBadge}>
        {Platform.OS === "web" ? "EN VIVO" : "EN VIVO · WebRTC"}
      </Text>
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
    alignItems: "center",
    justifyContent: "center",
  },
  video: {
    width: "100%",
    height: "100%",
  },
  loader: {
    position: "absolute",
    zIndex: 2,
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
    zIndex: 3,
  },
  errorBox: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(0,0,0,0.75)",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 16,
    zIndex: 2,
  },
  errorText: {
    color: "#fff",
    textAlign: "center",
    fontSize: 13,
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
