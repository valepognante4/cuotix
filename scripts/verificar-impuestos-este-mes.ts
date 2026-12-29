import assert from "node:assert/strict";
import {
  impuestosAPagarEsteMes,
  textoProximoImpuesto,
  textosImpuestosAPagarEsteMes,
} from "../src/domain/estadoCuenta";
import { formatoFecha, formatoMoneda } from "../src/domain/format";
import {
  asegurarOcurrenciasImpuestos,
  fechasOcurrenciasEnVentana,
  frecuenciaAlAbrirFormulario,
} from "../src/domain/impuestosRecurrentes";
import { BASE_VACIA, type Impuesto, type Propiedad } from "../src/types/models";

const hoy = "2026-03-10";

const propiedadUsd: Propiedad = {
  id: "usd-1",
  titulo: "Depto USD",
  direccion: "Calle 1",
  tipoOperacion: "venta",
  estadoPropiedad: "en_venta",
  moneda: "USD",
  precioTotal: 100_000,
  entregaInicial: 100_000,
  esFinanciado: false,
  fechaInicio: "2026-01-01",
  notas: "",
};

const impuesto = (parcial: Partial<Impuesto> & Pick<Impuesto, "id" | "monto" | "moneda">): Impuesto => ({
  propiedadId: propiedadUsd.id,
  concepto: "Municipal",
  fechaVencimiento: "2026-03-15",
  pagado: false,
  frecuencia: "unica",
  ...parcial,
});

// Este mes + atrasados, separados por moneda. Los meses futuros no entran.
const datos = {
  ...BASE_VACIA,
  propiedades: [propiedadUsd],
  impuestos: [
    impuesto({ id: "atrasado-ars", monto: 500_000, moneda: "ARS", fechaVencimiento: "2026-01-10" }),
    impuesto({ id: "atrasado-ars-2", monto: 717_500, moneda: "ARS", fechaVencimiento: "2026-02-10" }),
    impuesto({ id: "marzo-usd", monto: 80, moneda: "USD", fechaVencimiento: "2026-03-20" }),
    impuesto({ id: "abril-ars", monto: 90_000, moneda: "ARS", fechaVencimiento: "2026-04-10" }),
    impuesto({ id: "pago", monto: 40, moneda: "USD", fechaVencimiento: "2026-03-05", pagado: true }),
  ],
};
const resumen = impuestosAPagarEsteMes(datos.impuestos, propiedadUsd, hoy);
assert.equal(resumen.porMoneda.ARS, 1_217_500);
assert.equal(resumen.porMoneda.USD, 80);
assert.equal(resumen.atrasadosPorMoneda.ARS, 1_217_500);
assert.equal(resumen.atrasadosPorMoneda.USD, 0);
assert.equal(resumen.hayAtrasados, true);
assert.equal(resumen.hayEsteMes, true);
assert.equal(resumen.proximo, null);
assert.deepEqual(
  textosImpuestosAPagarEsteMes(resumen, propiedadUsd.moneda, formatoMoneda, formatoFecha),
  [
    { etiqueta: "Impuestos a pagar este mes ARS", valor: formatoMoneda(1_217_500, "ARS") },
    { etiqueta: "Impuestos a pagar este mes USD", valor: formatoMoneda(80, "USD") },
    { etiqueta: "Incluye atrasados", valor: formatoMoneda(1_217_500, "ARS") },
  ],
);

// Serie mensual: el detalle de este mes no suma los 12 meses futuros.
let seq = 0;
const conSerie = asegurarOcurrenciasImpuestos(
  {
    ...BASE_VACIA,
    propiedades: [propiedadUsd],
    impuestos: [
      impuesto({
        id: "serie-1",
        monto: 10_000,
        moneda: "ARS",
        frecuencia: "mensual",
        serieId: "serie-1",
        diaVencimiento: 15,
        estadoSerie: "activa",
        fechaVencimiento: "2026-03-15",
      }),
    ],
  },
  hoy,
  () => `gen-${++seq}`,
);
assert.equal(conSerie.impuestos.length, 12, "la serie mensual sigue generando 12 meses");
const resumenSerie = impuestosAPagarEsteMes(conSerie.impuestos, propiedadUsd, hoy);
assert.equal(resumenSerie.porMoneda.ARS, 10_000, "este mes solo suma el vencimiento de marzo");
assert.equal(resumenSerie.hayAtrasados, false);

