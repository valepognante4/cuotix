import assert from "node:assert/strict";
import { aplicarFicha } from "../src/domain/alquileres";
import { sumarEnMoneda, totalesVista } from "../src/domain/cotizacion";
import {
  conceptoListaInicio,
  evaluarCartera,
  itemsResumenDelMes,
  resumenDelMes,
} from "../src/domain/estadoCuenta";
import { redondearMoneda } from "../src/domain/format";
import { BASE_VACIA, type Propiedad } from "../src/types/models";

let secuencia = 0;
const nuevoId = () => `id-${++secuencia}`;
const hoy = "2026-01-20";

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
  fechaInicio: "2026-01-10",
  notas: "",
};

let datos = aplicarFicha(BASE_VACIA, { propiedad: baseCompra }, hoy, nuevoId);
const idCompra = datos.propiedades[0]!.id;
datos = aplicarFicha(
  datos,
  {
    propiedad: {
      ...baseCompra,
      titulo: "Venta",
      tipoOperacion: "venta",
      moneda: "USD",
      montoCuota: 400,
      cantidadCuotas: 2,
      fechaInicio: "2026-01-25",
    },
    persona: { nombre: "Comprador" },
  },
  hoy,
  nuevoId,
);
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
      fechaInicio: "2026-01-05",
    },
    persona: { nombre: "Inquilino", telefono: "11111111", dni: "30111222" },
    alquiler: { montoMensual: 250, diaVencimiento: 5 },
  },
  hoy,
  nuevoId,
);

datos = {
  ...datos,
  impuestos: [
    {
      id: "imp-atrasado",
      propiedadId: idCompra,
      concepto: "Municipal",
      monto: 80,
      moneda: "ARS",
      fechaVencimiento: "2026-01-08",
      pagado: false,
      frecuencia: "unica",
    },
    {
      id: "imp-proximo",
      propiedadId: idCompra,
      concepto: "Rentas",
      monto: 40,
      moneda: "ARS",
      fechaVencimiento: "2026-01-28",
      pagado: false,
      frecuencia: "unica",
    },
  ],
};

const cartera = evaluarCartera(datos, hoy);
const mes = resumenDelMes(datos, hoy, cartera);
const listas = itemsResumenDelMes(datos, hoy, cartera);

function suma(items: { monto: number; moneda: "ARS" | "USD" }[], moneda: "ARS" | "USD") {
  return redondearMoneda(items.filter((item) => item.moneda === moneda).reduce((total, item) => total + item.monto, 0));
}

for (const linea of mes) {
  assert.equal(suma(listas.aPagar, linea.moneda), linea.aPagar, `a pagar ${linea.moneda} coincide con Inicio`);
  assert.equal(suma(listas.aCobrar, linea.moneda), linea.aCobrar, `a cobrar ${linea.moneda} coincide con Inicio`);
  assert.equal(redondearMoneda(linea.ventas + linea.alquileres), linea.aCobrar, `ventas + alquileres = a cobrar ${linea.moneda}`);
}

assert.ok(listas.aPagar.some((item) => item.tipo === "cuota"));
assert.ok(listas.aPagar.some((item) => item.tipo === "impuesto"));
assert.ok(listas.aCobrar.some((item) => item.tipoOperacion === "venta"));
assert.ok(listas.aCobrar.some((item) => item.tipoOperacion === "alquiler"));
const ventasLista = listas.aCobrar.filter((item) => item.tipoOperacion === "venta");
const alquileresLista = listas.aCobrar.filter((item) => item.tipoOperacion === "alquiler");
assert.equal(ventasLista.every((item) => item.tipoOperacion === "venta"), true);
assert.equal(alquileresLista.every((item) => item.tipoOperacion === "alquiler"), true);
for (const linea of mes) {
  assert.equal(suma(ventasLista, linea.moneda), linea.ventas, `ventas ${linea.moneda} coincide con Inicio`);
  assert.equal(suma(alquileresLista, linea.moneda), linea.alquileres, `alquileres ${linea.moneda} coincide con Inicio`);
}
assert.equal(listas.aPagar.every((item) => item.sentido === "egreso"), true);
assert.equal(listas.aCobrar.every((item) => item.sentido === "ingreso"), true);

const atrasadosPagar = listas.aPagar.filter((item) => item.diasHastaVencimiento < 0);
const restoPagar = listas.aPagar.filter((item) => item.diasHastaVencimiento >= 0);
assert.ok(atrasadosPagar.length > 0);
assert.deepEqual(
  listas.aPagar.map((item) => item.diasHastaVencimiento < 0),
  [...atrasadosPagar, ...restoPagar].map((item) => item.diasHastaVencimiento < 0),
);
assert.ok(listas.aCobrar[0]!.diasHastaVencimiento < 0, "el alquiler vencido va primero");

assert.equal(conceptoListaInicio(listas.aPagar.find((item) => item.tipo === "impuesto")!), "Impuesto · Municipal");
assert.match(conceptoListaInicio(listas.aPagar.find((item) => item.tipo === "cuota")!), /^Cuota/);

const cotizacion = { tipo: "oficial" as const, venta: 1000, fechaActualizacion: "2026-01-20", origen: "api" as const };
const vista = totalesVista(mes, "ARS", cotizacion);
const vistaVentas = sumarEnMoneda(
  mes.filter((linea) => linea.ventas > 0).map((linea) => ({ monto: linea.ventas, moneda: linea.moneda })),
  "ARS",
  cotizacion,
);
const vistaAlquileres = sumarEnMoneda(
  mes.filter((linea) => linea.alquileres > 0).map((linea) => ({ monto: linea.alquileres, moneda: linea.moneda })),
  "ARS",
  cotizacion,
);
assert.equal(vista.aPagar.total, suma(listas.aPagar, "ARS") + suma(listas.aPagar, "USD") * 1000);
assert.equal(vistaVentas.huboConversion, true);
assert.equal(vistaVentas.total, suma(ventasLista, "ARS") + suma(ventasLista, "USD") * 1000);
assert.equal(vistaAlquileres.total, suma(alquileresLista, "ARS") + suma(alquileresLista, "USD") * 1000);

const sinCotizacion = totalesVista(mes, "ARS", null);
assert.equal(sinCotizacion.aCobrar.huboConversion, false);
assert.ok(sinCotizacion.aCobrar.omitidos.some((item) => item.moneda === "USD"));

console.log("verificar-lista-inicio: ok");
