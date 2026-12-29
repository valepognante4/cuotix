import assert from "node:assert/strict";
import { evaluarCartera, evaluarPropiedad, textosImpuestosImpagos } from "../src/domain/estadoCuenta";
import { formatoMoneda } from "../src/domain/format";
import { asegurarOcurrenciasImpuestos } from "../src/domain/impuestosRecurrentes";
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

// Caso reportado: propiedad en USD, impuestos cargados en ARS. El total no se etiqueta como dólares.
const impuestosArs = [
  impuesto({ id: "a1", monto: 500_000, moneda: "ARS", fechaVencimiento: "2026-01-10" }),
  impuesto({ id: "a2", monto: 717_500, moneda: "ARS", fechaVencimiento: "2026-02-10" }),
];
const datosArs = { ...BASE_VACIA, propiedades: [propiedadUsd], impuestos: impuestosArs };
const resumenArs = evaluarPropiedad(propiedadUsd, datosArs, hoy);
assert.equal(resumenArs.impuestosImpagos.ARS, 1_217_500);
assert.equal(resumenArs.impuestosImpagos.USD, 0);
assert.equal(resumenArs.saldoPendiente.ARS, 1_217_500);
assert.equal(resumenArs.saldoPendiente.USD, 0);
assert.deepEqual(textosImpuestosImpagos(resumenArs.impuestosImpagos, propiedadUsd.moneda, formatoMoneda), [
  { etiqueta: "Impuestos impagos", valor: formatoMoneda(1_217_500, "ARS") },
]);
assert.notEqual(
  textosImpuestosImpagos(resumenArs.impuestosImpagos, propiedadUsd.moneda, formatoMoneda)[0]?.valor,
  formatoMoneda(1_217_500, "USD"),
);

const carteraArs = evaluarCartera(datosArs, hoy);
assert.equal(carteraArs.general.saldoPorMoneda.ARS, 1_217_500);
assert.equal(carteraArs.general.saldoPorMoneda.USD, 0);

// ARS y USD conviven: cada moneda suma lo suyo.
const datosMixtos = {
  ...BASE_VACIA,
  propiedades: [propiedadUsd],
  impuestos: [
    impuesto({ id: "ars", monto: 80_000, moneda: "ARS" }),
    impuesto({ id: "usd", monto: 120, moneda: "USD" }),
    impuesto({ id: "pago", monto: 50, moneda: "USD", pagado: true }),
  ],
};
const resumenMixto = evaluarPropiedad(propiedadUsd, datosMixtos, hoy);
assert.equal(resumenMixto.impuestosImpagos.ARS, 80_000);
assert.equal(resumenMixto.impuestosImpagos.USD, 120);
assert.deepEqual(textosImpuestosImpagos(resumenMixto.impuestosImpagos, propiedadUsd.moneda, formatoMoneda), [
  { etiqueta: "Impuestos impagos ARS", valor: formatoMoneda(80_000, "ARS") },
  { etiqueta: "Impuestos impagos USD", valor: formatoMoneda(120, "USD") },
]);

// El criterio actual se mantiene: suma todos los impagos guardados, incluidos los 12 meses de la serie.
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
assert.ok(
  conSerie.impuestos.some((item) => item.fechaVencimiento > hoy),
  "la ventana incluye meses futuros",
);
const resumenSerie = evaluarPropiedad(propiedadUsd, conSerie, hoy);
assert.equal(resumenSerie.impuestosImpagos.ARS, 120_000, "el total sigue incluyendo los 12 meses impagos");
assert.equal(resumenSerie.impuestosImpagos.USD, 0);

// Evaluar no reescribe los impuestos guardados.
assert.deepEqual(
  datosArs.impuestos.map((item) => ({ id: item.id, monto: item.monto, moneda: item.moneda, pagado: item.pagado })),
  impuestosArs.map((item) => ({ id: item.id, monto: item.monto, moneda: item.moneda, pagado: item.pagado })),
);

console.log("Impuestos impagos por moneda: OK");
