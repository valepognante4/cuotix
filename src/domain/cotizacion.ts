import type { Moneda } from "../types/models";
import { redondearMoneda } from "./format";

/** Logs de diagnóstico solo en desarrollo (RN: `__DEV__`; Node/scripts: off). */
export const DEBUG_COTIZACION = typeof __DEV__ !== "undefined" ? __DEV__ : false;

export function logCotizacion(...args: unknown[]): void {
  if (DEBUG_COTIZACION) console.log("[cotizacion]", ...args);
}

export function warnCotizacion(...args: unknown[]): void {
  if (DEBUG_COTIZACION) console.warn("[cotizacion]", ...args);
}

/**
 * Tipos de dolarapi.com que ofrecemos.
 * oficial = BNA, blue = Blue, bolsa = MEP, contadoconliqui = CCL.
 * Conversión siempre con precio `venta`.
 */
export const TIPOS_DOLAR = ["oficial", "blue", "bolsa", "contadoconliqui"] as const;
export type TipoDolar = (typeof TIPOS_DOLAR)[number];

/** Selector visible (MEP y CCL incluidos). */
export const TIPOS_DOLAR_VISIBLE: readonly TipoDolar[] = TIPOS_DOLAR;

/** Chips cortos. */
export const ETIQUETA_CHIP_DOLAR: Record<TipoDolar, string> = {
  oficial: "Oficial",
  blue: "Blue",
  bolsa: "MEP",
  contadoconliqui: "CCL",
};

/** Rótulo al mostrar la cotización usada. */
export const ETIQUETA_DOLAR: Record<TipoDolar, string> = {
  oficial: "Dólar oficial (BNA)",
  blue: "Dólar Blue",
  bolsa: "Dólar MEP",
  contadoconliqui: "Dólar CCL",
};

/** Por defecto: dólar oficial BNA. */
export const TIPO_DOLAR_DEFAULT: TipoDolar = "oficial";

export type OrigenCotizacion = "api" | "cache" | "manual";

export type CacheCotizacionTipo = {
  venta: number;
  compra?: number;
  fechaActualizacion: string;
  guardadoEn: string;
};

/** Cotización efectiva para convertir (siempre el precio venta). */
export interface CotizacionActiva {
  tipo: TipoDolar;
  venta: number;
  origen: OrigenCotizacion;
  /** ISO de la cotización (API o momento del valor manual). */
  fechaActualizacion: string;
}

export interface PreferenciasCotizacion {
  tipo: TipoDolar;
  manualActiva: boolean;
  /** Valor venta en ARS por 1 USD cuando el manual está activo. */
  manualValor?: number;
  /** ISO de cuando se guardó el valor manual. */
  manualActualizadoEn?: string;
  /** Caché independiente por tipo (nunca mezclar valores entre tipos). */
  cachePorTipo: Partial<Record<TipoDolar, CacheCotizacionTipo>>;
}

export const PREFERENCIAS_COTIZACION_VACIAS: PreferenciasCotizacion = {
  tipo: TIPO_DOLAR_DEFAULT,
  manualActiva: false,
  cachePorTipo: {},
};

export function esTipoDolar(valor: unknown): valor is TipoDolar {
  return typeof valor === "string" && (TIPOS_DOLAR as readonly string[]).includes(valor);
}

function entradaCacheValida(valor: unknown): CacheCotizacionTipo | null {
  if (!valor || typeof valor !== "object" || Array.isArray(valor)) return null;
  const c = valor as Record<string, unknown>;
  const venta = typeof c.venta === "number" ? c.venta : Number(c.venta);
  const fechaOk =
    typeof c.fechaActualizacion === "string" &&
    c.fechaActualizacion.trim().length > 0 &&
    !Number.isNaN(Date.parse(c.fechaActualizacion));
  if (!(Number.isFinite(venta) && venta > 0 && fechaOk)) return null;
  return {
    venta,
    compra: typeof c.compra === "number" && c.compra > 0 ? c.compra : undefined,
    fechaActualizacion: c.fechaActualizacion as string,
    guardadoEn:
      typeof c.guardadoEn === "string" && !Number.isNaN(Date.parse(c.guardadoEn))
        ? c.guardadoEn
        : (c.fechaActualizacion as string),
  };
}

