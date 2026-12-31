import AsyncStorage from "@react-native-async-storage/async-storage";
import type { PuntoIcl } from "../domain/ajusteAlquiler";
import {
  cacheIclFresca,
  cacheIclValida,
  fusionarSerieIcl,
  metadataCountIclBcra,
  parsearRespuestaIclBcra,
  serieCubreRango,
  urlIclBcra,
  type CacheIcl,
  LIMIT_ICL_BCRA,
} from "../domain/icl";
import { esFechaISO } from "../domain/fechas";
import { fechaCortaDesdeInstante } from "../domain/format";

const CLAVE = "cuotix.icl.v1";
const TIMEOUT_MS = 10_000;

export type OrigenIcl = "api" | "cache";

export type ResultadoConsultaIcl =
  | {
      ok: true;
      serie: PuntoIcl[];
      origen: OrigenIcl;
      actualizadoEn: string;
    }
  | {
      ok: false;
      serie: PuntoIcl[];
      origen: "cache" | "vacio";
      actualizadoEn?: string;
      error: string;
      /** True si la caché alcanza para calcular aunque la red haya fallado. */
      cubreRango: boolean;
    };

type StorageLike = Pick<typeof AsyncStorage, "getItem" | "setItem" | "removeItem">;

/**
 * Trae la serie ICL del BCRA (variable 40) entre `desde` y `hasta`.
 * Usa AsyncStorage; si la red falla, devolvé caché usable o error sin lanzar.
 */
export async function consultarSerieIcl(
  desde: string,
  hasta: string,
  opciones: {
    fetchImpl?: typeof fetch;
    storage?: StorageLike;
    ahora?: number;
    forzarRed?: boolean;
  } = {},
): Promise<ResultadoConsultaIcl> {
  const fetchImpl = opciones.fetchImpl ?? fetch;
  const storage = opciones.storage ?? AsyncStorage;
  const ahora = opciones.ahora ?? Date.now();

  if (!esFechaISO(desde) || !esFechaISO(hasta)) {
    return {
      ok: false,
      serie: [],
      origen: "vacio",
      error: "Las fechas del ICL no son válidas.",
      cubreRango: false,
    };
  }

  const rangoDesde = desde <= hasta ? desde : hasta;
  const rangoHasta = desde <= hasta ? hasta : desde;

  const cache = await cargarCacheIcl(storage);

  if (
    !opciones.forzarRed &&
    cache &&
    cacheIclFresca(cache, ahora) &&
    serieCubreRango(cache.puntos, rangoDesde, rangoHasta)
  ) {
    return {
      ok: true,
      serie: cache.puntos,
      origen: "cache",
      actualizadoEn: cache.actualizadoEn,
    };
  }

  const red = await pedirSerieIclBcra(rangoDesde, rangoHasta, fetchImpl);
  if (red.ok) {
    const fusionada = fusionarSerieIcl(cache?.puntos ?? [], red.puntos);
    const actualizadoEn = new Date(ahora).toISOString();
    const siguiente: CacheIcl = { puntos: fusionada, actualizadoEn };
    try {
      await guardarCacheIcl(siguiente, storage);
    } catch {
      // Memoria alcanza para esta consulta aunque no se persista.
    }
    return { ok: true, serie: fusionada, origen: "api", actualizadoEn };
  }

  if (cache && serieCubreRango(cache.puntos, rangoDesde, rangoHasta)) {
    return {
      ok: false,
      serie: cache.puntos,
      origen: "cache",
      actualizadoEn: cache.actualizadoEn,
      error: mensajeFalloIcl(true, cache.actualizadoEn),
      cubreRango: true,
    };
  }

  return {
    ok: false,
    serie: [],
    origen: cache ? "cache" : "vacio",
    actualizadoEn: cache?.actualizadoEn,
    error: mensajeFalloIcl(false),
    cubreRango: false,
  };
}

export function mensajeFalloIcl(cubreRango: boolean, actualizadoEn?: string): string {
  const fecha = actualizadoEn ? fechaCortaDesdeInstante(actualizadoEn) : "";
  if (cubreRango && fecha) {
    return `No pudimos actualizar el índice. Usamos el último guardado, del ${fecha}. Revisá el monto antes de confirmar.`;
  }
  return "No pudimos consultar el índice. Probá de nuevo más tarde o cargalo a mano.";
}

/** Evita mostrar en pantalla el error original de red. */
export function avisoIclVisible(error: string | null | undefined, cubreRango: boolean, actualizadoEn?: string): string {
  if (error?.startsWith("No pudimos ")) return error;
  if (error) console.warn("[icl] mensaje oculto", error);
  return mensajeFalloIcl(cubreRango, actualizadoEn);
}

export async function cargarCacheIcl(storage: StorageLike = AsyncStorage): Promise<CacheIcl | null> {
  try {
    const crudo = await storage.getItem(CLAVE);
    if (crudo == null) return null;
    return cacheIclValida(JSON.parse(crudo));
  } catch {
    return null;
  }
}

export async function guardarCacheIcl(
  cache: CacheIcl,
  storage: StorageLike = AsyncStorage,
): Promise<void> {
  const valida = cacheIclValida(cache);
  if (!valida) throw new Error("Caché ICL inválida");
  await storage.setItem(CLAVE, JSON.stringify(valida));
}

export async function borrarCacheIcl(storage: StorageLike = AsyncStorage): Promise<void> {
  await storage.removeItem(CLAVE);
}

async function pedirSerieIclBcra(
  desde: string,
  hasta: string,
  fetchImpl: typeof fetch,
): Promise<{ ok: true; puntos: PuntoIcl[] } | { ok: false; error: string }> {
  try {
    const puntos: PuntoIcl[] = [];
    let offset = 0;
    let total: number | null = null;

    for (let pagina = 0; pagina < 20; pagina += 1) {
      const url = urlIclBcra(desde, hasta, offset);
      const json = await fetchJson(url, fetchImpl);
      const lote = parsearRespuestaIclBcra(json);
      if (!lote || lote.length === 0) {
        if (pagina === 0) {
          console.warn("[icl] la consulta no trajo datos");
          return { ok: false, error: "sin-datos" };
        }
        break;
      }
      puntos.push(...lote);
      if (total == null) total = metadataCountIclBcra(json);
      offset += LIMIT_ICL_BCRA;
      if (total != null && offset >= total) break;
      if (lote.length < LIMIT_ICL_BCRA) break;
    }

    const ordenada = fusionarSerieIcl([], puntos);
    if (ordenada.length === 0) {
      console.warn("[icl] la consulta no trajo datos");
      return { ok: false, error: "sin-datos" };
    }
    return { ok: true, puntos: ordenada };
  } catch (error) {
    console.warn("[icl] consulta", error);
    return { ok: false, error: "red" };
  }
}

async function fetchJson(url: string, fetchImpl: typeof fetch): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const respuesta = await fetchImpl(url, {
      method: "GET",
      headers: { Accept: "application/json" },
      signal: controller.signal,
    });
    if (!respuesta.ok) {
      console.warn("[icl] respuesta", respuesta.status);
      throw new Error(`HTTP ${respuesta.status}`);
    }
    return JSON.parse(await respuesta.text()) as unknown;
  } finally {
    clearTimeout(timer);
  }
}
