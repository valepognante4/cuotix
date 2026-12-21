import assert from "node:assert/strict";
import {
  aplicarMontoImpuesto,
  asegurarOcurrenciasImpuestos,
  cambiarEstadoSerie,
  fechasOcurrenciasEnVentana,
  montoDesactualizado,
  ocurrenciasFaltantes,
  vencimientoConDiaOriginal,
} from "../src/domain/impuestosRecurrentes";
import { migrarDatos, normalizarImpuestos } from "../src/storage/migraciones";
import { BASE_VACIA, type Impuesto } from "../src/types/models";

let seq = 0;
const nuevoId = () => `gen-${++seq}`;

const baseSerie = (parcial: Partial<Impuesto> & Pick<Impuesto, "id" | "fechaVencimiento">): Impuesto => ({
  propiedadId: "casa",
  concepto: "Municipal",
  monto: 1000,
  moneda: "ARS",
  pagado: false,
  frecuencia: "mensual",
  serieId: "serie-1",
  diaVencimiento: 31,
  estadoSerie: "activa",
  montoActualizadoEn: "2026-01-31",
  ...parcial,
});

// Día original: 31 → feb 28/29 → marzo 31 (no se “corre” a 28).
assert.equal(vencimientoConDiaOriginal(2026, 1, 31), "2026-01-31");
assert.equal(vencimientoConDiaOriginal(2026, 2, 31), "2026-02-28");
assert.equal(vencimientoConDiaOriginal(2026, 3, 31), "2026-03-31");
assert.equal(vencimientoConDiaOriginal(2026, 4, 31), "2026-04-30");
assert.equal(vencimientoConDiaOriginal(2024, 2, 31), "2024-02-29");

assert.deepEqual(
  fechasOcurrenciasEnVentana({
    frecuencia: "mensual",
    diaVencimiento: 31,
    ancla: "2026-01-31",
    hoy: "2026-01-15",
    mesesVentana: 4,
  }),
  ["2026-01-31", "2026-02-28", "2026-03-31", "2026-04-30"],
);

// Cambio de año y bimestral con fase en enero.
assert.deepEqual(
  fechasOcurrenciasEnVentana({
    frecuencia: "bimestral",
    diaVencimiento: 31,
    ancla: "2026-01-31",
    hoy: "2026-11-01",
    mesesVentana: 4,
  }),
  ["2026-11-30", "2027-01-31"],
);

// No inventa meses pasados: ancla en enero, hoy en marzo → empieza en marzo.
assert.deepEqual(
  fechasOcurrenciasEnVentana({
    frecuencia: "mensual",
    diaVencimiento: 15,
    ancla: "2026-01-15",
    hoy: "2026-03-10",
    mesesVentana: 3,
  }),
  ["2026-03-15", "2026-04-15", "2026-05-15"],
);

const semilla = baseSerie({ id: "i1", fechaVencimiento: "2026-01-31" });
const primera = asegurarOcurrenciasImpuestos(
  { ...BASE_VACIA, impuestos: [semilla] },
  "2026-01-05",
  nuevoId,
);
assert.equal(primera.impuestos.length, 12, "llena 12 meses desde el mes actual");
assert.deepEqual(
  primera.impuestos.map((i) => i.fechaVencimiento).sort(),
  [
    "2026-01-31",
    "2026-02-28",
    "2026-03-31",
    "2026-04-30",
    "2026-05-31",
    "2026-06-30",
    "2026-07-31",
    "2026-08-31",
    "2026-09-30",
    "2026-10-31",
    "2026-11-30",
    "2026-12-31",
  ],
);

const segunda = asegurarOcurrenciasImpuestos(primera, "2026-01-05", nuevoId);
assert.equal(segunda.impuestos.length, 12, "segunda pasada no duplica");
assert.deepEqual(
  segunda.impuestos.map((i) => i.id).sort(),
  primera.impuestos.map((i) => i.id).sort(),
);