/** Interpreta un ítem de dolarapi.com. Usa solo `venta`. */
export function parsearRespuestaDolar(
  valor: unknown,
  esperado?: TipoDolar,
): { tipo: TipoDolar; venta: number; compra?: number; fechaActualizacion: string } | null {
  if (!valor || typeof valor !== "object" || Array.isArray(valor)) return null;
  const fila = valor as Record<string, unknown>;
  if (!esTipoDolar(fila.casa)) return null;
  if (esperado && fila.casa !== esperado) return null;
  const venta = typeof fila.venta === "number" ? fila.venta : Number(fila.venta);
  if (!Number.isFinite(venta) || venta <= 0) return null;
  const compraRaw = typeof fila.compra === "number" ? fila.compra : Number(fila.compra);
  const compra = Number.isFinite(compraRaw) && compraRaw > 0 ? compraRaw : undefined;
  const fecha =
    typeof fila.fechaActualizacion === "string" && fila.fechaActualizacion.trim()
      ? fila.fechaActualizacion
      : new Date().toISOString();
  return { tipo: fila.casa, venta, compra, fechaActualizacion: fecha };
}

export function preferenciasValidas(valor: unknown): PreferenciasCotizacion {
  if (!valor || typeof valor !== "object" || Array.isArray(valor)) {
    return { ...PREFERENCIAS_COTIZACION_VACIAS, cachePorTipo: {} };
  }
  const raw = valor as Record<string, unknown>;
  const tipo = esTipoDolar(raw.tipo) ? raw.tipo : TIPO_DOLAR_DEFAULT;
  const manualActiva = raw.manualActiva === true;
  const manualValorRaw = typeof raw.manualValor === "number" ? raw.manualValor : Number(raw.manualValor);
  const manualValor =
    Number.isFinite(manualValorRaw) && manualValorRaw > 0 ? redondearMoneda(manualValorRaw) : undefined;
  const manualActualizadoEn =
    typeof raw.manualActualizadoEn === "string" ? raw.manualActualizadoEn : undefined;

  const cachePorTipo: Partial<Record<TipoDolar, CacheCotizacionTipo>> = {};

  // Formato nuevo: cachePorTipo
  if (raw.cachePorTipo && typeof raw.cachePorTipo === "object" && !Array.isArray(raw.cachePorTipo)) {
    const mapa = raw.cachePorTipo as Record<string, unknown>;
    for (const clave of Object.keys(mapa)) {
      if (!esTipoDolar(clave)) continue;
      const entrada = entradaCacheValida(mapa[clave]);
      if (entrada) cachePorTipo[clave] = entrada;
      else warnCotizacion("preferenciasValidas: caché de tipo ignorado", clave, mapa[clave]);
    }
  }

  // Migración formato viejo: un solo `cache`
  if (raw.cache && typeof raw.cache === "object" && !Array.isArray(raw.cache)) {
    const c = raw.cache as Record<string, unknown>;
    if (esTipoDolar(c.tipo)) {
      const entrada = entradaCacheValida(c);
      if (entrada && cachePorTipo[c.tipo] == null) {
        cachePorTipo[c.tipo] = entrada;
      }
    } else {
      warnCotizacion("preferenciasValidas: caché legacy ignorado (formato viejo/inválido)", c);
    }
  }

  return { tipo, manualActiva, manualValor, manualActualizadoEn, cachePorTipo };
}

/** Prioridad: manual activo → caché del tipo elegido → null. Nunca usa caché de otro tipo. */
export function cotizacionEfectiva(prefs: PreferenciasCotizacion): CotizacionActiva | null {
  if (prefs.manualActiva && prefs.manualValor != null && prefs.manualValor > 0) {
    return {
      tipo: prefs.tipo,
      venta: prefs.manualValor,
      origen: "manual",
      fechaActualizacion: prefs.manualActualizadoEn ?? new Date().toISOString(),
    };
  }
  const entrada = prefs.cachePorTipo?.[prefs.tipo];
  if (entrada && entrada.venta > 0) {
    return {
      tipo: prefs.tipo,
      venta: entrada.venta,
      origen: "cache",
      fechaActualizacion: entrada.fechaActualizacion,
    };
  }
  return null;
}

export function cacheDeTipo(
  prefs: PreferenciasCotizacion,
  tipo: TipoDolar,
): CacheCotizacionTipo | undefined {
  return prefs.cachePorTipo?.[tipo];
}

