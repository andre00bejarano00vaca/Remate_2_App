import * as Print from "expo-print";
import * as FileSystem from "expo-file-system/legacy";
import * as Sharing from "expo-sharing";
import { formulaTotalDesdePuja, totalDesdeContador } from "../utils/modoVenta";

const escapeHtml = (value) =>
  String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

const formatearFecha = (fecha) => {
  if (!fecha) return "—";
  const date = new Date(fecha);
  if (!Number.isNaN(date.getTime())) {
    return date.toLocaleString("es-BO", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false,
    });
  }
  const [dia, hora] = String(fecha).split("T");
  if (!dia) return String(fecha);
  const [y, m, d] = dia.split("-");
  const horaCorta = (hora || "").slice(0, 8);
  return horaCorta ? `${d}/${m}/${y} ${horaCorta}` : `${d}/${m}/${y}`;
};

const formatearFechaCorta = (fecha) => {
  if (!fecha) return "—";
  const raw = String(fecha);
  const dia = raw.includes("T") ? raw.split("T")[0] : raw.slice(0, 10);
  const [y, m, d] = dia.split("-");
  if (y && m && d) return `${d}-${m}-${y}`;
  return dia;
};

const safeFilePart = (value) =>
  String(value || "")
    .trim()
    .replace(/[^\w\-áéíóúÁÉÍÓÚñÑ]+/g, "_")
    .replace(/_+/g, "_")
    .slice(0, 40) || "X";

/**
 * Contrato por lote (A4, Arial 11).
 * El monto es el total en Bs (al peso y por bulto se calculan).
 * El texto legal se reemplaza cuando la empresa entregue el borrador definitivo.
 */
