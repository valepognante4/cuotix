import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  URL_BLUELYTICS,
  URL_DOLAR,
  cotizacionEfectiva,
  logCotizacion,
  parsearRespuestaBluelytics,
  parsearRespuestaDolar,
  preferenciasValidas,
  prefsTrasActualizacion,
  warnCotizacion,
  type CotizacionActiva,
  type PreferenciasCotizacion,
  type TipoDolar,
  PREFERENCIAS_COTIZACION_VACIAS,
} from "../domain/cotizacion";

/** v2: descarta cachés con formato viejo/inválido de intentos anteriores. */
const CLAVE = "cuotix.cotizacion.v2";
const TIMEOUT_MS = 8000;

export type ResultadoActualizacionCotizacion =
  | { ok: true; prefs: PreferenciasCotizacion; cotizacion: CotizacionActiva }
  | { ok: false; prefs: PreferenciasCotizacion; error: string };

type ParseadoCotizacion = {
  tipo: TipoDolar;
  venta: number;
  compra?: number;
  fechaActualizacion: string;
};

export async function cargarPreferenciasCotizacion(): Promise<PreferenciasCotizacion> {
  try {
    const crudo = await AsyncStorage.getItem(CLAVE);
    logCotizacion("AsyncStorage GET", CLAVE, crudo == null ? "(vacío)" : crudo);
    if (crudo == null) return { ...PREFERENCIAS_COTIZACION_VACIAS };
    let parseadoJson: unknown;
    try {
      parseadoJson = JSON.parse(crudo);
    } catch (error) {
      warnCotizacion("JSON de preferencias inválido, se ignora:", mensajeError(error));
      await AsyncStorage.removeItem(CLAVE);
      return { ...PREFERENCIAS_COTIZACION_VACIAS };
    }
    const prefs = preferenciasValidas(parseadoJson);
    if ((parseadoJson as { cache?: unknown })?.cache != null && prefs.cache == null) {
      warnCotizacion("Caché en disco inválido o formato viejo → ignorado. Se pedirá de nuevo a la API.");
    }
    logCotizacion("Preferencias cargadas:", resumenPrefs(prefs));
    return prefs;
  } catch (error) {
    warnCotizacion("No se pudieron leer preferencias:", mensajeError(error));
    return { ...PREFERENCIAS_COTIZACION_VACIAS };
  }
}

export async function guardarPreferenciasCotizacion(prefs: PreferenciasCotizacion): Promise<void> {
  const payload = JSON.stringify(prefs);
  await AsyncStorage.setItem(CLAVE, payload);
  logCotizacion("AsyncStorage SET", CLAVE, payload);
}

/**
 * Trae cotización: dolarapi → 1 reintento → bluelytics (oficial/blue).
 * No lanza. No pisa manual: mergea caché sobre lo que hay en disco.
 */
export async function actualizarCotizacionDesdeApi(
  prefs: PreferenciasCotizacion,
  tipo: TipoDolar = prefs.tipo,
  fetchImpl: typeof fetch = fetch,
): Promise<ResultadoActualizacionCotizacion> {
  logCotizacion("Actualización pedida", { tipo, manualActiva: prefs.manualActiva });

  const primer = await pedirDolarApi(tipo, fetchImpl);
  if (primer.ok) return persistirParseado(primer.parseado, prefs);

  logCotizacion("Reintento 1 dolarapi tras:", primer.error);
  const segundo = await pedirDolarApi(tipo, fetchImpl);
  if (segundo.ok) return persistirParseado(segundo.parseado, prefs);

  if (tipo !== "bolsa") {
    logCotizacion("Fallback bluelytics tras fallos dolarapi");
    const alt = await pedirBluelytics(tipo, fetchImpl);
    if (alt.ok) return persistirParseado(alt.parseado, prefs);
    warnCotizacion("También falló bluelytics:", alt.error);
    return { ok: false, prefs, error: "No se pudo actualizar la cotización (sin conexión)." };
  }

  warnCotizacion("dolarapi falló dos veces y MEP no tiene fallback bluelytics");
  return { ok: false, prefs, error: "No se pudo actualizar la cotización (sin conexión)." };
}

