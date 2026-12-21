import type { BaseDatos, ContratoAlquiler, Cuota, FrecuenciaAjusteAlquiler } from "../types/models";
import { FRECUENCIAS_AJUSTE_ALQUILER } from "../types/models";
import { esFechaISO, sumarMeses, vencimientoConDiaOriginal } from "./fechas";
import { redondearMoneda } from "./format";

export const ETIQUETA_FRECUENCIA_AJUSTE: Record<FrecuenciaAjusteAlquiler, string> = {
  0: "Sin ajuste",
  3: "Trimestral",
  4: "Cuatrimestral",
  6: "Semestral",
  12: "Anual",
};

export const ETIQUETA_TIPO_AJUSTE = {
  icl: "ICL",
  porcentaje: "Porcentaje fijo",
  manual: "Lo cargo yo",
} as const;

export function esFrecuenciaAjuste(valor: unknown): valor is FrecuenciaAjusteAlquiler {
  return typeof valor === "number" && (FRECUENCIAS_AJUSTE_ALQUILER as readonly number[]).includes(valor);
}

/** Próxima fecha de ajuste: suma meses al último, respetando el día (fin de mes si hace falta). */
export function proximaFechaAjuste(
  fechaUltimoAjuste: string,
  frecuenciaMeses: number,
  diaPreferido?: number,
): string | null {
  if (!esFechaISO(fechaUltimoAjuste) || !(frecuenciaMeses > 0)) return null;
  const base = sumarMeses(fechaUltimoAjuste, frecuenciaMeses);
  if (diaPreferido == null) return base;
  const [anio, mes] = base.split("-").map(Number);
  return vencimientoConDiaOriginal(anio, mes, diaPreferido);
}

/**
 * Cuántos períodos de ajuste vencieron sin confirmar desde `fechaProximoAjuste`.
 * 0 = todavía no toca; 1 = toca ahora; >1 = acumulados.
 */
export function periodosAjusteAcumulados(
  fechaProximoAjuste: string | undefined,
  hoy: string,
  frecuenciaMeses: FrecuenciaAjusteAlquiler,
): number {
  if (!frecuenciaMeses || !fechaProximoAjuste || !esFechaISO(fechaProximoAjuste) || !esFechaISO(hoy)) {
    return 0;
  }
  if (hoy < fechaProximoAjuste) return 0;
  let cuenta = 0;
  let cursor = fechaProximoAjuste;
  while (cursor <= hoy && cuenta < 120) {
    cuenta += 1;
    const siguiente = proximaFechaAjuste(cursor, frecuenciaMeses);
    if (!siguiente || siguiente <= cursor) break;
    cursor = siguiente;
  }
  return cuenta;
}

export type PuntoIcl = { fecha: string; valor: number };

export type IclResuelto = {
  valor: number;
  fechaUsada: string;
  /** True si no había valor exacto ese día y se usó el último publicado anterior. */
  aproximado: boolean;
};

/** Busca el ICL del día o el último publicado anterior. Serie ordenada ascendente por fecha. */
export function resolverIclParaFecha(serie: PuntoIcl[], fecha: string): IclResuelto | null {
  if (!esFechaISO(fecha) || serie.length === 0) return null;
  let candidato: PuntoIcl | null = null;
  for (const punto of serie) {
    if (!esFechaISO(punto.fecha) || !(punto.valor > 0)) continue;
    if (punto.fecha > fecha) break;
    candidato = punto;
    if (punto.fecha === fecha) {
      return { valor: punto.valor, fechaUsada: punto.fecha, aproximado: false };
    }
  }
  if (!candidato) return null;
  return { valor: candidato.valor, fechaUsada: candidato.fecha, aproximado: candidato.fecha !== fecha };
}

export type ResultadoAjusteIcl = {
  montoSugerido: number;
  iclAnterior: IclResuelto;
  iclNuevo: IclResuelto;
};

export function calcularAjusteIcl(entrada: {
  montoActual: number;
  fechaUltimoAjuste: string;
  fechaAjuste: string;
  serieIcl: PuntoIcl[];
}): ResultadoAjusteIcl | { error: string } {
  const monto = redondearMoneda(entrada.montoActual);
  if (!(monto > 0)) return { error: "El monto actual tiene que ser mayor a 0." };
  const ordenada = [...entrada.serieIcl].sort((a, b) => a.fecha.localeCompare(b.fecha));
  const iclAnterior = resolverIclParaFecha(ordenada, entrada.fechaUltimoAjuste);
  const iclNuevo = resolverIclParaFecha(ordenada, entrada.fechaAjuste);
  if (!iclAnterior) return { error: "No hay ICL publicado para la fecha del último ajuste." };
  if (!iclNuevo) return { error: "No hay ICL publicado para la fecha de ajuste." };
  if (!(iclAnterior.valor > 0)) return { error: "El ICL del último ajuste no es válido." };
  return {
    montoSugerido: redondearMoneda(monto * (iclNuevo.valor / iclAnterior.valor)),
    iclAnterior,
    iclNuevo,
  };
}

