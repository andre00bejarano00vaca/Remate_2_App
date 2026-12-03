import React from "react";
import { View, Text, StyleSheet } from "react-native";
import { useVideoPlayer, VideoView } from "expo-video";
import LiveImageScreen from "../../../components/LiveImageScreen";
import LiveWebRtcScreen from "./LiveWebRtcScreen";
import { detectTransmisionKind } from "../utils/detectTransmisionKind";

function LiveHlsScreen({ uri }) {
  const player = useVideoPlayer(uri, (p) => {
    p.loop = true;
    p.muted = false;
    p.play();
  });

  return (
    <View style={styles.container}>
      <VideoView
        style={styles.video}
        player={player}
        allowsFullscreen
        nativeControls
        contentFit="cover"
      />
      <Text style={styles.liveBadge}>EN VIVO · HLS</Text>
    </View>
  );
}

/**
 * Elige el reproductor según la URL, sin romper el snapshot actual.
 * webrtc → WHEP | hls → expo-video | image → LiveImageScreen
 */
export default function LiveTransmision({ url }) {
  const kind = detectTransmisionKind(url);

  if (kind === "none") {
    return (
      <View style={styles.placeholder}>
        <Text style={styles.placeholderText}>Sin imagen en vivo configurada</Text>
      </View>
    );
  }

  if (kind === "webrtc") {
    return <LiveWebRtcScreen whepUrl={url} />;
  }

  if (kind === "hls") {
    return <LiveHlsScreen uri={String(url).trim()} />;
  }

  return <LiveImageScreen imageUri={url} />;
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
  video: {
    width: "100%",
    height: "100%",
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