export interface ResultadoConversion {
  monto: number;
  moneda: Moneda;
  convertido: boolean;
}

/**
 * Convierte con el precio venta (ARS por 1 USD) en ambos sentidos.
 * Sin cotización válida, deja el monto en la moneda original.
 */
export function convertir(
  monto: number,
  de: Moneda,
  a: Moneda,
  cotizacion: CotizacionActiva | null,
): ResultadoConversion {
  const valor = redondearMoneda(monto);
  if (de === a) return { monto: valor, moneda: a, convertido: false };
  const venta = cotizacion?.venta;
  if (venta == null || !(venta > 0)) return { monto: valor, moneda: de, convertido: false };
  if (de === "USD" && a === "ARS") {
    return { monto: redondearMoneda(valor * venta), moneda: a, convertido: true };
  }
  if (de === "ARS" && a === "USD") {
    return { monto: redondearMoneda(valor / venta), moneda: a, convertido: true };
  }
  return { monto: valor, moneda: de, convertido: false };
}

/** Suma montos de distintas monedas hacia una moneda de visualización. */
export function sumarEnMoneda(
  partes: { monto: number; moneda: Moneda }[],
  destino: Moneda,
  cotizacion: CotizacionActiva | null,
): {
  total: number;
  huboConversion: boolean;
  omitidos: { monto: number; moneda: Moneda }[];
  convertidos: { monto: number; moneda: Moneda }[];
} {
  let total = 0;
  let huboConversion = false;
  const omitidos: { monto: number; moneda: Moneda }[] = [];
  const convertidos: { monto: number; moneda: Moneda }[] = [];
  for (const parte of partes) {
    if (!(parte.monto > 0)) continue;
    const resultado = convertir(parte.monto, parte.moneda, destino, cotizacion);
    if (resultado.moneda !== destino) {
      omitidos.push({ monto: parte.monto, moneda: parte.moneda });
      continue;
    }
    total = redondearMoneda(total + resultado.monto);
    if (resultado.convertido) {
      huboConversion = true;
      convertidos.push({ monto: parte.monto, moneda: parte.moneda });
    }
  }
  return { total, huboConversion, omitidos, convertidos };
}

/** Arma a pagar / a cobrar en la moneda elegida a partir de filas por moneda original. */
export function totalesVista(
  lineas: { moneda: Moneda; aPagar: number; aCobrar: number }[],
  destino: Moneda,
  cotizacion: CotizacionActiva | null,
) {
  return {
    aPagar: sumarEnMoneda(
      lineas.filter((l) => l.aPagar > 0).map((l) => ({ monto: l.aPagar, moneda: l.moneda })),
      destino,
      cotizacion,
    ),
    aCobrar: sumarEnMoneda(
      lineas.filter((l) => l.aCobrar > 0).map((l) => ({ monto: l.aCobrar, moneda: l.moneda })),
      destino,
      cotizacion,
    ),
  };
}

export function textoCotizacion(cotizacion: CotizacionActiva | null): string | null {
  if (!cotizacion) return null;
  const etiqueta = ETIQUETA_DOLAR[cotizacion.tipo];
  const valor = redondearMoneda(cotizacion.venta).toLocaleString("es-AR", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  });
  const cuando = textoFechaCotizacion(cotizacion.fechaActualizacion);
  // Precio siempre "venta" (dolarapi.venta / bluelytics.value_sell).
  if (cotizacion.origen === "manual") return `${etiqueta} $${valor} · Cotización manual`;
  if (cotizacion.origen === "cache") return `${etiqueta} $${valor} · última actualización ${cuando}`;
  return `${etiqueta} $${valor} · actualizado ${cuando}`;
}

/**
 * Mensaje de estado para la UI.
 * Sin cotización del tipo elegido tras un fallo: montos en moneda original.
 */
