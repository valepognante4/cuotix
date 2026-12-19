/**
 * Fetch real a dolarapi + bluelytics + parseo con el dominio de la app.
 * Ejecutar: npx tsx scripts/verificar-dolarapi-real.ts
 */
import assert from "node:assert/strict";
import {
  URL_BLUELYTICS,
  URL_DOLAR,
  cotizacionEfectiva,
  parsearRespuestaBluelytics,
  parsearRespuestaDolar,
  preferenciasValidas,
  totalesVista,
  type PreferenciasCotizacion,
} from "../src/domain/cotizacion";

async function fetchJson(url: string): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const respuesta = await fetch(url, { signal: controller.signal });
    console.log("HTTP", respuesta.status, url);
    assert.ok(respuesta.ok, `HTTP no OK: ${respuesta.status}`);
    const texto = await respuesta.text();
    console.log("Body:", texto);
    return JSON.parse(texto) as unknown;
  } finally {
    clearTimeout(timer);
  }
}

async function main() {
  const urlOficial = URL_DOLAR("oficial");
  console.log("--- dolarapi ---");
  const jsonDolar = await fetchJson(urlOficial);
  const parseadoDolar = parsearRespuestaDolar(jsonDolar, "oficial");
  console.log("parsearRespuestaDolar →", parseadoDolar);
  assert.ok(parseadoDolar);
  assert.ok(parseadoDolar.venta > 0);

  console.log("--- bluelytics ---");
  const jsonBlue = await fetchJson(URL_BLUELYTICS);
  const parseadoBlue = parsearRespuestaBluelytics(jsonBlue, "oficial");
  const parseadoBlueBlue = parsearRespuestaBluelytics(jsonBlue, "blue");
  console.log("bluelytics oficial →", parseadoBlue);
  console.log("bluelytics blue →", parseadoBlueBlue);
  assert.ok(parseadoBlue);
  assert.ok(parseadoBlueBlue);
  assert.equal(parsearRespuestaBluelytics(jsonBlue, "bolsa"), null);

  const prefs: PreferenciasCotizacion = preferenciasValidas({
    tipo: "oficial",
    manualActiva: false,
    cache: {
      tipo: parseadoDolar.tipo,
      venta: parseadoDolar.venta,
      compra: parseadoDolar.compra,
      fechaActualizacion: parseadoDolar.fechaActualizacion,
      guardadoEn: new Date().toISOString(),
    },
  });
  assert.ok(cotizacionEfectiva(prefs));

  const manual = cotizacionEfectiva(
    preferenciasValidas({
      tipo: "oficial",
      manualActiva: true,
      manualValor: 1000,
      manualActualizadoEn: "2026-12-19T12:00:00.000Z",
    }),
  );
  assert.ok(manual);
  assert.equal(
    totalesVista(
      [
        { moneda: "USD", aPagar: 0, aCobrar: 400 },
        { moneda: "ARS", aPagar: 0, aCobrar: 600_000 },
      ],
      "ARS",
      manual,
    ).aCobrar.total,
    1_000_000,
  );

  console.log("APIs reales: OK");
}

main().catch((error) => {
  console.error("FALLÓ:", error);
  process.exit(1);
});