/** Misma fórmula con índices cargados a mano (fallback sin API). */
export function calcularAjusteIclManual(entrada: {
  montoActual: number;
  iclAnterior: number;
  iclNuevo: number;
  fechaUltimoAjuste?: string;
  fechaAjuste?: string;
}): ResultadoAjusteIcl | { error: string } {
  const monto = redondearMoneda(entrada.montoActual);
  if (!(monto > 0)) return { error: "El monto actual tiene que ser mayor a 0." };
  if (!(entrada.iclAnterior > 0) || !Number.isFinite(entrada.iclAnterior)) {
    return { error: "Ingresá el ICL del último ajuste." };
  }
  if (!(entrada.iclNuevo > 0) || !Number.isFinite(entrada.iclNuevo)) {
    return { error: "Ingresá el ICL de la fecha de ajuste." };
  }
  const fechaUltimo = entrada.fechaUltimoAjuste && esFechaISO(entrada.fechaUltimoAjuste)
    ? entrada.fechaUltimoAjuste
    : "manual";
  const fechaNueva = entrada.fechaAjuste && esFechaISO(entrada.fechaAjuste)
    ? entrada.fechaAjuste
    : "manual";
  return {
    montoSugerido: redondearMoneda(monto * (entrada.iclNuevo / entrada.iclAnterior)),
    iclAnterior: { valor: entrada.iclAnterior, fechaUsada: fechaUltimo, aproximado: false },
    iclNuevo: { valor: entrada.iclNuevo, fechaUsada: fechaNueva, aproximado: false },
  };
}

export function calcularAjustePorcentaje(montoActual: number, porcentaje: number): number | null {
  if (!(montoActual > 0) || !Number.isFinite(porcentaje)) return null;
  return redondearMoneda(montoActual * (1 + porcentaje / 100));
}

function cuotaCobrada(cuota: Cuota, pagosPorCuota: Set<string>): boolean {
  return pagosPorCuota.has(cuota.id);
}

/**
 * Aplica un nuevo monto desde `fechaAjuste` a cuotas aún no cobradas y no vencidas.
 * Actualiza montoMensual, último y próximo ajuste. No toca cobradas ni vencidas.
 */
export function aplicarAjusteAlquiler(
  datos: BaseDatos,
  entrada: {
    contratoId: string;
    nuevoMonto: number;
    fechaAjuste: string;
    hoy: string;
    frecuenciaAjuste?: FrecuenciaAjusteAlquiler;
  },
): BaseDatos {
  const contrato = datos.contratos.find(
    (c): c is ContratoAlquiler => c.tipo === "alquiler" && c.id === entrada.contratoId,
  );
  if (!contrato) return datos;
  const monto = redondearMoneda(entrada.nuevoMonto);
  if (!(monto > 0) || !esFechaISO(entrada.fechaAjuste) || !esFechaISO(entrada.hoy)) return datos;

  const cobradas = new Set(
    datos.pagos.filter((p) => p.tipo === "cuota" && p.cuotaId).map((p) => p.cuotaId!),
  );
  const cuotas = datos.cuotas.map((cuota) => {
    if (cuota.contratoId !== contrato.id) return cuota;
    if (cuotaCobrada(cuota, cobradas)) return cuota;
    if (cuota.fechaVencimiento < entrada.hoy) return cuota;
    if (cuota.fechaVencimiento < entrada.fechaAjuste) return cuota;
    return { ...cuota, monto };
  });

  const frecuencia = entrada.frecuenciaAjuste ?? contrato.frecuenciaAjuste ?? 0;
  const fechaProximoAjuste =
    frecuencia > 0
      ? proximaFechaAjuste(entrada.fechaAjuste, frecuencia, contrato.diaVencimiento) ?? undefined
      : undefined;

  const contratos = datos.contratos.map((item) =>
    item.id === contrato.id && item.tipo === "alquiler"
      ? {
          ...item,
          montoMensual: monto,
          montoTotal: redondearMoneda(
            cuotas.filter((c) => c.contratoId === contrato.id).reduce((s, c) => s + c.monto, 0),
          ),
          fechaUltimoAjuste: entrada.fechaAjuste,
          fechaProximoAjuste,
          frecuenciaAjuste: frecuencia,
        }
      : item,
  );

  return { ...datos, contratos, cuotas };
}
