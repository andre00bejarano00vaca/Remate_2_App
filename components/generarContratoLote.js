import * as Print from "expo-print";
import * as FileSystem from "expo-file-system/legacy";
import * as Sharing from "expo-sharing";

const escapeHtml = (value) =>
  String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

const texto = (value) => {
  if (value == null) return "";
  return escapeHtml(String(value).trim());
};

const monto = (value) => {
  if (value == null || Number.isNaN(Number(value))) return "";
  return Number(value).toLocaleString("es-BO", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
};

const fechaLarga = (fecha) => {
  if (!fecha) return "";
  const date = new Date(fecha);
  if (Number.isNaN(date.getTime())) return String(fecha);
  return date.toLocaleDateString("es-BO", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
};

const formatearFechaCorta = (fecha) => {
  if (!fecha) return "";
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

const CLAUSULAS = [
  "Confirmo la Oferta de compra de o los animales antes descritos y cuyos datos constan en este contrato de venta, que tiene carácter irrevocable e irretractable y me declaro fiel depositario de los mismos, hasta el pago total al precio estipulado en el presente contrato. Para efecto de los riesgos de custodia del ganado en las 24 horas siguientes de la subasta.",
  "Los animales descritos en el presente Contrato quedan en depósito del comprador, bajo su exclusiva cuenta y riesgo desde el momento en que es beneficiado con la adjudicación es decir, una vez bajado el martillo.",
  "Conforme los Reglamentos del Remate, el comprador y/o adjudicatario, por intermedio del presente contrato, reafirma su obligación de pagar el total de la suma comprendida al contado en un plazo de 24 horas.",
  "El comprador declara su conformidad con el pago de la comisión en favor de ASOGEP, que alcanza al 3% (Tres por ciento) sobre el precio de venta.",
  "Para los efectos del riesgo de la custodia el ganado en las 24 horas siguientes a la subasta, el comprador se hace responsable de la totalidad de los riesgos y daños que puedan sucederse debido a cualquier causa, salvo aquellos que sean imputables a la culpa o dolo del vendedor. Por tanto, en aquellos acontecimientos que no exista al menos culpa del vendedor, como las catástrofes naturales y otros, los eventuales daños son de cuenta y riesgo del comprador y no le será resarcidos. Tampoco el subastador se hace responsable de las enfermedades que no les sean imputables por dolo o culpa.",
  "El arreglo de cuentas o cancelación deberá ser realizada hasta 48 horas después del remate.",
  "El incumplimiento del presente contrato dará lugar a las acciones civiles y penales correspondientes, siendo este documento prueba preconstituida por la vía coactiva. De igual manera, cualquier gravamen que pretenda instruir el comprador sin haberse perfeccionado la compra-venta, se adecuará a las previsiones del Código Penal.",
  "El subastador actúa en calidad de mandatario del propietario del ganado subastado, siendo depositario del valor de la venta.",
  "En prueba y señal de aceptación y conformidad, es suscrito el presente por ambas partes.",
];

/** Contrato de venta FEGASARAM, A4. Recibe el JSON de /api/contratos. */
export async function generarContratoLote(contrato) {
  if (!contrato?.lote || !contrato?.comprador) {
    throw new Error("No hay datos del contrato para este lote");
  }

  const lote = contrato.lote;
  const comprador = contrato.comprador;
  const numLote = lote.numLote || String(lote.id ?? "");
  const cantidad = lote.cantidad ?? lote.cantidadTexto ?? "";
  const unidad = lote.unidad || "Bs";
  const remateNombre = contrato.remateNombre || "Remate";

  const html = `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="utf-8" />
  <title>Contrato de venta FEGASARAM lote ${escapeHtml(numLote)}</title>
  <style>
    @page { size: A4; margin: 10mm; }
    * { box-sizing: border-box; }
    body { font-family: Arial, Helvetica, sans-serif; color: #000; margin: 0; font-size: 10.5px; }
    .sheet { border: 1.5pt solid #000; padding: 10px 12px 14px; }
    h1 { font-size: 15px; margin: 0; text-align: center; }
    .sub { text-align: center; font-weight: bold; margin: 2px 0 0; font-size: 11px; }
    .moneda { text-align: center; margin: 1px 0 6px; font-size: 10px; }
    table { width: 100%; border-collapse: collapse; }
    th, td { border: 1px solid #000; padding: 3px 4px; text-align: center; }
    th { font-size: 9px; }
    .intro { margin: 8px 0; font-weight: bold; text-align: center; }
    ol { margin: 0; padding-left: 18px; }
    li { margin: 0 0 5px; text-align: justify; }
    .cliente { margin-top: 8px; border-top: 1px solid #000; padding-top: 6px; }
    .cliente h2 { text-align: center; font-size: 12px; margin: 0 0 6px; }
    .firma { margin-top: 28px; text-align: center; }
    .linea { border-top: 1px dotted #000; width: 220px; margin: 28px auto 2px; }
  </style>
</head>
<body>
  <div class="sheet">
    <h1>CONTRATO DE VENTA FEGASARAM</h1>
    <p class="sub">FERIA GANADERA DE SAN RAMON - FEGASARAM</p>
    <p class="moneda">(Expresado en Bolivianos)</p>
    <table>
      <tr>
        <th>LOTE</th><th>CANTIDAD</th><th>CATEGORIA</th><th>PESO</th><th>PESO PROMEDIO</th>
        <th>KG/Bs.</th><th>Total Bs.</th>
      </tr>
      <tr>
        <td>${texto(numLote)}</td>
        <td>${texto(cantidad)}</td>
        <td>${texto(lote.categoria)}</td>
        <td>${monto(lote.pesoTotal)}</td>
        <td>${monto(lote.pesoPromedio)}</td>
        <td>${escapeHtml(unidad)} ${monto(contrato.precioUnitario)}</td>
        <td>${monto(contrato.total)}</td>
      </tr>
      <tr>
        <th>EDAD</th><th>RAZA</th><th colspan="3">OBSERVACIONES</th>
        <th>COMISIÓN</th><td>${monto(contrato.comision)}</td>
      </tr>
      <tr>
        <td>${texto(lote.edad)}</td>
        <td>${texto(lote.raza)}</td>
        <td colspan="3">${texto(lote.observaciones)}</td>
        <th>TOTAL Bs.</th><td><strong>${monto(contrato.totalPagar)}</strong></td>
      </tr>
    </table>
    <p class="intro">La presente venta esta sujeta a las regulaciones establecidas en el reglamento de Remate y además a las siguientes condiciones especiales:</p>
    <ol>${CLAUSULAS.map((t) => `<li>${escapeHtml(t)}</li>`).join("")}</ol>
    <p><strong>${texto(contrato.municipio) || "MUNICIPIO"}</strong> &nbsp; ${escapeHtml(fechaLarga(contrato.fecha))}</p>
    <div class="cliente">
      <h2>DATOS DEL CLIENTE</h2>
      <p><strong>NOMBRE Y APELLIDO:</strong> ${texto(comprador.nombre)} &nbsp; <strong>CI:</strong> ${texto(comprador.ci)}</p>
      <p><strong>DIRECCION:</strong> ${texto(comprador.direccion)} &nbsp; <strong>TELEFONO:</strong> ${texto(comprador.telefono)}</p>
      <p><strong>CIUDAD:</strong> ${texto(comprador.ciudad)}</p>
      <div class="firma"><div class="linea"></div>FIRMA<br />CI: ${texto(comprador.ci)}</div>
    </div>
  </div>
</body>
</html>`;

  const fechaArchivo = formatearFechaCorta(contrato.fecha || new Date().toISOString());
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
