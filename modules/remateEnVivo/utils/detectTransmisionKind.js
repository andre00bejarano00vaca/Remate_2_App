/**
 * Detecta el tipo de señal a partir de la URL de transmisión.
 * - webrtc: endpoint WHEP (Flussonic / MediaMTX / Cloudflare, etc.)
 * - hls: lista .m3u8
 * - image: snapshot JPEG/PNG (comportamiento actual)
 */
export function detectTransmisionKind(rawUrl) {
  const url = String(rawUrl || "").trim();
  if (!url) return "none";

  const lower = url.toLowerCase();
  if (
    lower.includes("/whep") ||
    lower.includes("whep/") ||
    lower.includes("whep?") ||
    lower.startsWith("whep:") ||
    lower.includes("application/sdp") ||
    /(^|[?&])protocol=webrtc\b/.test(lower)
  ) {
    return "webrtc";
  }

  if (lower.includes(".m3u8") || lower.includes("/hls/") || lower.includes("format=m3u8")) {
    return "hls";
  }

  return "image";
}

/** Extrae token opcional de la URL (?token= / ?access_token= / ?auth=). */
export function extractAuthFromUrl(rawUrl) {
  try {
    const u = new URL(String(rawUrl || "").trim());
    return (
      u.searchParams.get("token") ||
      u.searchParams.get("access_token") ||
      u.searchParams.get("auth") ||
      u.searchParams.get("authToken") ||
      null
    );
  } catch {
    return null;
  }
}
