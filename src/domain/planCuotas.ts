import { esPagoDeFicha } from "./cuotas";
import { numeroFinito, redondearMoneda } from "./format";
import type { Pago } from "../types/models";

export const NOTA_CUOTA_YA_PAGADA = "Cargada como ya pagada";
export const MEDIO_CUOTA_YA_PAGADA = "Otro";

export type PagoSinId = Omit<Pago, "id">;

/**
 * Completa o retira los pagos sintéticos de las cuotas marcadas como ya pagadas.
 * No toca pagos cargados a mano. El saldo sigue saliendo de esos pagos.
 */
export function diferenciaCuotasYaPagadas(args: {
  propiedadId: string;
  montoCuota: number;
  pagadas: number;
  pagos: Pago[];
  fechaPago: string;
}): { agregar: PagoSinId[]; quitarIds: string[] } {
  const monto = redondearMoneda(numeroFinito(args.montoCuota));
  const pagadas = Number.isInteger(args.pagadas) && args.pagadas > 0 ? args.pagadas : 0;
  const propios = args.pagos.filter(
    (pago) => pago.propiedadId === args.propiedadId && esPagoDeFicha(pago),
  );
  const agregar: PagoSinId[] = [];

  if (monto > 0) {
    for (let numero = 1; numero <= pagadas; numero += 1) {
      const cubierto = redondearMoneda(
        propios
          .filter((pago) => pago.numeroCuota === numero)
          .reduce((suma, pago) => suma + numeroFinito(pago.monto), 0),
      );
      const falta = redondearMoneda(monto - cubierto);
      if (falta > 0) {
        agregar.push({
          propiedadId: args.propiedadId,
          tipo: "cuota",
          numeroCuota: numero,
          monto: falta,
          fechaPago: args.fechaPago,
          medioPago: MEDIO_CUOTA_YA_PAGADA,
          nota: NOTA_CUOTA_YA_PAGADA,
        });
      }
    }
  }

  const quitarIds = propios
    .filter(
      (pago) =>
        pago.nota === NOTA_CUOTA_YA_PAGADA &&
        (pago.numeroCuota == null || pago.numeroCuota > pagadas),
    )
    .map((pago) => pago.id);

  return { agregar, quitarIds };
}
