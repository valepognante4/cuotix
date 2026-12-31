import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  ETIQUETA_DOLAR,
  URL_BLUELYTICS,
  URL_DOLAR,
  cotizacionEfectiva,
  logCotizacion,
  parsearRespuestaBluelytics,
  parsearRespuestaDolar,
  preferenciasValidas,
  prefsTrasActualizacion,
  soportaFallbackBluelytics,
  warnCotizacion,
  type CotizacionActiva,
  type EntradaCacheActualizacion,
  type PreferenciasCotizacion,
  type TipoDolar,
  PREFERENCIAS_COTIZACION_VACIAS,
} from "../domain/cotizacion";

/** v3: caché por tipo. Migra desde v2 si hace falta. */
const CLAVE = "cuotix.cotizacion.v3";
const CLAVE_LEGACY = "cuotix.cotizacion.v2";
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
    let crudo = await AsyncStorage.getItem(CLAVE);
    if (crudo == null) {
      const legacy = await AsyncStorage.getItem(CLAVE_LEGACY);
      if (legacy != null) {
        logCotizacion("Migrando preferencias desde", CLAVE_LEGACY);
        crudo = legacy;
        const migradas = preferenciasValidas(JSON.parse(legacy));
        await guardarPreferenciasCotizacion(migradas);
        return migradas;
      }
    }
    logCotizacion("AsyncStorage GET", CLAVE, crudo == null ? "(vacío)" : crudo);
    if (crudo == null) return { ...PREFERENCIAS_COTIZACION_VACIAS, cachePorTipo: {} };
    let parseadoJson: unknown;
    try {
      parseadoJson = JSON.parse(crudo);
    } catch (error) {
      warnCotizacion("JSON de preferencias inválido, se ignora:", mensajeError(error));
      await AsyncStorage.removeItem(CLAVE);
      return { ...PREFERENCIAS_COTIZACION_VACIAS, cachePorTipo: {} };
    }
    const prefs = preferenciasValidas(parseadoJson);
    logCotizacion("Preferencias cargadas:", resumenPrefs(prefs));
    return prefs;
  } catch (error) {
    warnCotizacion("No se pudieron leer preferencias:", mensajeError(error));
    return { ...PREFERENCIAS_COTIZACION_VACIAS, cachePorTipo: {} };
  }
}

export async function guardarPreferenciasCotizacion(prefs: PreferenciasCotizacion): Promise<void> {
  const payload = JSON.stringify(prefs);
  await AsyncStorage.setItem(CLAVE, payload);
  logCotizacion("AsyncStorage SET", CLAVE, payload);
}

/**
 * Trae cotización: dolarapi → 1 reintento → bluelytics (solo oficial/blue).
 * No lanza. No pisa manual ni cambia el tipo elegido: mergea caché de ESE tipo.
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

  if (soportaFallbackBluelytics(tipo)) {
    logCotizacion("Fallback bluelytics tras fallos dolarapi");
    const alt = await pedirBluelytics(tipo, fetchImpl);
    if (alt.ok) return persistirParseado(alt.parseado, prefs);
    warnCotizacion("También falló bluelytics:", alt.error);
  } else {
    warnCotizacion("Sin fallback bluelytics para", tipo, "→ se usará caché del tipo si existe");
  }

  return {
    ok: false,
    prefs,
    error: `No se pudo obtener el ${ETIQUETA_DOLAR[tipo]}. Usando montos en su moneda original.`,
  };
}

async function persistirParseado(
  parseado: ParseadoCotizacion,
  prefsArgumento: PreferenciasCotizacion,
): Promise<ResultadoActualizacionCotizacion> {
  const enDisco = await cargarPreferenciasCotizacion();
  const cache: EntradaCacheActualizacion = {
    tipo: parseado.tipo,
    venta: parseado.venta,
    compra: parseado.compra,
    fechaActualizacion: parseado.fechaActualizacion,
    guardadoEn: new Date().toISOString(),
  };
  const siguientes = prefsTrasActualizacion(enDisco, { ok: true, cache });
  logCotizacion("Merge disco+API antes de guardar", {
    manualActiva: siguientes.manualActiva,
    tipoElegido: siguientes.tipo,
    tipoCache: parseado.tipo,
    cacheVenta: siguientes.cachePorTipo[parseado.tipo]?.venta,
    prefsArgumentoManual: prefsArgumento.manualActiva,
  });

  try {
    await guardarPreferenciasCotizacion(siguientes);
    logCotizacion("Guardado en AsyncStorage OK", resumenPrefs(siguientes));
  } catch (error) {
    warnCotizacion("No se pudo guardar la cotización:", mensajeError(error));
    const cotizacionMemoria = cotizacionDesdeCache({ ...siguientes, tipo: parseado.tipo });
    if (cotizacionMemoria) return { ok: true, prefs: siguientes, cotizacion: cotizacionMemoria };
    return {
      ok: false,
      prefs: enDisco,
      error: "No se pudo guardar la cotización. Probá de nuevo más tarde.",
    };
  }

  // Cotización del tipo pedido (puede diferir del tipo elegido si se actualizó otro en background).
  const cotizacion = cotizacionDesdeCache({ ...siguientes, tipo: parseado.tipo });
  if (!cotizacion) {
    warnCotizacion("Se guardó la respuesta pero no se pudo armar la cotización efectiva.", siguientes);
    return {
      ok: false,
      prefs: siguientes,
      error: "No se pudo actualizar la cotización. Probá de nuevo más tarde.",
    };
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
    if (!parseado) {
      warnCotizacion("Respuesta inválida de dolarapi.com");
      return { ok: false, error: "No se pudo actualizar la cotización." };
    }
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
    if (!parseado) {
      warnCotizacion("Respuesta inválida de bluelytics");
      return { ok: false, error: "No se pudo actualizar la cotización." };
    }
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
    if (!respuesta.ok) {
      warnCotizacion("HTTP", respuesta.status, url);
      throw new Error(`HTTP ${respuesta.status}`);
    }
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
    cachePorTipo: Object.fromEntries(
      Object.entries(prefs.cachePorTipo).map(([k, v]) => [
        k,
        v ? { venta: v.venta, fechaActualizacion: v.fechaActualizacion } : null,
      ]),
    ),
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
    return "La consulta tardó demasiado. Probá de nuevo.";
  }
  if (lower.includes("aborted") || lower.includes("abort") || lower.includes("canceled") || lower.includes("cancelled")) {
    return "La consulta tardó demasiado. Probá de nuevo.";
  }
  if (
    lower.includes("network request failed") ||
    lower.includes("failed to fetch") ||
    lower.includes("networkerror") ||
    lower.includes("internet")
  ) {
    return "Sin conexión";
  }
  return "No se pudo actualizar la cotización.";
}

export { cotizacionEfectiva };
