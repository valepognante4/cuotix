import assert from "node:assert/strict";
import {
  convertir,
  cotizacionEfectiva,
  parsearRespuestaBluelytics,
  parsearRespuestaDolar,
  preferenciasValidas,
  prefsTrasActualizacion,
  sumarEnMoneda,
  totalesVista,
  type CotizacionActiva,
  type PreferenciasCotizacion,
} from "../src/domain/cotizacion";

const oficial = parsearRespuestaDolar({
  moneda: "USD",
  casa: "oficial",
  nombre: "Oficial",
  compra: 1000,
  venta: 1200,
  fechaActualizacion: "2026-12-19T12:00:00.000Z",
});
assert.deepEqual(oficial, {
  tipo: "oficial",
  venta: 1200,
  compra: 1000,
  fechaActualizacion: "2026-12-19T12:00:00.000Z",
});
assert.equal(parsearRespuestaDolar({ casa: "blue", venta: -1 }), null);
assert.equal(parsearRespuestaDolar({ casa: "oficial", venta: 10 }, "blue"), null);
assert.equal(parsearRespuestaDolar({ casa: "contadoconliqui", venta: 1748.2 })?.tipo, "contadoconliqui");
assert.equal(parsearRespuestaDolar({ casa: "bolsa", venta: 1661.3 })?.tipo, "bolsa");

const cotizacion: CotizacionActiva = {
  tipo: "oficial",
  venta: 1200,
  origen: "api",
  fechaActualizacion: "2026-12-19T12:00:00.000Z",
};

assert.deepEqual(convertir(100, "USD", "ARS", cotizacion), { monto: 120000, moneda: "ARS", convertido: true });
assert.deepEqual(convertir(50, "ARS", "ARS", cotizacion), { monto: 50, moneda: "ARS", convertido: false });

const suma = sumarEnMoneda(
  [
    { monto: 100, moneda: "USD" },
    { monto: 600, moneda: "ARS" },
  ],
  "ARS",
  cotizacion,
);
assert.equal(suma.total, 120600);

const sinCotizacion = sumarEnMoneda(
  [
    { monto: 100, moneda: "USD" },
    { monto: 600, moneda: "ARS" },
  ],
  "ARS",
  null,
);
assert.equal(sinCotizacion.total, 600);
assert.deepEqual(sinCotizacion.omitidos, [{ monto: 100, moneda: "USD" }]);

const manualMil = preferenciasValidas({
  tipo: "oficial",
  manualActiva: true,
  manualValor: 1000,
  manualActualizadoEn: "2026-12-19T11:00:00.000Z",
});
const cotizacionManual = cotizacionEfectiva(manualMil);
assert.equal(cotizacionManual?.venta, 1000);
assert.equal(cotizacionManual?.origen, "manual");
assert.equal(totalesVista([{ moneda: "USD", aPagar: 0, aCobrar: 400 }], "ARS", cotizacionManual).aCobrar.total, 400_000);
assert.equal(totalesVista([{ moneda: "USD", aPagar: 0, aCobrar: 8000 }], "ARS", cotizacionManual).aCobrar.total, 8_000_000);

// Caché por tipo: oficial y MEP independientes
let prefs: PreferenciasCotizacion = preferenciasValidas({
  tipo: "oficial",
  manualActiva: false,
  cachePorTipo: {
    oficial: {
      venta: 1650,
      fechaActualizacion: "2026-12-21T09:00:00.000Z",
      guardadoEn: "2026-12-21T09:00:00.000Z",
    },
    bolsa: {
      venta: 1700,
      fechaActualizacion: "2026-12-21T09:30:00.000Z",
      guardadoEn: "2026-12-21T09:30:00.000Z",
    },
  },
});
assert.equal(cotizacionEfectiva(prefs)?.venta, 1650);
assert.equal(cotizacionEfectiva(prefs)?.tipo, "oficial");

// Cambiar de oficial a MEP usa el valor del MEP (no el de oficial)
prefs = { ...prefs, tipo: "bolsa" };
assert.equal(cotizacionEfectiva(prefs)?.venta, 1700);
assert.equal(cotizacionEfectiva(prefs)?.tipo, "bolsa");
assert.equal(cotizacionEfectiva(prefs)?.origen, "cache");

// El caché de un tipo no pisa al otro
prefs = prefsTrasActualizacion(prefs, {
  ok: true,
  cache: {
    tipo: "oficial",
    venta: 1800,
    fechaActualizacion: "2026-12-21T10:00:00.000Z",
    guardadoEn: "2026-12-21T10:00:00.000Z",
  },
});
assert.equal(prefs.tipo, "bolsa"); // tipo elegido intacto
assert.equal(prefs.cachePorTipo.bolsa?.venta, 1700);
assert.equal(prefs.cachePorTipo.oficial?.venta, 1800);
assert.equal(cotizacionEfectiva(prefs)?.venta, 1700); // sigue MEP

// Fetch fallido no cambia el tipo ni apaga el manual
const conManual: PreferenciasCotizacion = {
  tipo: "blue",
  manualActiva: true,
  manualValor: 1000,
  manualActualizadoEn: "2026-12-21T08:00:00.000Z",
  cachePorTipo: {
    blue: {
      venta: 1690,
      fechaActualizacion: "2026-12-21T08:00:00.000Z",
      guardadoEn: "2026-12-21T08:00:00.000Z",
    },
  },
};
const trasFallo = prefsTrasActualizacion(conManual, { ok: false });
assert.equal(trasFallo.tipo, "blue");
assert.equal(trasFallo.manualActiva, true);
assert.equal(trasFallo.manualValor, 1000);
assert.equal(cotizacionEfectiva(trasFallo)?.origen, "manual");

// Migración legacy: un solo cache → cachePorTipo
const legacy = preferenciasValidas({
  tipo: "oficial",
  manualActiva: false,
  cache: {
    tipo: "oficial",
    venta: 1100,
    fechaActualizacion: "2026-12-18T08:00:00.000Z",
    guardadoEn: "2026-12-18T09:00:00.000Z",
  },
});
assert.equal(legacy.cachePorTipo.oficial?.venta, 1100);
assert.equal(cotizacionEfectiva(legacy)?.venta, 1100);

// Bluelytics: oficial/blue; no MEP/CCL
const blueSample = {
  oficial: { value_avg: 1625, value_sell: 1650, value_buy: 1600 },
  blue: { value_avg: 1680, value_sell: 1690, value_buy: 1670 },
  last_update: "2026-12-18T19:55:12-03:00",
};
assert.equal(parsearRespuestaBluelytics(blueSample, "oficial")?.venta, 1650);
assert.equal(parsearRespuestaBluelytics(blueSample, "blue")?.venta, 1690);
assert.equal(parsearRespuestaBluelytics(blueSample, "bolsa"), null);
assert.equal(parsearRespuestaBluelytics(blueSample, "contadoconliqui"), null);

console.log("Cotización: OK");
