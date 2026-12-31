import assert from "node:assert/strict";
import {
  calcularAjusteIcl,
  calcularAjusteIclManual,
  resolverIclParaFecha,
} from "../src/domain/ajusteAlquiler";
import {
  cacheIclFresca,
  cacheIclValida,
  coeficienteIcl,
  fusionarSerieIcl,
  parsearRespuestaIclBcra,
  porcentajeDesdeCoeficiente,
  serieCubreRango,
  urlIclBcra,
} from "../src/domain/icl";
import { avisoIclVisible, consultarSerieIcl, mensajeFalloIcl } from "../src/services/icl";
import { fechaCortaDesdeInstante } from "../src/domain/format";

const muestraBcra = {
  status: 200,
  metadata: { resultset: { count: 4, offset: 0, limit: 1000 } },
  results: [
    {
      idVariable: 40,
      detalle: [
        { fecha: "2026-04-01", valor: 125 },
        { fecha: "2026-03-01", valor: 120 },
        { fecha: "2026-01-15", valor: 110 },
        { fecha: "2026-01-01", valor: 100 },
      ],
    },
  ],
};

const serie = parsearRespuestaIclBcra(muestraBcra);
assert.ok(serie);
assert.equal(serie.length, 4);
assert.equal(serie[0]?.fecha, "2026-01-01");
assert.equal(serie[3]?.valor, 125);

assert.ok(serieCubreRango(serie, "2026-01-15", "2026-04-10"));
assert.equal(serieCubreRango(serie, "2025-12-01", "2026-04-10"), false);

const feriado = resolverIclParaFecha(serie, "2026-04-10");
assert.deepEqual(feriado, { valor: 125, fechaUsada: "2026-04-01", aproximado: true });

const calc = calcularAjusteIcl({
  montoActual: 100_000,
  fechaUltimoAjuste: "2026-01-15",
  fechaAjuste: "2026-04-10",
  serieIcl: serie,
});
assert.ok(!("error" in calc));
assert.equal(calc.montoSugerido, 113_636.36);

const manual = calcularAjusteIclManual({
  montoActual: 100_000,
  iclAnterior: 110,
  iclNuevo: 125,
});
assert.ok(!("error" in manual));
assert.equal(manual.montoSugerido, 113_636.36);

const coef = coeficienteIcl(110, 125);
assert.ok(coef != null);
assert.equal(Number(porcentajeDesdeCoeficiente(coef)!.toFixed(4)), 13.6364);

assert.match(urlIclBcra("2026-01-01", "2026-04-10"), /monetarias\/40\?/);

const cache = cacheIclValida({
  actualizadoEn: new Date().toISOString(),
  puntos: serie,
});
assert.ok(cache);
assert.equal(cacheIclFresca(cache), true);
assert.equal(
  cacheIclFresca({ ...cache, actualizadoEn: new Date(Date.now() - 13 * 60 * 60 * 1000).toISOString() }),
  false,
);

const fusion = fusionarSerieIcl(serie, [{ fecha: "2026-04-01", valor: 126 }, { fecha: "2026-05-01", valor: 130 }]);
assert.equal(fusion.find((p) => p.fecha === "2026-04-01")?.valor, 126);
assert.equal(fusion.at(-1)?.fecha, "2026-05-01");

type Memoria = { store: Map<string, string> };
function storageMemoria(): Memoria & {
  getItem: (k: string) => Promise<string | null>;
  setItem: (k: string, v: string) => Promise<void>;
  removeItem: (k: string) => Promise<void>;
} {
  const store = new Map<string, string>();
  return {
    store,
    getItem: async (k) => store.get(k) ?? null,
    setItem: async (k, v) => {
      store.set(k, v);
    },
    removeItem: async (k) => {
      store.delete(k);
    },
  };
}

