import assert from "node:assert/strict";
import { aplicarFicha, calendarioAlquiler, ErrorFicha, renovarAlquileres } from "../src/domain/alquileres";
import { ErrorCobro, verificarCobro } from "../src/domain/contratos";
import { evaluarCartera, proximosVencimientos, resumenDelMes } from "../src/domain/estadoCuenta";
import { claveMesSiguiente, enAgendaCorta } from "../src/domain/fechas";
import { migrarDatos } from "../src/storage/migraciones";
import { BASE_VACIA, type BaseDatos, type Pago, type Propiedad } from "../src/types/models";

let secuencia = 0;
const nuevoId = () => `id-${++secuencia}`;
const hoy = "2026-01-05";
const condiciones = { montoMensual: 1000.50, diaVencimiento: 31, depositoGarantia: 800, ajusteCadaMeses: 3 };
const persona = { nombre: "Ana", telefono: "12345678", dni: "12345678" };
const propiedad: Propiedad = {
  id: "casa", titulo: "Casa", direccion: "Calle 1", estadoPropiedad: "alquilada",
  tipoOperacion: "compra", esFinanciado: true, moneda: "ARS", precioTotal: 3000, entregaInicial: 0,
  montoCuota: 1000, cantidadCuotas: 3, fechaInicio: "2026-01-01", notas: "Original", foto: "fotos/casa.jpg",
};
const pago: Pago = {
  id: "p1", propiedadId: propiedad.id, numeroCuota: 1, tipo: "cuota", monto: 200,
  fechaPago: hoy, medioPago: "Efectivo", nota: "Parcial",
};
const alquiler = { ...propiedad, tipoOperacion: "alquiler" as const, esFinanciado: false };
const entrada = { propiedad: alquiler, persona, alquiler: condiciones };
const nuevo = aplicarFicha(BASE_VACIA, entrada, hoy, nuevoId);
assert.equal(nuevo.cuotas.length, 12);
assert.equal(nuevo.personas[0].dni, persona.dni);
assert.equal(nuevo.contratos.length, 1);
assert.deepEqual(nuevo.cuotas.slice(0, 3).map((c) => c.fechaVencimiento), ["2026-01-31", "2026-02-28", "2026-03-31"]);
assert.deepEqual(resumenDelMes(nuevo, hoy), [
  { moneda: "ARS", aPagar: 0, ventas: 0, alquileres: 1000.50, aCobrar: 1000.50 },
]);
assert.equal(proximosVencimientos(nuevo, hoy)[0].sentido, "ingreso");
assert.equal(claveMesSiguiente("2026-01-05"), "2026-02");
assert.equal(enAgendaCorta("2026-02-28", "2026-01-05"), true);
assert.equal(enAgendaCorta("2026-03-31", "2026-01-05"), false);
const carteraCorta = evaluarCartera(nuevo, hoy);
assert.ok(
  carteraCorta.general.masAdelante.every(
    (item) => item.tipoOperacion !== "alquiler" || enAgendaCorta(item.fechaVencimiento, hoy),
  ),
  "alquileres en agenda solo hasta el mes siguiente",
);
const idAlquiler = nuevo.propiedades[0]!.id;
assert.equal(
  carteraCorta.porId[idAlquiler]?.futuros.length,
  12,
  "la ventana interna de 12 meses se conserva en porId",
);
assert.ok(
  (carteraCorta.general.masAdelante.filter((i) => i.propiedadId === idAlquiler).length ?? 0) <= 2,
  "en la agenda pública el alquiler no pasa del mes siguiente",
);
const renovado = renovarAlquileres(nuevo, "2027-03-01");
assert.equal(renovado.cuotas.length, 24, "conserva históricos y completa 12 meses desde hoy");
assert.deepEqual(renovado.cuotas.slice(0, 12), nuevo.cuotas);
assert.equal(renovarAlquileres(renovado, "2027-03-01"), renovado);
assert.equal(new Set(renovado.cuotas.map((c) => c.id)).size, 24);
assert.deepEqual(
  renovado.cuotas.slice(12).map((c) => c.fechaVencimiento),
  [
    "2027-03-31",
    "2027-04-30",
    "2027-05-31",
    "2027-06-30",
    "2027-07-31",
    "2027-08-31",
    "2027-09-30",
    "2027-10-31",
    "2027-11-30",
    "2027-12-31",
    "2028-01-31",
    "2028-02-29",
  ],
);
assert.equal(resumenDelMes(nuevo, "2027-03-01")[0].alquileres, 1000.50);

const plazo = { ...condiciones, id: "a", fechaInicio: "2028-01-31", fechaFin: "2028-02-29" };
assert.deepEqual(calendarioAlquiler(plazo, hoy).map((c) => c.fechaVencimiento), ["2028-01-31", "2028-02-29"]);
assert.deepEqual(calendarioAlquiler({ ...plazo, diaVencimiento: 10 }, hoy).map((c) => c.fechaVencimiento), ["2028-02-10"]);
const finito = aplicarFicha(BASE_VACIA, { ...entrada, alquiler: { ...condiciones, fechaFin: "2026-03-30" } }, hoy, nuevoId);
assert.equal(renovarAlquileres(finito, "2027-01-01").cuotas.length, 2);

