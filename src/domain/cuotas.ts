import { esFechaISO, sumarMeses } from "./fechas";
import { numeroFinito, redondearMoneda } from "./format";
import type { Cuota, Pago, Propiedad } from "../types/models";

export const MAXIMO_CUOTAS = 600;

export interface CuotaProgramada extends Pick<Cuota, "numero" | "fechaVencimiento" | "monto"> {
  montoPagado: number;
  pendiente: number;
  pagada: boolean;
}

/** Un contrato puede tener una cuota del mismo número que la del plan original. */
export function esPagoDeFicha(pago: Pago): boolean {
  return pago.tipo === "cuota" && pago.cuotaId == null;
}

/** Desplazamiento del plan. 0 conserva el calendario histórico: la cuota 1 vence en `fechaInicio`. */
export function cuotasAdelantadasDe(propiedad: Propiedad): number {
  const cantidad = propiedad.cantidadCuotas;
  const pagadas = propiedad.cuotasAdelantadas;
  if (
    cantidad == null ||
    pagadas == null ||
    !Number.isInteger(pagadas) ||
    pagadas <= 0 ||
    pagadas >= cantidad
  ) {
    return 0;
  }
  return pagadas;
}

/**
 * Sin cuotas adelantadas, la cuota 1 vence en `fechaInicio` y cada siguiente suma un mes.
 * Con cuotas adelantadas, `fechaInicio` es el vencimiento de la primera pendiente
 * y las anteriores se cuentan hacia atrás.
 * Una cuota está paga cuando la suma de pagos de ese número cubre el monto.
 */
export function armarCuotas(propiedad: Propiedad, pagos: Pago[]): CuotaProgramada[] {
  if (!propiedad.esFinanciado) return [];
  const cantidad = propiedad.cantidadCuotas;
  const monto = numeroFinito(propiedad.montoCuota);
  if (
    cantidad == null ||
    !Number.isInteger(cantidad) ||
    cantidad < 1 ||
    cantidad > MAXIMO_CUOTAS ||
    monto <= 0 ||
    !esFechaISO(propiedad.fechaInicio)
  ) {
    return [];
  }

  const pagadoPorNumero = new Map<number, number>();
  for (const pago of pagos) {
    if (pago.propiedadId !== propiedad.id || !esPagoDeFicha(pago) || pago.numeroCuota == null) {
      continue;
    }
    const acumulado = pagadoPorNumero.get(pago.numeroCuota) ?? 0;
    pagadoPorNumero.set(pago.numeroCuota, redondearMoneda(acumulado + numeroFinito(pago.monto)));
  }

  const adelantadas = cuotasAdelantadasDe(propiedad);
  return Array.from({ length: cantidad }, (_, indice) => {
    const numero = indice + 1;
    const montoPagado = pagadoPorNumero.get(numero) ?? 0;
    const pendiente = redondearMoneda(Math.max(0, monto - montoPagado));
    return {
      numero,
      fechaVencimiento: sumarMeses(propiedad.fechaInicio, indice - adelantadas),
      monto,
      montoPagado,
      pendiente,
      pagada: pendiente <= 0,
    };
  });
}