async function main() {
  const memoria = storageMemoria();
  const fetchOk: typeof fetch = async () =>
    ({
      ok: true,
      status: 200,
      text: async () => JSON.stringify(muestraBcra),
    }) as Response;

  const conRed = await consultarSerieIcl("2026-01-01", "2026-04-10", {
    fetchImpl: fetchOk,
    storage: memoria,
    ahora: Date.now(),
  });
  assert.equal(conRed.ok, true);
  assert.equal(conRed.origen, "api");
  assert.ok(conRed.serie.length >= 4);

  const desdeCache = await consultarSerieIcl("2026-01-01", "2026-04-10", {
    fetchImpl: async () => {
      throw new Error("no debería llamar a la red");
    },
    storage: memoria,
    ahora: Date.now(),
  });
  assert.equal(desdeCache.ok, true);
  assert.equal(desdeCache.origen, "cache");

  const fetchFail: typeof fetch = async () => {
    throw new Error("Network request failed");
  };
  const sinRedConCache = await consultarSerieIcl("2026-01-01", "2026-04-10", {
    fetchImpl: fetchFail,
    storage: memoria,
    ahora: Date.now() + 13 * 60 * 60 * 1000,
    forzarRed: true,
  });
  assert.equal(sinRedConCache.ok, false);
  assert.equal(sinRedConCache.cubreRango, true);
  assert.ok(sinRedConCache.serie.length >= 4);
  assert.equal(
    sinRedConCache.error,
    mensajeFalloIcl(true, sinRedConCache.actualizadoEn),
  );
  assert.match(sinRedConCache.error, /^No pudimos actualizar el índice\. Usamos el último guardado, del \d{2}\/\d{2}\/\d{4}\. Revisá el monto antes de confirmar\.$/);
  assert.equal(/fetch|canceled|Network|HTTP|caché local/i.test(sinRedConCache.error), false);

  const fetchCancelado: typeof fetch = async () => {
    throw new Error("fetch failed: Fetch request has been canceled");
  };
  const canceladoConCache = await consultarSerieIcl("2026-01-01", "2026-04-10", {
    fetchImpl: fetchCancelado,
    storage: memoria,
    ahora: Date.now() + 13 * 60 * 60 * 1000,
    forzarRed: true,
  });
  assert.equal(canceladoConCache.ok, false);
  assert.equal(canceladoConCache.cubreRango, true);
  assert.equal(/fetch|canceled|Fetch/i.test(canceladoConCache.error), false);
  assert.equal(
    avisoIclVisible("fetch failed: Fetch request has been canceled", true, canceladoConCache.actualizadoEn),
    canceladoConCache.error,
  );
  assert.equal(
    avisoIclVisible("fetch failed: Fetch request has been canceled Usamos la caché local.", false),
    "No pudimos consultar el índice. Probá de nuevo más tarde o cargalo a mano.",
  );

  const vacio = storageMemoria();
  const sinRedSinCache = await consultarSerieIcl("2026-01-01", "2026-04-10", {
    fetchImpl: fetchFail,
    storage: vacio,
    forzarRed: true,
  });
  assert.equal(sinRedSinCache.ok, false);
  assert.equal(sinRedSinCache.cubreRango, false);
  assert.equal(sinRedSinCache.serie.length, 0);
  assert.equal(sinRedSinCache.error, "No pudimos consultar el índice. Probá de nuevo más tarde o cargalo a mano.");

  const cacheFueraDeRango = storageMemoria();
  await cacheFueraDeRango.setItem(
    "cuotix.icl.v1",
    JSON.stringify({
      actualizadoEn: new Date().toISOString(),
      puntos: [{ fecha: "2026-06-01", valor: 140 }],
    }),
  );
  const sinCobertura = await consultarSerieIcl("2026-01-01", "2026-04-10", {
    fetchImpl: fetchFail,
    storage: cacheFueraDeRango,
    forzarRed: true,
  });
  assert.equal(sinCobertura.ok, false);
  assert.equal(sinCobertura.cubreRango, false);
  assert.equal(sinCobertura.serie.length, 0);
  assert.equal(sinCobertura.error, "No pudimos consultar el índice. Probá de nuevo más tarde o cargalo a mano.");
  assert.equal(fechaCortaDesdeInstante("no-es-fecha"), "");

  console.log("ICL (API BCRA + caché + fallback): OK");
}

void main();