// Corregir una compra no cambia su identidad ni pierde pagos, fotos o impuestos.
const original = migrarDatos({
  propiedades: [propiedad], pagos: [pago],
  impuestos: [{ id: "i", propiedadId: "casa", concepto: "Rentas", monto: 100, fechaVencimiento: hoy, pagado: false }],
});
const copia = JSON.stringify(original);
assert.equal(resumenDelMes(original, hoy)[0].aPagar, 900);
assert.equal(original.impuestos[0].moneda, "ARS");
const corregido = aplicarFicha(original, { ...entrada, id: propiedad.id }, hoy, nuevoId);
assert.equal(JSON.stringify(original), copia);
assert.equal(corregido.propiedades[0].foto, propiedad.foto);
assert.deepEqual(corregido.impuestos, original.impuestos);
assert.deepEqual(corregido.pagos[0], { ...pago, cuotaId: corregido.cuotas[0].id });
assert.equal(resumenDelMes(corregido, hoy)[0].alquileres, 800.50);
assert.equal(resumenDelMes(corregido, hoy)[0].aPagar, 100);
const editado = aplicarFicha(corregido, {
  ...entrada, id: propiedad.id, alquiler: { ...condiciones, diaVencimiento: 15 },
}, hoy, nuevoId);
assert.equal(editado.contratos.length, 1);
assert.equal(editado.personas.length, 1);
assert.equal(editado.cuotas[0].fechaVencimiento, "2026-01-15");
assert.equal(editado.cuotas[0].id, corregido.cuotas[0].id);
const cobrado: BaseDatos = {
  ...editado, pagos: [...editado.pagos, { ...editado.pagos[0], id: "p2", monto: 800.50 }],
};
assert.equal(evaluarCartera(cobrado, hoy).porId.casa.cuotas[0].pagada, true);
assert.deepEqual(resumenDelMes(cobrado, hoy), [
  { moneda: "ARS", aPagar: 100, ventas: 0, alquileres: 0, aCobrar: 0 },
]);
assert.doesNotThrow(() => verificarCobro(editado, cobrado.pagos[1]));
assert.throws(() => verificarCobro(editado, { ...cobrado.pagos[1], monto: 800.51 }), ErrorCobro);
assert.throws(() => verificarCobro(cobrado, cobrado.pagos[1]), ErrorCobro);
assert.throws(() => aplicarFicha(cobrado, {
  ...entrada, id: propiedad.id, propiedad: { ...alquiler, moneda: "USD" },
}, hoy, nuevoId), ErrorFicha);

const venta = aplicarFicha(corregido, {
  propiedad: { ...propiedad, tipoOperacion: "venta", montoCuota: 500 }, persona: { nombre: "Comprador" },
}, hoy, nuevoId);
const mixto = aplicarFicha(venta, {
  propiedad: { ...propiedad, moneda: "USD" }, persona: { nombre: "Vendedor" },
}, hoy, nuevoId);
assert.deepEqual(resumenDelMes(migrarDatos(JSON.parse(JSON.stringify(mixto))), hoy), [
  { moneda: "ARS", aPagar: 100, ventas: 500, alquileres: 800.50, aCobrar: 1300.50 },
  { moneda: "USD", aPagar: 1000, ventas: 0, alquileres: 0, aCobrar: 0 },
]);

// Una compra real y un alquiler simultáneos en una ficha no se compensan entre sí.
const compraReal = { ...original, propiedades: [{ ...propiedad, moneda: "USD" as const }] };
const paralelo = { ...entrada, id: propiedad.id, conservarCompra: true };
const simultaneos = aplicarFicha(compraReal, paralelo, hoy, nuevoId);
assert.deepEqual(simultaneos.pagos, original.pagos);
assert.equal(simultaneos.propiedades[0].tipoOperacion, "compra");
assert.equal(simultaneos.propiedades[0].moneda, "USD");
assert.deepEqual(resumenDelMes(simultaneos, hoy), [
  { moneda: "ARS", aPagar: 100, ventas: 0, alquileres: 1000.50, aCobrar: 1000.50 },
  { moneda: "USD", aPagar: 800, ventas: 0, alquileres: 0, aCobrar: 0 },
]);
const reeditado = aplicarFicha(simultaneos, paralelo, hoy, nuevoId);
assert.deepEqual(reeditado.contratos, simultaneos.contratos);
assert.deepEqual(reeditado.cuotas, simultaneos.cuotas);
assert.deepEqual(reeditado.personas, simultaneos.personas);
const cobroParalelo = { ...pago, id: "p3", cuotaId: reeditado.cuotas[0].id, monto: 600 };
const conCobro = { ...reeditado, pagos: [...reeditado.pagos, cobroParalelo] };
const compraEditada = aplicarFicha(conCobro, {
  id: propiedad.id, propiedad: conCobro.propiedades[0], persona: { nombre: "Vendedor" },
}, hoy, nuevoId);
assert.deepEqual(resumenDelMes(compraEditada, hoy), [
  { moneda: "ARS", aPagar: 100, ventas: 0, alquileres: 400.50, aCobrar: 400.50 },
  { moneda: "USD", aPagar: 800, ventas: 0, alquileres: 0, aCobrar: 0 },
]);
assert.throws(() => aplicarFicha(compraEditada, {
  ...paralelo, alquiler: { ...condiciones, fechaFin: "2026-01-30" },
}, hoy, nuevoId), ErrorFicha);
console.log("Alquileres, reclasificación y cobros por moneda: OK");
