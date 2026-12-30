import assert from "node:assert/strict";
import { proximaFechaAjuste } from "../src/domain/ajusteAlquiler";
import {
  avisosAjusteAProgramar,
  fechaALasNueve,
  identificadorAvisoAjuste,
  textoAvisoAjuste,
} from "../src/domain/notificacionesAjuste";
import { BASE_VACIA, type BaseDatos, type ContratoAlquiler } from "../src/types/models";

function alquiler(parcial: Partial<ContratoAlquiler> & Pick<ContratoAlquiler, "id" | "propiedadId">): ContratoAlquiler {
  return {
    tipo: "alquiler",
    personaId: "p1",
    moneda: "ARS",
    fechaInicio: "2026-08-01",
    cantidadCuotas: 12,
    montoTotal: 3_000_000,
    montoMensual: 250_000,
    diaVencimiento: 10,
    frecuenciaAjuste: 3,
    fechaUltimoAjuste: "2026-08-01",
    fechaProximoAjuste: "2026-11-10",
    estadoAlquiler: "activo",
    ...parcial,
  };
}

function baseCon(...contratos: ContratoAlquiler[]): BaseDatos {
  return { ...BASE_VACIA, contratos };
}

assert.equal(proximaFechaAjuste("2026-08-01", 3), "2026-11-01");
assert.equal(proximaFechaAjuste("2026-08-01", 3, 1), "2026-11-01");
assert.equal(
  proximaFechaAjuste("2026-08-01", 3, 10),
  "2026-11-10",
  "el día de cobro 10 corre el ajuste al 10/11",
);

const ahora = new Date(2026, 9, 1, 8, 0, 0, 0);
const avisos = avisosAjusteAProgramar(baseCon(alquiler({ id: "c1", propiedadId: "prop-1" })), ahora);
assert.equal(avisos.length, 2);
assert.equal(avisos[0]?.identificador, identificadorAvisoAjuste("c1", "antes"));
assert.equal(avisos[1]?.identificador, identificadorAvisoAjuste("c1", "dia"));
assert.equal(avisos[0]?.cuando.getTime(), fechaALasNueve("2026-11-03")?.getTime());
assert.equal(avisos[1]?.cuando.getTime(), fechaALasNueve("2026-11-10")?.getTime());
assert.equal(avisos[0]?.propiedadId, "prop-1");

for (const aviso of avisos) {
  assert.equal(aviso.titulo.includes("250"), false);
  assert.equal(aviso.cuerpo.includes("250"), false);
  assert.equal(/\d/.test(aviso.cuerpo), false);
  assert.equal(aviso.cuerpo.includes("Dto"), false);
}

assert.deepEqual(textoAvisoAjuste("antes"), {
  titulo: "📅 Ajuste en 7 días",
  cuerpo: "Un alquiler se actualiza la semana que viene. Tocá para revisarlo.",
});
assert.deepEqual(textoAvisoAjuste("dia"), {
  titulo: "🔔 Hoy toca ajustar un alquiler",
  cuerpo: "Revisá el nuevo monto y confirmalo.",
});

const despuesDelAvisoPrevio = new Date(2026, 10, 3, 9, 0, 1, 0);
const soloDia = avisosAjusteAProgramar(
  baseCon(alquiler({ id: "c1", propiedadId: "prop-1" })),
  despuesDelAvisoPrevio,
);
assert.equal(soloDia.length, 1);
assert.equal(soloDia[0]?.tipo, "dia");

const despuesDelDia = new Date(2026, 10, 10, 9, 0, 1, 0);
assert.equal(
  avisosAjusteAProgramar(baseCon(alquiler({ id: "c1", propiedadId: "prop-1" })), despuesDelDia).length,
  0,
);

assert.equal(
  avisosAjusteAProgramar(
    baseCon(alquiler({ id: "c1", propiedadId: "prop-1", estadoAlquiler: "pausado" })),
    ahora,
  ).length,
  0,
);
assert.equal(
  avisosAjusteAProgramar(
    baseCon(alquiler({ id: "c1", propiedadId: "prop-1", estadoAlquiler: "terminado" })),
    ahora,
  ).length,
  0,
);
assert.equal(
  avisosAjusteAProgramar(
    baseCon(alquiler({ id: "c1", propiedadId: "prop-1", frecuenciaAjuste: 0, fechaProximoAjuste: undefined })),
    ahora,
  ).length,
  0,
);

const dos = avisosAjusteAProgramar(
  baseCon(
    alquiler({ id: "c1", propiedadId: "prop-1" }),
    alquiler({ id: "c2", propiedadId: "prop-2", fechaProximoAjuste: "2026-12-10" }),
  ),
  ahora,
);
assert.equal(dos.length, 4);
assert.equal(new Set(dos.map((item) => item.identificador)).size, 4);

console.log("verificar-notificaciones-ajuste: ok");
