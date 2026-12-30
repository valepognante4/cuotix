import assert from "node:assert/strict";
import { propiedadesDeOperacion } from "../src/domain/estadoCuenta";
import {
  conceptoAvisoPago,
  mesVencimientosAlDia,
  textoSinPropiedadesVencimientos,
  tituloAvisoPago,
} from "../src/domain/format";
import { BASE_VACIA, type Contrato, type Propiedad } from "../src/types/models";

const compra: Propiedad = {
  id: "c1",
  titulo: "Casa",
  direccion: "Calle 1",
  tipoOperacion: "compra",
  estadoPropiedad: "en_financiacion",
  moneda: "USD",
  precioTotal: 100_000,
  entregaInicial: 10_000,
  esFinanciado: true,
  fechaInicio: "2026-01-01",
  notas: "",
};

const alquilerEnCompra: Contrato = {
  id: "alq-1",
  propiedadId: "c1",
  personaId: "p1",
  tipo: "alquiler",
  moneda: "ARS",
  montoMensual: 100_000,
  diaVencimiento: 10,
  fechaInicio: "2026-01-01",
  cantidadCuotas: 12,
  montoTotal: 1_200_000,
};

assert.equal(textoSinPropiedadesVencimientos(null), "Todavía no cargaste propiedades");
assert.equal(textoSinPropiedadesVencimientos("compra"), "No hay propiedades de compra cargadas");
assert.equal(textoSinPropiedadesVencimientos("venta"), "No hay propiedades de venta cargadas");
assert.equal(textoSinPropiedadesVencimientos("alquiler"), "No hay propiedades de alquiler cargadas");

assert.equal(mesVencimientosAlDia(false, 0, 0), false, "sin propiedades no está al día");
assert.equal(mesVencimientosAlDia(true, 0, 0), true, "con propiedades y sin pendientes sí");
assert.equal(mesVencimientosAlDia(true, 1, 0), false, "con pendientes este mes no");
assert.equal(mesVencimientosAlDia(true, 0, 2), false, "con atrasados previos no");

assert.equal(propiedadesDeOperacion(BASE_VACIA, null).length, 0);
assert.equal(propiedadesDeOperacion({ ...BASE_VACIA, propiedades: [compra] }, "venta").length, 0);
assert.equal(propiedadesDeOperacion({ ...BASE_VACIA, propiedades: [compra] }, "compra").length, 1);
assert.equal(
  propiedadesDeOperacion({ ...BASE_VACIA, propiedades: [compra] }, "alquiler").length,
  0,
  "una compra sola no cuenta como alquiler",
);
assert.equal(
  propiedadesDeOperacion(
    { ...BASE_VACIA, propiedades: [compra], contratos: [alquilerEnCompra] },
    "alquiler",
  ).length,
  1,
  "una compra con contrato de alquiler entra en el filtro Alquiler",
);

assert.equal(tituloAvisoPago(false), "¡Pago registrado!");
assert.equal(tituloAvisoPago(true), "¡Cobro registrado!");
assert.equal(conceptoAvisoPago({ tipo: "cuota", tipoOperacion: "compra", numeroCuota: 12 }), "Cuota 12");
assert.equal(
  conceptoAvisoPago({ tipo: "cuota", tipoOperacion: "alquiler", fechaVencimiento: "2027-01-10" }),
  "Alquiler · Enero 2027",
);
assert.equal(conceptoAvisoPago({ tipo: "impuesto", conceptoImpuesto: "Municipal" }), "Impuesto · Municipal");

console.log("verificar-vencimientos-vacio: ok");