export function textoEstadoCotizacion(
  cotizacion: CotizacionActiva | null,
  huboErrorActualizacion: boolean,
  tipoElegido?: TipoDolar,
): string | null {
  if (huboErrorActualizacion) {
    if (cotizacion?.origen === "manual") {
      return "No se pudo actualizar la cotización (sin conexión). Se sigue usando la cotización manual.";
    }
    if (cotizacion) {
      return `No se pudo actualizar la cotización (sin conexión). Usando el último valor guardado del ${textoFechaCotizacion(cotizacion.fechaActualizacion)}.`;
    }
    const nombre = tipoElegido ? ETIQUETA_DOLAR[tipoElegido] : "dólar";
    return `No se pudo obtener el ${nombre}. Usando montos en su moneda original.`;
  }
  return textoCotizacion(cotizacion);
}

export function textoFechaCotizacion(iso: string): string {
  const fecha = new Date(iso);
  if (Number.isNaN(fecha.getTime())) return iso;
  const hoy = new Date();
  const misma =
    fecha.getFullYear() === hoy.getFullYear() &&
    fecha.getMonth() === hoy.getMonth() &&
    fecha.getDate() === hoy.getDate();
  const hora = fecha.toLocaleTimeString("es-AR", { hour: "2-digit", minute: "2-digit", hour12: false });
  if (misma) return `hoy ${hora}`;
  const dia = fecha.toLocaleDateString("es-AR", { day: "2-digit", month: "2-digit", year: "numeric" });
  return `${dia} ${hora}`;
}

export const URL_DOLAR = (tipo: TipoDolar) => `https://dolarapi.com/v1/dolares/${tipo}`;
export const URL_DOLAR_LISTA = "https://dolarapi.com/v1/dolares";

/** Fallback oficial/blue (no trae MEP ni CCL). Usa `value_sell` como precio venta. */
export const URL_BLUELYTICS = "https://api.bluelytics.com.ar/v2/latest";

export function soportaFallbackBluelytics(tipo: TipoDolar): boolean {
  return tipo === "oficial" || tipo === "blue";
}

/**
 * Interpreta bluelytics.com.ar/v2/latest.
 * Solo Oficial y Blue; MEP/CCL no existen ahí → null.
 */
export function parsearRespuestaBluelytics(
  valor: unknown,
  esperado: TipoDolar,
): { tipo: TipoDolar; venta: number; compra?: number; fechaActualizacion: string } | null {
  if (!soportaFallbackBluelytics(esperado)) return null;
  if (!valor || typeof valor !== "object" || Array.isArray(valor)) return null;
  const root = valor as Record<string, unknown>;
  const bloque = root[esperado];
  if (!bloque || typeof bloque !== "object" || Array.isArray(bloque)) return null;
  const fila = bloque as Record<string, unknown>;
  const venta = typeof fila.value_sell === "number" ? fila.value_sell : Number(fila.value_sell);
  if (!Number.isFinite(venta) || venta <= 0) return null;
  const compraRaw = typeof fila.value_buy === "number" ? fila.value_buy : Number(fila.value_buy);
  const compra = Number.isFinite(compraRaw) && compraRaw > 0 ? compraRaw : undefined;
  const fechaRaw = root.last_update;
  const fecha =
    typeof fechaRaw === "string" && fechaRaw.trim() && !Number.isNaN(Date.parse(fechaRaw))
      ? new Date(fechaRaw).toISOString()
      : new Date().toISOString();
  return { tipo: esperado, venta, compra, fechaActualizacion: fecha };
}

export type EntradaCacheActualizacion = CacheCotizacionTipo & { tipo: TipoDolar };

/** Tras un fetch: OK incorpora caché de ESE tipo; fallo deja prefs intactas (no apaga manual ni cambia tipo). */
export function prefsTrasActualizacion(
  actuales: PreferenciasCotizacion,
  actualizacion: { ok: true; cache: EntradaCacheActualizacion } | { ok: false },
): PreferenciasCotizacion {
  if (!actualizacion.ok) return actuales;
  const { tipo, ...entrada } = actualizacion.cache;
  return {
    ...actuales,
    cachePorTipo: {
      ...actuales.cachePorTipo,
      [tipo]: entrada,
    },
  };
}

/** Texto corto para Ajustes: qué se usa hoy en los totales. */
export function textoUsoActual(cotizacion: CotizacionActiva | null): string {
  if (!cotizacion) {
    return "Hoy los totales muestran cada monto en su moneda original (sin conversión).";
  }
  const detalle = textoCotizacion(cotizacion);
  return detalle ? `Hoy los totales usan: ${detalle}.` : "Hoy los totales usan la cotización vigente.";
}
