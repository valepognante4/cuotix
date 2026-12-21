import type { PuntoIcl } from "./ajusteAlquiler";
import { esFechaISO } from "./fechas";

/** Variable monetaria BCRA: Índice para Contratos de Locación (base 30.6.20=1). */
export const ICL_ID_VARIABLE_BCRA = 40;

export const URL_BASE_ICL_BCRA =
  "https://api.bcra.gob.ar/estadisticas/v4.0/monetarias";

/** Caché fresca por 12 h: el ICL se publica a lo sumo una vez al día. */
export const TTL_CACHE_ICL_MS = 12 * 60 * 60 * 1000;

export const LIMIT_ICL_BCRA = 3000;

export function urlIclBcra(desde: string, hasta: string, offset = 0): string {
  const params = new URLSearchParams({
    desde,
    hasta,
    limit: String(LIMIT_ICL_BCRA),
    offset: String(offset),
  });
  return `${URL_BASE_ICL_BCRA}/${ICL_ID_VARIABLE_BCRA}?${params.toString()}`;
}

export type CacheIcl = {
  puntos: PuntoIcl[];
  actualizadoEn: string;
};

export function cacheIclValida(valor: unknown): CacheIcl | null {
  if (!valor || typeof valor !== "object") return null;
  const raw = valor as Record<string, unknown>;
  if (typeof raw.actualizadoEn !== "string" || !Number.isFinite(Date.parse(raw.actualizadoEn))) {
    return null;
  }
  if (!Array.isArray(raw.puntos)) return null;
  const puntos: PuntoIcl[] = [];
  for (const item of raw.puntos) {
    if (!item || typeof item !== "object") continue;
    const p = item as Record<string, unknown>;
    if (typeof p.fecha !== "string" || !esFechaISO(p.fecha)) continue;
    if (typeof p.valor !== "number" || !Number.isFinite(p.valor) || !(p.valor > 0)) continue;
    puntos.push({ fecha: p.fecha, valor: p.valor });
  }
  return { puntos: ordenarSerieIcl(puntos), actualizadoEn: raw.actualizadoEn };
}

export function cacheIclFresca(cache: CacheIcl, ahora = Date.now()): boolean {
  const ts = Date.parse(cache.actualizadoEn);
  if (Number.isNaN(ts)) return false;
  return ahora - ts <= TTL_CACHE_ICL_MS;
}

export function ordenarSerieIcl(serie: PuntoIcl[]): PuntoIcl[] {
  const porFecha = new Map<string, number>();
  for (const punto of serie) {
    if (!esFechaISO(punto.fecha) || !(punto.valor > 0)) continue;
    porFecha.set(punto.fecha, punto.valor);
  }
  return [...porFecha.entries()]
    .map(([fecha, valor]) => ({ fecha, valor }))
    .sort((a, b) => a.fecha.localeCompare(b.fecha));
}

export function fusionarSerieIcl(existente: PuntoIcl[], nueva: PuntoIcl[]): PuntoIcl[] {
  return ordenarSerieIcl([...existente, ...nueva]);
}

/**
 * La serie alcanza para resolver ICL en `desde` y `hasta`
 * (último valor ≤ cada fecha; cubre feriados vía resolverIclParaFecha).
 */
export function serieCubreRango(serie: PuntoIcl[], desde: string, hasta: string): boolean {
  if (!esFechaISO(desde) || !esFechaISO(hasta) || serie.length === 0) return false;
  const ordenada = ordenarSerieIcl(serie);
  let tieneDesde = false;
  let tieneHasta = false;
  for (const punto of ordenada) {
    if (punto.fecha <= desde) tieneDesde = true;
    if (punto.fecha <= hasta) tieneHasta = true;
    if (punto.fecha > hasta) break;
  }
  return tieneDesde && tieneHasta;
}

/** Parsea la respuesta v4 de monetarias/{40}. No lanza. */
export function parsearRespuestaIclBcra(json: unknown): PuntoIcl[] | null {
  if (!json || typeof json !== "object") return null;
  const root = json as Record<string, unknown>;
  const results = root.results;
  if (!Array.isArray(results) || results.length === 0) return null;

  const puntos: PuntoIcl[] = [];
  for (const bloque of results) {
    if (!bloque || typeof bloque !== "object") continue;
    const detalle = (bloque as Record<string, unknown>).detalle;
    if (!Array.isArray(detalle)) continue;
    for (const item of detalle) {
      if (!item || typeof item !== "object") continue;
      const fila = item as Record<string, unknown>;
      const fecha = typeof fila.fecha === "string" ? fila.fecha.slice(0, 10) : "";
      const valorRaw = fila.valor;
      const valor =
        typeof valorRaw === "number"
          ? valorRaw
          : typeof valorRaw === "string"
            ? Number(valorRaw)
            : NaN;
      if (!esFechaISO(fecha) || !Number.isFinite(valor) || !(valor > 0)) continue;
      puntos.push({ fecha, valor });
    }
  }
  if (puntos.length === 0) return null;
  return ordenarSerieIcl(puntos);
}

export function metadataCountIclBcra(json: unknown): number | null {
  if (!json || typeof json !== "object") return null;
  const metadata = (json as Record<string, unknown>).metadata;
  if (!metadata || typeof metadata !== "object") return null;
  const resultset = (metadata as Record<string, unknown>).resultset;
  if (!resultset || typeof resultset !== "object") return null;
  const count = (resultset as Record<string, unknown>).count;
  return typeof count === "number" && Number.isFinite(count) ? count : null;
}

/** Coeficiente y porcentaje a partir de dos índices ICL ya resueltos. */
export function coeficienteIcl(iclAnterior: number, iclNuevo: number): number | null {
  if (!(iclAnterior > 0) || !(iclNuevo > 0) || !Number.isFinite(iclAnterior) || !Number.isFinite(iclNuevo)) {
    return null;
  }
  return iclNuevo / iclAnterior;
}

export function porcentajeDesdeCoeficiente(coeficiente: number): number | null {
  if (!(coeficiente > 0) || !Number.isFinite(coeficiente)) return null;
  return (coeficiente - 1) * 100;
}