// Con hoy en marzo no crea enero/febrero faltantes.
const soloMarzo = baseSerie({ id: "m1", fechaVencimiento: "2026-03-31", montoActualizadoEn: "2026-03-01" });
const desdeMarzo = ocurrenciasFaltantes([soloMarzo], "2026-03-15", nuevoId, 3);
assert.deepEqual(
  desdeMarzo.map((i) => i.fechaVencimiento).sort(),
  ["2026-04-30", "2026-05-31"],
);

// Pausada: no genera nuevas; las existentes quedan.
const pausados = cambiarEstadoSerie(primera.impuestos, "serie-1", "pausada");
assert.ok(pausados.every((i) => i.estadoSerie === "pausada"));
assert.equal(ocurrenciasFaltantes(pausados, "2026-06-01", nuevoId).length, 0);

// Editar monto: este y los próximos (no toca pagadas ni anteriores).
const conPago = primera.impuestos.map((item) =>
  item.fechaVencimiento === "2026-01-31" ? { ...item, pagado: true } : item,
);
const editado = aplicarMontoImpuesto(conPago, {
  id: conPago.find((i) => i.fechaVencimiento === "2026-03-31")!.id,
  monto: 1500,
  alcance: "proximos",
  hoy: "2026-03-01",
});
assert.equal(editado.find((i) => i.fechaVencimiento === "2026-01-31")!.monto, 1000, "pagada intacta");
assert.equal(editado.find((i) => i.fechaVencimiento === "2026-02-28")!.monto, 1000, "anterior intacta");
assert.equal(editado.find((i) => i.fechaVencimiento === "2026-03-31")!.monto, 1500);
assert.equal(editado.find((i) => i.fechaVencimiento === "2026-12-31")!.monto, 1500);
assert.equal(editado.find((i) => i.fechaVencimiento === "2026-03-31")!.montoActualizadoEn, "2026-03-01");

const soloEste = aplicarMontoImpuesto(conPago, {
  id: conPago.find((i) => i.fechaVencimiento === "2026-03-31")!.id,
  monto: 1800,
  alcance: "solo",
  hoy: "2026-03-01",
});
assert.equal(soloEste.find((i) => i.fechaVencimiento === "2026-03-31")!.monto, 1800);
assert.equal(soloEste.find((i) => i.fechaVencimiento === "2026-04-30")!.monto, 1000);

assert.equal(
  montoDesactualizado(
    baseSerie({ id: "x", fechaVencimiento: "2026-06-30", montoActualizadoEn: "2026-01-15" }),
    "2026-04-15",
  ),
  true,
);
assert.equal(
  montoDesactualizado(
    baseSerie({ id: "y", fechaVencimiento: "2026-06-30", montoActualizadoEn: "2026-03-01" }),
    "2026-04-15",
  ),
  false,
);

// Migración: sin frecuencia → unica; idempotente.
const viejo = {
  id: "legacy",
  propiedadId: "casa",
  concepto: "Rentas",
  monto: 50,
  fechaVencimiento: "2026-01-10",
  pagado: false,
};
const props = [{ id: "casa", moneda: "USD" }] as unknown as Parameters<typeof normalizarImpuestos>[1];
const una = normalizarImpuestos([viejo], props);
const dos = normalizarImpuestos(una, props);
assert.equal(una[0]!.frecuencia, "unica");
assert.equal(una[0]!.moneda, "USD");
assert.equal(una[0]!.serieId, undefined);
assert.deepEqual(dos, una);
assert.deepEqual(migrarDatos(migrarDatos({ propiedades: props, impuestos: [viejo], pagos: [] })), migrarDatos({
  propiedades: props,
  impuestos: [viejo],
  pagos: [],
}));

const recurrenteMigrado = normalizarImpuestos(
  [
    {
      id: "r1",
      propiedadId: "casa",
      concepto: "Expensas",
      monto: 10,
      moneda: "ARS",
      fechaVencimiento: "2026-05-31",
      pagado: false,
      frecuencia: "mensual",
      serieId: "serie-r",
      diaVencimiento: 31,
      estadoSerie: "activa",
      montoActualizadoEn: "2026-05-01",
    },
  ],
  props,
);
assert.deepEqual(normalizarImpuestos(recurrenteMigrado, props), recurrenteMigrado);

console.log("Impuestos recurrentes: OK");
