import assert from "node:assert/strict";
import { aplicarFicha } from "../src/domain/alquileres";
import { evaluarCartera, resumenDelMes, saldoTotalRestante } from "../src/domain/estadoCuenta";
import { BASE_VACIA, type Propiedad } from "../src/types/models";

let secuencia = 0;
const nuevoId = () => `id-${++secuencia}`;
const hoy = "2026-01-05";

const baseCompra: Omit<Propiedad, "id"> = {
  titulo: "Compra",
  direccion: "Calle 1",
  estadoPropiedad: "en_financiacion",
  tipoOperacion: "compra",
  esFinanciado: true,
  moneda: "ARS",
  precioTotal: 3000,
  entregaInicial: 0,
  montoCuota: 1000,
  cantidadCuotas: 3,
  fechaInicio: "2026-01-01",
  notas: "",
};

const baseVenta: Omit<Propiedad, "id"> = {
  ...baseCompra,
  titulo: "Venta",
  tipoOperacion: "venta",
  moneda: "USD",
  montoCuota: 400,
  cantidadCuotas: 2,
  fechaInicio: "2026-01-10",
};

let datos = aplicarFicha(BASE_VACIA, { propiedad: baseCompra }, hoy, nuevoId);
const idCompra = datos.propiedades[0].id;
datos = aplicarFicha(datos, { propiedad: baseVenta, persona: { nombre: "Comprador" } }, hoy, nuevoId);
const idVenta = datos.propiedades.find((p) => p.titulo === "Venta")!.id;
datos = aplicarFicha(
  datos,
  {
    propiedad: {
      ...baseCompra,
      titulo: "Alquiler",
      tipoOperacion: "alquiler",
      esFinanciado: false,
      estadoPropiedad: "alquilada",
      precioTotal: 0,
      entregaInicial: 0,
      fechaInicio: "2026-01-01",
    },
    persona: { nombre: "Inquilino", telefono: "11111111", dni: "30111222" },
    alquiler: { montoMensual: 250, diaVencimiento: 5 },
  },
  hoy,
  nuevoId,
);

const cartera = evaluarCartera(datos, hoy);
const mes = resumenDelMes(datos, hoy, cartera);
assert.deepEqual(mes, [
  { moneda: "ARS", aPagar: 1000, ventas: 0, alquileres: 250, aCobrar: 250 },
  { moneda: "USD", aPagar: 0, ventas: 400, alquileres: 0, aCobrar: 400 },
]);

const saldo = saldoTotalRestante(cartera);
assert.deepEqual(saldo.porMoneda, [
  { moneda: "ARS", aPagar: 3000, aCobrar: 0 },
  { moneda: "USD", aPagar: 0, aCobrar: 800 },
]);
assert.equal(saldo.planIncompleto, false);

assert.deepEqual(saldoTotalRestante(cartera, { tipoOperacion: "alquiler" }).porMoneda, []);
assert.deepEqual(saldoTotalRestante(cartera, { propiedadId: idVenta }).porMoneda, [
  { moneda: "USD", aPagar: 0, aCobrar: 800 },
]);
assert.deepEqual(saldoTotalRestante(cartera, { tipoOperacion: "compra" }).porMoneda, [
  { moneda: "ARS", aPagar: 3000, aCobrar: 0 },
]);
assert.deepEqual(saldoTotalRestante(cartera, { propiedadId: idCompra }).porMoneda, [
  { moneda: "ARS", aPagar: 3000, aCobrar: 0 },
]);

const incompleto = aplicarFicha(BASE_VACIA, {
  propiedad: { ...baseCompra, cantidadCuotas: undefined, montoCuota: undefined },
}, hoy, nuevoId);
assert.equal(saldoTotalRestante(evaluarCartera(incompleto, hoy)).planIncompleto, true);

// Impuestos entran al resumen del mes (a pagar) pero no al saldo total restante.
const conImpuesto = {
  ...datos,
  impuestos: [
    {
      id: "imp-ars",
      propiedadId: idCompra,
      concepto: "Municipal",
      monto: 250,
      moneda: "ARS" as const,
      fechaVencimiento: "2026-01-20",
      pagado: false,
      frecuencia: "unica" as const,
    },
    {
      id: "imp-usd",
      propiedadId: idCompra,
      concepto: "Consular",
      monto: 40,
      moneda: "USD" as const,
      fechaVencimiento: "2026-01-15",
      pagado: false,
      frecuencia: "unica" as const,
    },
  ],
};
const carteraImp = evaluarCartera(conImpuesto, hoy);
assert.deepEqual(resumenDelMes(conImpuesto, hoy, carteraImp), [
  { moneda: "ARS", aPagar: 1250, ventas: 0, alquileres: 250, aCobrar: 250 },
  { moneda: "USD", aPagar: 40, ventas: 400, alquileres: 0, aCobrar: 400 },
]);
assert.deepEqual(saldoTotalRestante(carteraImp).porMoneda, [
  { moneda: "ARS", aPagar: 3000, aCobrar: 0 },
  { moneda: "USD", aPagar: 0, aCobrar: 800 },
]);

console.log("Saldo total restante y resumen del mes: OK");