// Si no hay nada este mes, muestra el próximo vencimiento.
const soloFuturo = impuestosAPagarEsteMes(
  [impuesto({ id: "futuro", monto: 25_000, moneda: "ARS", fechaVencimiento: "2026-05-12", concepto: "Expensas" })],
  propiedadUsd,
  hoy,
);
assert.equal(soloFuturo.hayEsteMes, false);
assert.equal(soloFuturo.proximo?.fechaVencimiento, "2026-05-12");
assert.deepEqual(
  textosImpuestosAPagarEsteMes(soloFuturo, propiedadUsd.moneda, formatoMoneda, formatoFecha),
  [{ etiqueta: "Impuestos a pagar este mes", valor: "Nada este mes" }],
);
assert.equal(
  textoProximoImpuesto(soloFuturo.proximo!, formatoMoneda, formatoFecha),
  `Próximo: Expensas · ${formatoFecha("2026-05-12")} · ${formatoMoneda(25_000, "ARS")}`,
);

// El próximo es el impago con la fecha más cercana, aunque la lista no venga ordenada.
const variosFuturos = impuestosAPagarEsteMes(
  [
    impuesto({ id: "lejano", monto: 12_500, moneda: "ARS", fechaVencimiento: "2026-05-05", concepto: "Municipal" }),
    impuesto({ id: "cercano", monto: 90_000, moneda: "ARS", fechaVencimiento: "2026-04-30", concepto: "Inmobiliario / Rentas" }),
    impuesto({ id: "pagado", monto: 1, moneda: "ARS", fechaVencimiento: "2026-04-01", concepto: "Pagado", pagado: true }),
  ],
  propiedadUsd,
  hoy,
);
assert.equal(variosFuturos.hayEsteMes, false);
assert.equal(variosFuturos.proximo?.id, "cercano");
assert.equal(variosFuturos.proximo?.fechaVencimiento, "2026-04-30");

// Anual: solo suma en el mes en que vence.
assert.deepEqual(
  fechasOcurrenciasEnVentana({
    frecuencia: "anual",
    diaVencimiento: 15,
    ancla: "2026-09-15",
    hoy: "2026-03-10",
  }),
  ["2026-09-15"],
);
const serieAnual = asegurarOcurrenciasImpuestos(
  {
    ...BASE_VACIA,
    impuestos: [
      impuesto({
        id: "anual-serie",
        monto: 200_000,
        moneda: "ARS",
        frecuencia: "anual",
        serieId: "anual-serie",
        diaVencimiento: 15,
        estadoSerie: "activa",
        fechaVencimiento: "2026-09-15",
      }),
    ],
  },
  hoy,
  () => `anual-${++seq}`,
);
assert.equal(serieAnual.impuestos.length, 1, "un anual no genera vencimientos mensuales");
assert.equal(serieAnual.impuestos[0]?.frecuencia, "anual");
const anualSeptiembre = impuestosAPagarEsteMes(
  [
    impuesto({
      id: "anual-sep",
      monto: 200_000,
      moneda: "ARS",
      frecuencia: "anual",
      fechaVencimiento: "2026-09-15",
    }),
  ],
  propiedadUsd,
  hoy,
);
assert.equal(anualSeptiembre.hayEsteMes, false);
assert.equal(anualSeptiembre.porMoneda.ARS, 0);
assert.equal(anualSeptiembre.proximo?.fechaVencimiento, "2026-09-15");

const anualMarzo = impuestosAPagarEsteMes(
  [
    impuesto({
      id: "anual-mar",
      monto: 200_000,
      moneda: "ARS",
      frecuencia: "anual",
      fechaVencimiento: "2026-03-15",
    }),
  ],
  propiedadUsd,
  hoy,
);
assert.equal(anualMarzo.porMoneda.ARS, 200_000);
assert.equal(anualMarzo.hayEsteMes, true);

// Abrir un anual no lo convierte en mensual.
assert.equal(frecuenciaAlAbrirFormulario({ frecuencia: "anual" }), "anual");
assert.equal(frecuenciaAlAbrirFormulario({ frecuencia: "unica" }), "unica");
assert.equal(frecuenciaAlAbrirFormulario(null), "mensual");

// Calcular no reescribe impuestos guardados.
assert.deepEqual(
  datos.impuestos.map((item) => ({ id: item.id, monto: item.monto, moneda: item.moneda, frecuencia: item.frecuencia })),
  [
    { id: "atrasado-ars", monto: 500_000, moneda: "ARS", frecuencia: "unica" },
    { id: "atrasado-ars-2", monto: 717_500, moneda: "ARS", frecuencia: "unica" },
    { id: "marzo-usd", monto: 80, moneda: "USD", frecuencia: "unica" },
    { id: "abril-ars", monto: 90_000, moneda: "ARS", frecuencia: "unica" },
    { id: "pago", monto: 40, moneda: "USD", frecuencia: "unica" },
  ],
);

console.log("Impuestos a pagar este mes y frecuencia anual: OK");
