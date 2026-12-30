import assert from "node:assert/strict";
import {
  ajustePendienteDe,
  ajustesPendientes,
  aplicarAjusteAlquiler,
  calcularAjusteIcl,
  calcularAjustePorcentaje,
  montoAjustePorcentajeDe,
  periodosAjusteAcumulados,
  proximaFechaAjuste,
  resolverIclParaFecha,
} from "../src/domain/ajusteAlquiler";
import { aplicarFicha, cambiarEstadoAlquiler, renovarAlquileres } from "../src/domain/alquileres";
import { migrarDatos, normalizarContratos } from "../src/storage/migraciones";
import { BASE_VACIA, type ContratoAlquiler } from "../src/types/models";

let seq = 0;
const nuevoId = () => `id-${++seq}`;
const hoy = "2026-04-10";

const serieIcl = [
  { fecha: "2026-01-01", valor: 100 },
  { fecha: "2026-01-15", valor: 110 },
  { fecha: "2026-03-01", valor: 120 },
  { fecha: "2026-04-01", valor: 125 },
];

assert.deepEqual(resolverIclParaFecha(serieIcl, "2026-01-15"), {
  valor: 110,
  fechaUsada: "2026-01-15",
  aproximado: false,
});
assert.deepEqual(resolverIclParaFecha(serieIcl, "2026-01-20"), {
  valor: 110,
  fechaUsada: "2026-01-15",
  aproximado: true,
});

const icl = calcularAjusteIcl({
  montoActual: 100_000,
  fechaUltimoAjuste: "2026-01-15",
  fechaAjuste: "2026-04-10",
  serieIcl,
});
assert.ok(!("error" in icl));
assert.equal(icl.montoSugerido, 113_636.36);
assert.equal(icl.iclAnterior.valor, 110);
assert.equal(icl.iclNuevo.valor, 125);
assert.equal(icl.iclNuevo.aproximado, true, "10/04 usa el ICL del 01/04");
assert.equal(icl.iclNuevo.fechaUsada, "2026-04-01");
assert.equal(calcularAjustePorcentaje(100_000, 10), 110_000);

assert.equal(proximaFechaAjuste("2026-01-31", 3), "2026-04-30");
assert.equal(proximaFechaAjuste("2026-01-31", 4, 31), "2026-05-31");
assert.equal(proximaFechaAjuste("2026-01-31", 6, 31), "2026-07-31");
assert.equal(proximaFechaAjuste("2026-01-31", 12, 31), "2027-01-31");
assert.equal(proximaFechaAjuste("2026-01-31", 1, 31), "2026-02-28");
assert.equal(proximaFechaAjuste("2026-01-31", 2, 31), "2026-03-31");
assert.equal(periodosAjusteAcumulados("2026-01-31", "2026-01-15", 3), 0);
assert.equal(periodosAjusteAcumulados("2026-01-31", "2026-01-31", 3), 1);
assert.equal(periodosAjusteAcumulados("2026-01-31", "2026-07-31", 3), 3);
assert.equal(periodosAjusteAcumulados("2026-05-31", "2026-05-31", 4), 1);
assert.equal(periodosAjusteAcumulados("2026-07-31", "2026-07-30", 6), 0);
assert.equal(periodosAjusteAcumulados("2027-01-31", "2027-01-31", 12), 1);

const sinIcl = calcularAjusteIcl({
  montoActual: 100_000,
  fechaUltimoAjuste: "2026-01-15",
  fechaAjuste: "2026-04-10",
  serieIcl: [],
});
assert.ok("error" in sinIcl, "sin ICL no se inventa un monto");

const ficha = aplicarFicha(
  BASE_VACIA,
  {
    propiedad: {
      titulo: "Depto",
      direccion: "Calle 1",
      estadoPropiedad: "alquilada",
      tipoOperacion: "alquiler",
      esFinanciado: false,
      moneda: "ARS",
      precioTotal: 0,
      entregaInicial: 0,
      fechaInicio: "2026-01-31",
      notas: "",
    },
    persona: { nombre: "Inquilino" },
    alquiler: {
      montoMensual: 100_000,
      diaVencimiento: 31,
      frecuenciaAjuste: 3,
      tipoAjuste: "icl",
      fechaUltimoAjuste: "2026-01-31",
      fechaProximoAjuste: "2026-04-30",
    },
  },
  "2026-01-05",
  nuevoId,
);
const contrato = ficha.contratos[0] as ContratoAlquiler;
assert.equal(ficha.cuotas.length, 12);
assert.equal(ficha.cuotas[0]?.fechaVencimiento, "2026-01-31");
assert.equal(ficha.cuotas[1]?.fechaVencimiento, "2026-02-28");
assert.equal(ficha.cuotas[2]?.fechaVencimiento, "2026-03-31");
assert.equal(contrato.fechaProximoAjuste, "2026-04-30");
assert.equal(ajustePendienteDe(contrato, "2026-04-29"), null);
assert.equal(ajustePendienteDe(contrato, "2026-04-30")?.fechaAjuste, "2026-04-30");
assert.equal(ajustesPendientes(ficha, "2026-04-30").length, 1);

const conCobro = {
  ...ficha,
  pagos: [
    {
      id: "cobro-1",
      propiedadId: ficha.propiedades[0]!.id,
      tipo: "cuota" as const,
      cuotaId: ficha.cuotas[0]!.id,
      numeroCuota: 1,
      monto: 100_000,
      fechaPago: "2026-01-31",
      medioPago: "Transferencia",
      nota: "",
    },
  ],
};

