import assert from "node:assert/strict";
import { estadoComercialDe, planesDePropiedad, sentidoDeContrato, sinPropiedad } from "../src/domain/contratos";
import { evaluarCartera } from "../src/domain/estadoCuenta";
import { diferenciaCuotasYaPagadas } from "../src/domain/planCuotas";
import { crearRepositorio, migrarDatos } from "../src/storage/migraciones";
import { BASE_VACIA, type BaseDatos, type BaseDatosV1, type Propiedad } from "../src/types/models";

const propiedad: Propiedad = {
  id: "casa",
  titulo: "Casa",
  direccion: "Calle 123",
  estadoPropiedad: "alquilada",
  tipoOperacion: "compra",
  moneda: "USD",
  precioTotal: 2000,
  entregaInicial: 0,
  esFinanciado: true,
  montoCuota: 1000,
  cantidadCuotas: 2,
  fechaInicio: "2026-01-31",
  foto: "fotos/ejemplo.jpg",
  notas: "Conservar",
};
/** Simula v1 sin `moneda` en impuestos; la migración la completa. */
const anterior = {
  propiedades: [propiedad],
  impuestos: [
    { id: "i", propiedadId: "casa", concepto: "Expensas", monto: 50, fechaVencimiento: "2026-01-10", pagado: false },
  ],
  pagos: [
    {
      id: "parcial", propiedadId: "casa", tipo: "cuota", numeroCuota: 1, monto: 250,
      fechaPago: "2026-01-15", medioPago: "Transferencia", nota: "Anticipo",
    },
  ],
} as BaseDatosV1;

