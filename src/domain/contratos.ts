import {
  ESTADOS_COMERCIALES,
  type BaseDatos,
  type EstadoComercial,
  type Moneda,
  type Pago,
  type Propiedad,
  type TipoContrato,
} from "../types/models";
import { armarCuotas, type CuotaProgramada } from "./cuotas";
import { numeroFinito, redondearMoneda } from "./format";

/** «En financiación» y «cancelada» no indican si la propiedad se vende o se alquila. */
export function estadoComercialDe(propiedad: Propiedad): EstadoComercial | undefined {
  return ESTADOS_COMERCIALES.find((estado) => estado === propiedad.estadoPropiedad);
}

export function sentidoDeContrato(tipo: TipoContrato): "ingreso" | "egreso" {
  return tipo === "compra" ? "egreso" : "ingreso";
}

/** Vista de compatibilidad: el plan de la ficha no se duplica en contratos ni en cuotas. */
export function planesDePropiedad(datos: BaseDatos, propiedad: Propiedad) {
  const contratos = datos.contratos.filter((item) => item.propiedadId === propiedad.id);
  const planes = contratos.map((contrato) => ({
    origen: "contrato" as const,
    contrato,
    tipo: contrato.tipo,
    sentido: sentidoDeContrato(contrato.tipo),
    moneda: contrato.moneda,
    cuotas: datos.cuotas.filter((cuota) => cuota.contratoId === contrato.id),
  }));
  if (!propiedad.esFinanciado || propiedad.tipoOperacion === "alquiler") return planes;
  return [
    {
      origen: "ficha" as const,
      tipo: propiedad.tipoOperacion,
      sentido: sentidoDeContrato(propiedad.tipoOperacion),
      moneda: propiedad.moneda,
      cuotas: armarCuotas(propiedad, datos.pagos),
    },
    ...planes,
  ];
}

export interface CuotaOperacion extends CuotaProgramada {
  cuotaId?: string;
  contratoId?: string;
  tipoOperacion: TipoContrato;
  moneda: Moneda;
}

export function cuotasDePropiedad(datos: BaseDatos, propiedad: Propiedad): CuotaOperacion[] {
  const abonado = new Map<string, number>();
  for (const pago of datos.pagos) {
    if (pago.propiedadId === propiedad.id && pago.tipo === "cuota" && pago.cuotaId) {
      abonado.set(pago.cuotaId, redondearMoneda((abonado.get(pago.cuotaId) ?? 0) + numeroFinito(pago.monto)));
    }
  }
  const cuotas: CuotaOperacion[] = [];
  for (const plan of planesDePropiedad(datos, propiedad)) {
    const operacion = { tipoOperacion: plan.tipo, moneda: plan.moneda };
    if (plan.origen === "ficha") {
      for (const cuota of plan.cuotas) cuotas.push({ ...cuota, ...operacion });
    } else {
      for (const cuota of plan.cuotas) {
        const montoPagado = abonado.get(cuota.id) ?? 0;
        const pendiente = redondearMoneda(Math.max(0, cuota.monto - montoPagado));
        cuotas.push({
          ...cuota, ...operacion, cuotaId: cuota.id, montoPagado, pendiente, pagada: pendiente === 0,
        });
      }
    }
  }
  return cuotas;
}

/** Se valida dentro de la cola de escrituras: el saldo puede haber cambiado desde que se abrió el formulario. */
export class ErrorCobro extends Error {}

export function verificarCobro(datos: BaseDatos, pago: Pago) {
  if (pago.tipo !== "cuota" || !pago.cuotaId) return;
  const propiedad = datos.propiedades.find((p) => p.id === pago.propiedadId);
  const cuota = propiedad && cuotasDePropiedad(datos, propiedad).find((c) => c.cuotaId === pago.cuotaId);
  if (!cuota || cuota.numero !== pago.numeroCuota) {
    throw new ErrorCobro("La cuota cambió. Volvé a elegir el vencimiento.");
  }
  if (cuota.pagada) throw new ErrorCobro("La cuota ya está paga.");
  if (cuota.tipoOperacion === "alquiler" && (!Number.isFinite(pago.monto) || pago.monto <= 0 || pago.monto > cuota.pendiente)) {
    throw new ErrorCobro("Revisá el monto y el saldo pendiente del alquiler.");
  }
}

export type BajaPropiedad = {
  propiedad: Propiedad;
  impuestos: BaseDatos["impuestos"];
  pagos: BaseDatos["pagos"];
  contratos: BaseDatos["contratos"];
  cuotas: BaseDatos["cuotas"];
};

export function recortePropiedad(datos: BaseDatos, id: string): BajaPropiedad | null {
  const propiedad = datos.propiedades.find((item) => item.id === id);
  if (!propiedad) return null;
  const contratos = datos.contratos.filter((item) => item.propiedadId === id);
  const ids = new Set(contratos.map((item) => item.id));
  return {
    propiedad,
    impuestos: datos.impuestos.filter((item) => item.propiedadId === id),
    pagos: datos.pagos.filter((item) => item.propiedadId === id),
    contratos,
    cuotas: datos.cuotas.filter((item) => ids.has(item.contratoId)),
  };
}

/** La baja no elimina personas, que pueden intervenir en otras operaciones. */
export function sinPropiedad(datos: BaseDatos, id: string): BaseDatos {
  const contratos = new Set(datos.contratos.filter((item) => item.propiedadId === id).map((item) => item.id));
  return {
    ...datos,
    propiedades: datos.propiedades.filter((item) => item.id !== id),
    impuestos: datos.impuestos.filter((item) => item.propiedadId !== id),
    pagos: datos.pagos.filter((item) => item.propiedadId !== id),
    contratos: datos.contratos.filter((item) => item.propiedadId !== id),
    cuotas: datos.cuotas.filter((item) => !contratos.has(item.contratoId)),
  };
}

/** Restaura una baja reciente sin duplicar si ya volvió a la cartera. */
export function restaurarPropiedad(datos: BaseDatos, baja: BajaPropiedad): BaseDatos {
  if (datos.propiedades.some((item) => item.id === baja.propiedad.id)) return datos;
  return {
    ...datos,
    propiedades: [baja.propiedad, ...datos.propiedades],
    impuestos: [...baja.impuestos, ...datos.impuestos],
    pagos: [...baja.pagos, ...datos.pagos],
    contratos: [...baja.contratos, ...datos.contratos],
    cuotas: [...baja.cuotas, ...datos.cuotas],
  };
}
