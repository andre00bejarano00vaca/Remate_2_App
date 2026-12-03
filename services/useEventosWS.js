import { useEffect, useRef } from "react";
import { wsBaseUrl } from "../config/env";

export default function useEventosWS(idRemate, onMessage) {
  const onMessageRef = useRef(onMessage);
  onMessageRef.current = onMessage;

  useEffect(() => {
    if (!idRemate) return;

    const socket = new WebSocket(`${wsBaseUrl}/ws/eventos/${idRemate}`);

    socket.onmessage = (event) => {
      onMessageRef.current?.(event.data);
    };

    // No usar console.error: LogBox lo muestra como overlay rojo en cada corte de red.
    socket.onerror = (err) => console.log("[EVENTOS WS] error:", err?.message || err);

    return () => socket.close();
  }, [idRemate]);
}
