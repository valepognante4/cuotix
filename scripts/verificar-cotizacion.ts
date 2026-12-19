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

const cotizacion: CotizacionActiva = {
  tipo: "oficial",
  venta: 1200,
  origen: "api",
  fechaActualizacion: "2026-12-19T12:00:00.000Z",
};

assert.deepEqual(convertir(100, "USD", "ARS", cotizacion), { monto: 120000, moneda: "ARS", convertido: true });
assert.deepEqual(convertir(1200, "ARS", "USD", cotizacion), { monto: 1, moneda: "USD", convertido: true });
// Misma moneda: no se convierte
assert.deepEqual(convertir(50, "ARS", "ARS", cotizacion), { monto: 50, moneda: "ARS", convertido: false });
assert.deepEqual(convertir(50, "USD", "USD", cotizacion), { monto: 50, moneda: "USD", convertido: false });
assert.deepEqual(convertir(50, "USD", "ARS", null), { monto: 50, moneda: "USD", convertido: false });

const suma = sumarEnMoneda(
  [
    { monto: 100, moneda: "USD" },
    { monto: 600, moneda: "ARS" },
  ],
  "ARS",
  cotizacion,
);
assert.equal(suma.total, 120600);
assert.equal(suma.huboConversion, true);
assert.deepEqual(suma.omitidos, []);
assert.deepEqual(suma.convertidos, [{ monto: 100, moneda: "USD" }]);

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
assert.deepEqual(sinCotizacion.convertidos, []);

const vista = totalesVista(
  [
    { moneda: "ARS", aPagar: 1000, aCobrar: 250 },
    { moneda: "USD", aPagar: 0, aCobrar: 400 },
  ],
  "ARS",
  cotizacion,
);
assert.equal(vista.aPagar.total, 1000);
assert.equal(vista.aCobrar.total, 480250);
assert.equal(vista.aCobrar.huboConversion, true);

const prefs = preferenciasValidas({
  tipo: "blue",
  manualActiva: true,
  manualValor: 1500,
  manualActualizadoEn: "2026-12-19T10:00:00.000Z",
});
assert.deepEqual(cotizacionEfectiva(prefs), {
  tipo: "blue",
  venta: 1500,
  origen: "manual",
  fechaActualizacion: "2026-12-19T10:00:00.000Z",
});

const conCache = preferenciasValidas({
  tipo: "oficial",
  manualActiva: false,
  cache: {
    tipo: "oficial",
    venta: 1100,
    fechaActualizacion: "2026-12-18T08:00:00.000Z",
    guardadoEn: "2026-12-18T09:00:00.000Z",
  },
});
assert.equal(cotizacionEfectiva(conCache)?.venta, 1100);
assert.equal(cotizacionEfectiva(conCache)?.origen, "cache");
assert.equal(cotizacionEfectiva(preferenciasValidas({})), null);

const manualMil = preferenciasValidas({
  tipo: "oficial",
  manualActiva: true,
  manualValor: 1000,
  manualActualizadoEn: "2026-12-19T11:00:00.000Z",
});
const cotizacionManual = cotizacionEfectiva(manualMil);
assert.equal(cotizacionManual?.venta, 1000);
assert.equal(cotizacionManual?.origen, "manual");

// manual = 1000 → US$ 400 = $ 400.000 y US$ 8.000 = $ 8.000.000
assert.deepEqual(convertir(400, "USD", "ARS", cotizacionManual), {
  monto: 400_000,
  moneda: "ARS",
  convertido: true,
});
assert.deepEqual(convertir(8000, "USD", "ARS", cotizacionManual), {
  monto: 8_000_000,
  moneda: "ARS",
  convertido: true,
});
assert.equal(
  totalesVista([{ moneda: "USD", aPagar: 0, aCobrar: 400 }], "ARS", cotizacionManual).aCobrar.total,
  400_000,
);
assert.equal(
  totalesVista([{ moneda: "USD", aPagar: 0, aCobrar: 8000 }], "ARS", cotizacionManual).aCobrar.total,
  8_000_000,
);

// Resumen del mes: US$ 400 + alquiler $600.000 con manual 1000 → ≈ $1.000.000
const vistaMes = totalesVista(
  [
    { moneda: "USD", aPagar: 0, aCobrar: 400 },
    { moneda: "ARS", aPagar: 0, aCobrar: 600_000 },
  ],
  "ARS",
  cotizacionManual,
);
assert.equal(vistaMes.aCobrar.total, 1_000_000);
assert.equal(vistaMes.aCobrar.huboConversion, true);

// Un fetch fallido no apaga el modo manual
const manualActiva: PreferenciasCotizacion = {
  tipo: "oficial",
  manualActiva: true,
  manualValor: 1000,
  manualActualizadoEn: "2026-12-19T12:00:00.000Z",
};
const trasFallo = prefsTrasActualizacion(manualActiva, { ok: false });
assert.equal(trasFallo.manualActiva, true);
assert.equal(trasFallo.manualValor, 1000);
assert.equal(cotizacionEfectiva(trasFallo)?.origen, "manual");
assert.equal(cotizacionEfectiva(trasFallo)?.venta, 1000);

// Fetch OK solo agrega caché; no apaga manual
const trasOk = prefsTrasActualizacion(manualActiva, {
  ok: true,
  cache: {
    tipo: "oficial",
    venta: 1650,
    fechaActualizacion: "2026-12-19T12:00:00.000Z",
    guardadoEn: "2026-12-19T12:00:00.000Z",
  },
});
assert.equal(trasOk.manualActiva, true);
assert.equal(cotizacionEfectiva(trasOk)?.origen, "manual");
assert.equal(trasOk.cache?.venta, 1650);

// Bluelytics: oficial/blue con value_sell; MEP no existe
const blueSample = {
  oficial: { value_avg: 1625, value_sell: 1650, value_buy: 1600 },
  blue: { value_avg: 1680, value_sell: 1690, value_buy: 1670 },
  last_update: "2026-12-18T19:55:12-03:00",
};
assert.equal(parsearRespuestaBluelytics(blueSample, "oficial")?.venta, 1650);
assert.equal(parsearRespuestaBluelytics(blueSample, "blue")?.venta, 1690);
assert.equal(parsearRespuestaBluelytics(blueSample, "bolsa"), null);

console.log("Cotización: OK");