async function verificar() {
  const v1 = "cuotix.datos.v1";
  const v2 = "cuotix.datos.v2";
  const memoria = new Map<string, string>();
  const escrituras: string[] = [];
  let sinEspacio = false;
  const repo = crearRepositorio({
    async getItem(clave) { return memoria.get(clave) ?? null; },
    async setItem(clave, valor) {
      if (sinEspacio) throw new Error("Sin espacio");
      escrituras.push(clave);
      memoria.set(clave, valor);
    },
    async removeItem(clave) { escrituras.push(clave); memoria.delete(clave); },
  });

  assert.deepEqual(await repo.cargarDatos(), BASE_VACIA);
  memoria.set(v1, '{"propiedades":"ilegible"}');
  await assert.rejects(repo.cargarDatos());
  const original = JSON.stringify({ ...anterior, datoExtra: "conservar" }, null, 2);
  memoria.set(v1, original);
  const datos = await repo.cargarDatos();
  const impuestosMigrados = anterior.impuestos.map((item) => ({
    ...item,
    moneda: "USD" as const,
    frecuencia: "unica" as const,
  }));
  assert.deepEqual(datos, { ...BASE_VACIA, ...anterior, impuestos: impuestosMigrados, datoExtra: "conservar" });
  assert.deepEqual(migrarDatos(datos), datos);
  assert.equal(datos.impuestos[0].moneda, "USD");
  assert.equal(datos.impuestos[0].frecuencia, "unica");
  assert.deepEqual(migrarDatos(datos), migrarDatos(migrarDatos(datos)), "migración idempotente");
  assert.deepEqual(escrituras, []);
  assert.equal(estadoComercialDe(propiedad), "alquilada");
  assert.equal(estadoComercialDe({ ...propiedad, estadoPropiedad: "en_financiacion" }), undefined);
  assert.equal(sentidoDeContrato("venta"), "ingreso");
  assert.equal(planesDePropiedad(datos, propiedad).length, 1);

  const conAlquiler: BaseDatos = {
    ...datos,
    personas: [{ id: "persona", nombre: "Inquilino" }],
    contratos: [{
      id: "alquiler", tipo: "alquiler", propiedadId: "casa", personaId: "persona", moneda: "ARS",
      montoTotal: 120000, montoMensual: 120000, cantidadCuotas: 1, fechaInicio: "2026-01-01", diaVencimiento: 10,
    }],
    cuotas: [{ id: "alquiler-1", contratoId: "alquiler", numero: 1, monto: 120000, fechaVencimiento: "2026-01-10" }],
    pagos: [...datos.pagos, { ...datos.pagos[0], id: "cobro", cuotaId: "alquiler-1", monto: 120000 }],
  };
  sinEspacio = true;
  await assert.rejects(repo.guardarDatos(conAlquiler), /Sin espacio/);
  assert.equal(memoria.has(v2), false);
  assert.equal(memoria.get(v1), original);
  assert.deepEqual(await repo.cargarDatos(), datos);
  sinEspacio = false;
  await repo.guardarDatos(conAlquiler);
  const recargados = await repo.cargarDatos();
  assert.equal(memoria.get(v1), original);
  assert.deepEqual(escrituras, [v2]);
  assert.deepEqual(recargados, migrarDatos(conAlquiler));
  assert.equal((recargados.contratos[0] as { frecuenciaAjuste?: number }).frecuenciaAjuste, 0);
  assert.equal((recargados.contratos[0] as { fechaUltimoAjuste?: string }).fechaUltimoAjuste, "2026-01-01");
  const planes = planesDePropiedad(recargados, propiedad);
  assert.deepEqual(planes.map((p) => [p.tipo, p.sentido, p.moneda]), [
    ["compra", "egreso", "USD"],
    ["alquiler", "ingreso", "ARS"],
  ]);
  const resumen = evaluarCartera(recargados, "2026-01-15").porId.casa;
  assert.equal(resumen.cuotas[0].pendiente, 750);
  assert.equal(resumen.saldoCuotas, 1750);
  const ajuste = diferenciaCuotasYaPagadas({
    propiedadId: "casa", montoCuota: 1000, pagadas: 1, pagos: recargados.pagos, fechaPago: "2026-01-15",
  });
  assert.equal(ajuste.agregar[0].monto, 750);
  assert.deepEqual(sinPropiedad(recargados, "otra"), recargados);
  assert.deepEqual(sinPropiedad(recargados, "casa"), {
    ...BASE_VACIA, personas: recargados.personas, datoExtra: "conservar",
  });

  // Dos contratos nuevos, ambos con cuota 1, sin plan anterior en la ficha.
  const ficha = { ...propiedad, esFinanciado: false };
  const dosContratos: BaseDatos = {
    ...recargados,
    propiedades: [ficha],
    personas: [...recargados.personas, { id: "vendedor", nombre: "Vendedor" }],
    contratos: [...recargados.contratos, {
      id: "compra", tipo: "compra", propiedadId: "casa", personaId: "vendedor", moneda: "USD",
      montoTotal: 2000, entregaInicial: 1000, montoCuota: 1000, cantidadCuotas: 1,
      fechaInicio: "2026-01-01", primerVencimiento: "2026-01-31",
    }],
    cuotas: [...recargados.cuotas, {
      id: "compra-1", contratoId: "compra", numero: 1, monto: 1000, fechaVencimiento: "2026-01-31",
    }],
    pagos: recargados.pagos.filter((pago) => pago.cuotaId),
  };
  const independientes = planesDePropiedad(dosContratos, ficha);
  assert.deepEqual(independientes.map((p) => [p.sentido, p.cuotas.map((c) => c.monto)]), [
    ["ingreso", [120000]],
    ["egreso", [1000]],
  ]);

  // Una v2 ilegible no se reemplaza por una cartera vacía ni por una v1 desactualizada.
  for (const invalido of ["{", '{"version":3}', '{"version":2,"propiedades":[]}']) {
    memoria.set(v2, invalido);
    await assert.rejects(repo.cargarDatos());
    assert.equal(memoria.get(v2), invalido);
  }
  assert.deepEqual(escrituras, [v2]);
  await repo.borrarDatos();
  assert.equal(memoria.size, 0);
  assert.deepEqual(await repo.cargarDatos(), BASE_VACIA);
  console.log("Migraciones y coexistencia de planes: OK");
}

void verificar();