async function persistirParseado(
  parseado: ParseadoCotizacion,
  prefsArgumento: PreferenciasCotizacion,
): Promise<ResultadoActualizacionCotizacion> {
  const enDisco = await cargarPreferenciasCotizacion();
  const cache: NonNullable<PreferenciasCotizacion["cache"]> = {
    tipo: parseado.tipo,
    venta: parseado.venta,
    compra: parseado.compra,
    fechaActualizacion: parseado.fechaActualizacion,
    guardadoEn: new Date().toISOString(),
  };
  const siguientes = prefsTrasActualizacion(enDisco, { ok: true, cache });
  logCotizacion("Merge disco+API antes de guardar", {
    manualActiva: siguientes.manualActiva,
    manualValor: siguientes.manualValor,
    cacheVenta: siguientes.cache?.venta,
    prefsArgumentoManual: prefsArgumento.manualActiva,
  });

  try {
    await guardarPreferenciasCotizacion(siguientes);
    logCotizacion("Guardado en AsyncStorage OK", resumenPrefs(siguientes));
  } catch (error) {
    const mensaje = `No se pudo guardar en AsyncStorage: ${mensajeError(error)}`;
    warnCotizacion(mensaje);
    const cotizacionMemoria = cotizacionDesdeCache(siguientes);
    if (cotizacionMemoria) return { ok: true, prefs: siguientes, cotizacion: cotizacionMemoria };
    return { ok: false, prefs: enDisco, error: mensaje };
  }

  const cotizacion = cotizacionDesdeCache(siguientes);
  if (!cotizacion) {
    const error = "Se guardó la respuesta pero no se pudo armar la cotización efectiva.";
    warnCotizacion(error, siguientes);
    return { ok: false, prefs: siguientes, error };
  }

  logCotizacion("Fetch OK →", cotizacion);
  return { ok: true, prefs: siguientes, cotizacion };
}

async function pedirDolarApi(
  tipo: TipoDolar,
  fetchImpl: typeof fetch,
): Promise<{ ok: true; parseado: ParseadoCotizacion } | { ok: false; error: string }> {
  const url = URL_DOLAR(tipo);
  logCotizacion("Fetch DISPARADO", { url, tipo });
  try {
    const json = await fetchJson(url, fetchImpl);
    const parseado = parsearRespuestaDolar(json, tipo);
    logCotizacion("Valor parseado dolarapi:", parseado);
    if (!parseado) return { ok: false, error: "Respuesta inválida de dolarapi.com" };
    return { ok: true, parseado };
  } catch (error) {
    const texto = mensajeErrorAmigable(error);
    warnCotizacion("Falló dolarapi", url, "→", texto, "| raw:", error);
    return { ok: false, error: texto };
  }
}

async function pedirBluelytics(
  tipo: TipoDolar,
  fetchImpl: typeof fetch,
): Promise<{ ok: true; parseado: ParseadoCotizacion } | { ok: false; error: string }> {
  const url = URL_BLUELYTICS;
  logCotizacion("Fetch DISPARADO (fallback)", { url, tipo });
  try {
    const json = await fetchJson(url, fetchImpl);
    const parseado = parsearRespuestaBluelytics(json, tipo);
    logCotizacion("Valor parseado bluelytics:", parseado);
    if (!parseado) return { ok: false, error: "Respuesta inválida de bluelytics" };
    return { ok: true, parseado };
  } catch (error) {
    const texto = mensajeErrorAmigable(error);
    warnCotizacion("Falló bluelytics", url, "→", texto, "| raw:", error);
    return { ok: false, error: texto };
  }
}

async function fetchJson(url: string, fetchImpl: typeof fetch): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => {
    warnCotizacion("Timeout: abortando fetch a", url, `(${TIMEOUT_MS}ms)`);
    controller.abort();
  }, TIMEOUT_MS);
  try {
    const respuesta = await fetchImpl(url, {
      method: "GET",
      headers: { Accept: "application/json" },
      signal: controller.signal,
    });
    logCotizacion("HTTP status", respuesta.status, respuesta.statusText, "←", url);
    if (!respuesta.ok) throw new Error(`HTTP ${respuesta.status}`);
    const texto = await respuesta.text();
    logCotizacion("Body recibido:", texto);
    return JSON.parse(texto) as unknown;
  } finally {
    clearTimeout(timer);
  }
}

function cotizacionDesdeCache(prefs: PreferenciasCotizacion): CotizacionActiva | null {
  const base = cotizacionEfectiva({ ...prefs, manualActiva: false });
  if (!base) return null;
  return { ...base, origen: "api" };
}

function resumenPrefs(prefs: PreferenciasCotizacion): Record<string, unknown> {
  return {
    tipo: prefs.tipo,
    manualActiva: prefs.manualActiva,
    manualValor: prefs.manualValor,
    cache: prefs.cache
      ? {
          tipo: prefs.cache.tipo,
          venta: prefs.cache.venta,
          fechaActualizacion: prefs.cache.fechaActualizacion,
        }
      : null,
  };
}

function mensajeError(error: unknown): string {
  if (error instanceof Error && error.message.trim()) return error.message;
  if (typeof error === "string" && error.trim()) return error;
  return "Error desconocido";
}

function mensajeErrorAmigable(error: unknown): string {
  const texto = mensajeError(error);
  const lower = texto.toLowerCase();
  if (error instanceof Error && error.name === "AbortError") {
    return "Tiempo de espera agotado (8s). Sin conexión o red lenta.";
  }
  if (lower.includes("aborted") || lower.includes("abort")) {
    return "Tiempo de espera agotado (8s). Sin conexión o red lenta.";
  }
  if (
    lower.includes("network request failed") ||
    lower.includes("failed to fetch") ||
    lower.includes("networkerror") ||
    lower.includes("internet")
  ) {
    return "Sin conexión";
  }
  if (lower.startsWith("http ")) return texto;
  return texto;
}

export { cotizacionEfectiva };
