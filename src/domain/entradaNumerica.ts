import { MAX_DECIMALES_MONTO, MAX_DIGITOS_ENTEROS_MONTO } from "./format";
import { MAX_DIGITOS_SUPERFICIE } from "./validaciones";

export type LimiteEntradaNumerica = {
  maximoEnteros: number;
  maximoDecimales: number;
  maximoValor?: number;
  agruparMiles: boolean;
  conservarCeros?: boolean;
};

export const LIMITE_MONTO: LimiteEntradaNumerica = {
  maximoEnteros: MAX_DIGITOS_ENTEROS_MONTO,
  maximoDecimales: MAX_DECIMALES_MONTO,
  agruparMiles: true,
};

export const LIMITE_SUPERFICIE: LimiteEntradaNumerica = {
  maximoEnteros: MAX_DIGITOS_SUPERFICIE,
  maximoDecimales: MAX_DECIMALES_MONTO,
  agruparMiles: true,
};

export function limpiarEntradaNumerica(texto: string, permitirComa: boolean): string {
  let base = texto;
  if (permitirComa && !base.includes(",") && /\.\d{0,2}$/.test(base) && !/\.\d{3}(?:\.|$)/.test(base)) {
    base = base.replace(/\.(?=\d{0,2}$)/, ",");
  }
  let limpio = base.replace(/\./g, "").replace(permitirComa ? /[^\d,]/g : /\D/g, "");
  if (!permitirComa) return limpio;
  const coma = limpio.indexOf(",");
  if (coma === -1) return limpio;
  return `${limpio.slice(0, coma + 1)}${limpio.slice(coma + 1).replace(/,/g, "")}`;
}

export function sinPuntosDeMiles(valor: string): string {
  return valor.replace(/\./g, "");
}

export function maxLengthNumerico(valorVisible: string, limite: LimiteEntradaNumerica): number {
  const visible = sinPuntosDeMiles(valorVisible);
  const coma = visible.indexOf(",");
  const tope = coma === -1 ? limite.maximoEnteros : coma + 1 + limite.maximoDecimales;
  return Math.max(tope, visible.length);
}

export function formatearNumeroAlSalir(valor: string, limite: LimiteEntradaNumerica): string {
  const limpio = limpiarEntradaNumerica(valor, limite.maximoDecimales > 0);
  if (!limpio) return "";
  if (!limite.agruparMiles) return limpio;
  const coma = limpio.indexOf(",");
  const enteros = coma === -1 ? limpio : limpio.slice(0, coma);
  const decimales = coma === -1 ? "" : limpio.slice(coma + 1);
  const base = enteros || (coma === -1 ? "" : "0");
  if (!base) return "";
  const conMiles = base.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return coma === -1 ? conMiles : `${conMiles},${decimales}`;
}