export async function generarContratoLote(pujaGanadora) {
  if (!pujaGanadora?.lote) {
    throw new Error("No hay datos del lote para el contrato");
  }
  if (!pujaGanadora?.usuario) {
    throw new Error("No hay ganador registrado para este lote");
  }

  const remate = pujaGanadora.lote.remate || {};
  const lote = pujaGanadora.lote;
  const usuario = pujaGanadora.usuario;
  const cabanaVendedor = lote.cabana || remate.cabana || {};

  const remateNombre = remate.nombre || "Remate";
  const remateFecha = formatearFechaCorta(remate.fecha);
  const numLote =
    lote.numLote != null && String(lote.numLote).trim() !== ""
      ? String(lote.numLote)
      : String(lote.id);
  const loteNombre = lote.nombre || "Sin nombre";
  const raza = lote.raza || "—";
  const ganadorNombre = usuario.nombre || "—";
  const ganadorCi = usuario.ci != null ? String(usuario.ci) : "—";
  const ganadorTel = usuario.celular != null ? String(usuario.celular) : "—";
  const contador = Number(pujaGanadora.monto);
  const total = totalDesdeContador(contador, lote);
  const montoMostrar = total != null ? total : contador;
  const montoTxt = Number.isFinite(montoMostrar)
    ? montoMostrar.toLocaleString("es-BO", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      })
    : "—";
  const formula = formulaTotalDesdePuja(contador, lote);
  const detallePuja =
    formula && total != null && total !== contador
      ? `<p class="dato"><span class="label">Detalle de la puja:</span> ${escapeHtml(formula)}</p>`
      : "";
  const fechaPuja = formatearFecha(pujaGanadora.fecha);
  const vendedorNombre = cabanaVendedor.nombre || "—";
  const vendedorTel =
    cabanaVendedor.telefono != null ? String(cabanaVendedor.telefono) : "—";

  const html = `
<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="utf-8" />
  <title>Contrato ${escapeHtml(remateNombre)} Lote ${escapeHtml(numLote)}</title>
  <style>
    @page { size: A4; margin: 12mm; }
    * { box-sizing: border-box; }
    html, body { background: #fff; }
    body {
      font-family: Arial, Helvetica, sans-serif;
      font-size: 11pt;
      color: #000;
      line-height: 1.35;
      margin: 0;
      padding: 0;
    }
    .sheet {
      border: 1.5pt solid #000;
      padding: 14pt 16pt;
    }
    h1 {
      text-align: center;
      font-size: 13pt;
      margin: 0 0 10pt;
      text-transform: uppercase;
      letter-spacing: 0.5pt;
    }
    h2 {
      font-size: 11pt;
      margin: 12pt 0 6pt;
      border-bottom: 0.5pt solid #000;
      padding-bottom: 2pt;
    }
    p { margin: 0 0 6pt; text-align: justify; }
    .meta { margin-bottom: 8pt; }
    .meta p { margin: 0 0 3pt; }
    .dato { margin: 0 0 2pt; }
    .label { font-weight: bold; }
    .clausula { margin-bottom: 7pt; }
    .firmas {
      margin-top: 22pt;
      display: table;
      width: 100%;
    }
    .firma {
      display: table-cell;
      width: 50%;
      text-align: center;
      vertical-align: bottom;
      padding: 0 8pt;
      height: 70pt;
    }
    .firma-linea {
      border-top: 0.75pt solid #000;
      margin-top: 48pt;
      padding-top: 4pt;
      font-size: 10pt;
    }
    .nota {
      margin-top: 14pt;
      font-size: 9pt;
      color: #333;
      font-style: italic;
    }
  </style>
</head>
<body>
  <div class="sheet">
    <h1>Contrato de compraventa de ganado</h1>

    <div class="meta">
      <p class="dato"><span class="label">Remate:</span> ${escapeHtml(remateNombre)}</p>
      <p class="dato"><span class="label">Fecha del remate:</span> ${escapeHtml(remateFecha)}</p>
      <p class="dato"><span class="label">Lote N°:</span> ${escapeHtml(numLote)} — ${escapeHtml(loteNombre)}</p>
      <p class="dato"><span class="label">Raza:</span> ${escapeHtml(raza)}</p>
      <p class="dato"><span class="label">Monto de la compra:</span> ${escapeHtml(montoTxt)} Bs</p>
      ${detallePuja}
      <p class="dato"><span class="label">Fecha/hora de la puja ganadora:</span> ${escapeHtml(fechaPuja)}</p>
    </div>

    <h2>1. Comprador / ganador de la puja</h2>
    <p class="dato"><span class="label">Nombre / razón social:</span> ${escapeHtml(ganadorNombre)}</p>
    <p class="dato"><span class="label">CI / NIT:</span> ${escapeHtml(ganadorCi)}</p>
    <p class="dato"><span class="label">Teléfono:</span> ${escapeHtml(ganadorTel)}</p>

    <h2>2. Vendedor / cabaña</h2>
    <p class="dato"><span class="label">Cabaña:</span> ${escapeHtml(vendedorNombre)}</p>
    <p class="dato"><span class="label">Teléfono:</span> ${escapeHtml(vendedorTel)}</p>

    <h2>3. Cláusulas</h2>
    <p class="clausula"><span class="label">Primera.</span> El comprador adjudicatario de la puja se obliga a adquirir el lote descrito en el presente documento por el monto indicado, conforme a las condiciones del remate.</p>
    <p class="clausula"><span class="label">Segunda.</span> El pago se realizará en la forma y plazos que indiquen las condiciones del remate y/o las partes, debiendo el comprador presentar la documentación de identificación requerida.</p>
    <p class="clausula"><span class="label">Tercera.</span> El retiro del ganado se efectuará en el lugar, día y hora que determine la organización del remate, bajo responsabilidad del comprador una vez efectuada la entrega.</p>
    <p class="clausula"><span class="label">Cuarta.</span> Las partes declaran conocer y aceptar las reglas del remate. Cualquier controversia se resolverá conforme a la legislación boliviana aplicable.</p>
    <p class="nota">Texto legal base. Se reemplazará por el borrador definitivo que entregue la empresa.</p>

    <h2>4. Firmas</h2>
    <div class="firmas">
      <div class="firma"><div class="firma-linea">Comprador</div></div>
      <div class="firma"><div class="firma-linea">Vendedor / Cabaña</div></div>
    </div>
    <div class="firmas">
      <div class="firma"><div class="firma-linea">Notario</div></div>
      <div class="firma"><div class="firma-linea">Testigo</div></div>
    </div>
  </div>
</body>
</html>
`;

  const fechaArchivo = formatearFechaCorta(pujaGanadora.fecha || remate.fecha || new Date().toISOString());
  const fileName = `Contrato_${safeFilePart(remateNombre)}_nro${safeFilePart(numLote)}_${safeFilePart(fechaArchivo)}.pdf`;

  const { base64 } = await Print.printToFileAsync({
    html,
    base64: true,
    width: 595,
    height: 842,
  });
  if (!base64) {
    throw new Error("No se pudo generar el PDF del contrato");
  }

  const localUri = `${FileSystem.cacheDirectory}${fileName}`;
  await FileSystem.writeAsStringAsync(localUri, base64, {
    encoding: FileSystem.EncodingType.Base64,
  });

  const canShare = await Sharing.isAvailableAsync();
  if (canShare) {
    await Sharing.shareAsync(localUri, {
      mimeType: "application/pdf",
      dialogTitle: "Contrato del lote",
      UTI: "com.adobe.pdf",
    });
  } else {
    await Print.printAsync({ html });
  }

  return localUri;
}