const cuotaMayo = ficha.cuotas.find((c) => c.fechaVencimiento === "2026-05-31")!;
const conAdelanto = {
  ...conCobro,
  pagos: [
    ...conCobro.pagos,
    {
      id: "adelanto-mayo",
      propiedadId: ficha.propiedades[0]!.id,
      tipo: "cuota" as const,
      cuotaId: cuotaMayo.id,
      numeroCuota: cuotaMayo.numero,
      monto: 100_000,
      fechaPago: "2026-04-02",
      medioPago: "Transferencia",
      nota: "Adelantado",
    },
  ],
};

const ajustado = aplicarAjusteAlquiler(conAdelanto, {
  contratoId: contrato.id,
  nuevoMonto: 113_636.36,
  fechaAjuste: "2026-04-30",
  hoy: "2026-05-10",
  frecuenciaAjuste: 3,
});
const cAj = ajustado.contratos[0] as ContratoAlquiler;
assert.equal(cAj.montoMensual, 113_636.36);
assert.equal(cAj.fechaUltimoAjuste, "2026-04-30");
assert.equal(cAj.fechaProximoAjuste, "2026-07-31");
assert.equal(
  ajustado.cuotas.find((c) => c.fechaVencimiento === "2026-01-31")!.monto,
  100_000,
  "cobrada intacta",
);
assert.equal(
  ajustado.cuotas.find((c) => c.fechaVencimiento === "2026-02-28")!.monto,
  100_000,
  "mes anterior al ajuste intacto",
);
assert.equal(
  ajustado.cuotas.find((c) => c.fechaVencimiento === "2026-03-31")!.monto,
  100_000,
  "marzo, mes anterior al ajuste, intacto",
);
assert.equal(
  ajustado.cuotas.find((c) => c.fechaVencimiento === "2026-04-30")!.monto,
  113_636.36,
  "abril impago se actualiza aunque ya haya vencido",
);
assert.equal(
  ajustado.cuotas.find((c) => c.fechaVencimiento === "2026-05-31")!.monto,
  100_000,
  "mayo cobrado por adelantado conserva monto",
);
assert.equal(
  ajustado.pagos.find((p) => p.id === "adelanto-mayo")!.monto,
  100_000,
  "el cobro adelantado no se reescribe",
);
assert.equal(ajustado.cuotas.find((c) => c.fechaVencimiento === "2026-06-30")!.monto, 113_636.36);
assert.equal(ajustado.cuotas.find((c) => c.fechaVencimiento === "2026-12-31")!.monto, 113_636.36);
assert.equal(ajustePendienteDe(cAj, "2026-05-10"), null);

const fichaPorcentaje = aplicarFicha(
  BASE_VACIA,
  {
    propiedad: {
      titulo: "Depto %",
      direccion: "Calle 2",
      estadoPropiedad: "alquilada",
      tipoOperacion: "alquiler",
      esFinanciado: false,
      moneda: "ARS",
      precioTotal: 0,
      entregaInicial: 0,
      fechaInicio: "2026-01-31",
      notas: "",
    },
    persona: { nombre: "Inquilino" },
    alquiler: {
      montoMensual: 100_000,
      diaVencimiento: 31,
      frecuenciaAjuste: 6,
      tipoAjuste: "porcentaje",
      porcentajeAjuste: 10,
      fechaUltimoAjuste: "2026-01-31",
      fechaProximoAjuste: "2026-07-31",
    },
  },
  "2026-01-05",
  nuevoId,
);
const contratoPct = fichaPorcentaje.contratos[0] as ContratoAlquiler;
assert.equal(contratoPct.fechaProximoAjuste, "2026-07-31");
assert.equal(montoAjustePorcentajeDe(contratoPct), 110_000);
assert.equal(ajustePendienteDe(contratoPct, "2026-07-31")?.fechaAjuste, "2026-07-31");
const ajustadoPct = aplicarAjusteAlquiler(fichaPorcentaje, {
  contratoId: contratoPct.id,
  nuevoMonto: 110_000,
  fechaAjuste: "2026-07-31",
  hoy: "2026-07-31",
  frecuenciaAjuste: 6,
});
assert.equal((ajustadoPct.contratos[0] as ContratoAlquiler).montoMensual, 110_000);
assert.equal((ajustadoPct.contratos[0] as ContratoAlquiler).fechaProximoAjuste, "2027-01-31");
assert.equal(ajustadoPct.cuotas.find((c) => c.fechaVencimiento === "2026-06-30")!.monto, 100_000);
assert.equal(ajustadoPct.cuotas.find((c) => c.fechaVencimiento === "2026-07-31")!.monto, 110_000);

const pausado = cambiarEstadoAlquiler(ajustado, contrato.id, "pausado");
assert.equal(renovarAlquileres(pausado, "2027-06-01"), pausado);

const legacy = {
  id: "a1",
  tipo: "alquiler" as const,
  propiedadId: "p",
  personaId: "per",
  moneda: "ARS" as const,
  fechaInicio: "2025-06-01",
  cantidadCuotas: 12,
  montoTotal: 1_200_000,
  montoMensual: 100_000,
  diaVencimiento: 1,
  ajusteCadaMeses: 6,
};
const una = normalizarContratos([legacy]);
const dos = normalizarContratos(una);
assert.equal((una[0] as ContratoAlquiler).frecuenciaAjuste, 0);
assert.equal((una[0] as ContratoAlquiler).fechaUltimoAjuste, "2025-06-01");
assert.equal((una[0] as ContratoAlquiler).montoMensual, 100_000);
assert.deepEqual(dos, una);
assert.deepEqual(
  migrarDatos(migrarDatos({ propiedades: [], impuestos: [], pagos: [], contratos: [legacy], cuotas: [], personas: [] })),
  migrarDatos({ propiedades: [], impuestos: [], pagos: [], contratos: [legacy], cuotas: [], personas: [] }),
);

console.log("Ajuste de alquiler: OK");
