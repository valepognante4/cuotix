import { armarCuotas, type CuotaProgramada } from "./cuotas";
import { diasEntre, esFechaISO, mismoMes } from "./fechas";
import { numeroFinito, redondearMoneda } from "./format";
import {
  MONEDAS,
  type BaseDatos,
  type EstadoCuenta,
  type Impuesto,
  type Moneda,
  type Pago,
  type Propiedad,
  type TipoPago,
} from "../types/models";

/** Incluye hoy y los 7 días siguientes. Ayer ya es atraso. */
export const DIAS_POR_VENCER = 7;

export interface Obligacion {
  tipo: TipoPago;
  propiedadId: string;
  tituloPropiedad: string;
  etiqueta: string;
  fechaVencimiento: string;
  monto: number;
  moneda: Moneda;
  numeroCuota?: number;
  impuestoId?: string;
  diasHastaVencimiento: number;
}

export interface ResumenPropiedad {
  propiedadId: string;
  estado: EstadoCuenta;
  cuotas: CuotaProgramada[];
  cuotasPagadas: number;
  cuotasTotales: number;
  montoFinanciado: number;
  totalEsperadoCuotas: number;
  totalPagadoCuotas: number;
  saldoCuotas: number;
  impuestosImpagos: number;
  saldoPendiente: number;
  planIncompleto: boolean;
  /** precio − entrega − total del plan. El saldo operativo usa el plan de cuotas. */
  diferenciaPlan: number;
  atrasados: Obligacion[];
  porVencer: Obligacion[];
  futuros: Obligacion[];
  proxima?: Obligacion;
}

export interface ResumenGeneral {
  estado: EstadoCuenta;
  totalPropiedades: number;
  alDia: number;
  propiedadesPorVencer: number;
  atrasadas: number;
  saldoPorMoneda: Record<Moneda, number>;
  atrasados: Obligacion[];
  porVencer: Obligacion[];
  masAdelante: Obligacion[];
}

export interface Cartera {
  hoy: string;
  general: ResumenGeneral;
  porId: Record<string, ResumenPropiedad>;
}

function claseDe(dias: number): "atrasado" | "por_vencer" | "futuro" {
  if (dias < 0) return "atrasado";
  if (dias <= DIAS_POR_VENCER) return "por_vencer";
  return "futuro";
}

function estadoDe(atrasados: number, porVencer: number): EstadoCuenta {
  if (atrasados > 0) return "atrasado";
  if (porVencer > 0) return "por_vencer";
  return "al_dia";
}

function porFecha(a: Obligacion, b: Obligacion): number {
  if (a.fechaVencimiento === b.fechaVencimiento) {
    return a.etiqueta.localeCompare(b.etiqueta, "es");
  }
  return a.fechaVencimiento < b.fechaVencimiento ? -1 : 1;
}

export function evaluarPropiedad(
  propiedad: Propiedad,
  impuestos: Impuesto[],
  pagos: Pago[],
  hoy: string,
): ResumenPropiedad {
  const impuestosPropios = impuestos.filter((item) => item.propiedadId === propiedad.id);
  const pagosPropios = pagos.filter((item) => item.propiedadId === propiedad.id);
  const cuotas = armarCuotas(propiedad, pagosPropios);
  const cuotasPagadas = cuotas.filter((cuota) => cuota.pagada).length;
  const totalEsperadoCuotas = redondearMoneda(cuotas.reduce((suma, cuota) => suma + cuota.monto, 0));
  const totalPagadoCuotas = redondearMoneda(
    pagosPropios
      .filter((pago) => pago.tipo === "cuota")
      .reduce((suma, pago) => suma + numeroFinito(pago.monto), 0),
  );
  const saldoCuotas = redondearMoneda(Math.max(0, totalEsperadoCuotas - totalPagadoCuotas));
  const montoFinanciado = propiedad.esFinanciado
    ? redondearMoneda(
        Math.max(0, numeroFinito(propiedad.precioTotal) - numeroFinito(propiedad.entregaInicial)),
      )
    : 0;
  const impuestosImpagos = redondearMoneda(
    impuestosPropios
      .filter((impuesto) => !impuesto.pagado)
      .reduce((suma, impuesto) => suma + numeroFinito(impuesto.monto), 0),
  );

  const obligaciones: Array<Obligacion & { clase: "atrasado" | "por_vencer" | "futuro" }> = [];

  for (const cuota of cuotas) {
    if (cuota.pagada || !esFechaISO(cuota.fechaVencimiento)) continue;
    const dias = diasEntre(hoy, cuota.fechaVencimiento);
    obligaciones.push({
      tipo: "cuota",
      propiedadId: propiedad.id,
      tituloPropiedad: propiedad.titulo || "Sin título",
      etiqueta: `Cuota ${cuota.numero}`,
      fechaVencimiento: cuota.fechaVencimiento,
      monto: cuota.pendiente,
      moneda: propiedad.moneda,
      numeroCuota: cuota.numero,
      diasHastaVencimiento: dias,
      clase: claseDe(dias),
    });
  }

  for (const impuesto of impuestosPropios) {
    if (impuesto.pagado || !esFechaISO(impuesto.fechaVencimiento)) continue;
    const dias = diasEntre(hoy, impuesto.fechaVencimiento);
    obligaciones.push({
      tipo: "impuesto",
      propiedadId: propiedad.id,
      tituloPropiedad: propiedad.titulo || "Sin título",
      etiqueta: impuesto.concepto || "Impuesto",
      fechaVencimiento: impuesto.fechaVencimiento,
      monto: numeroFinito(impuesto.monto),
      moneda: propiedad.moneda,
      impuestoId: impuesto.id,
      diasHastaVencimiento: dias,
      clase: claseDe(dias),
    });
  }

  const atrasados = obligaciones.filter((item) => item.clase === "atrasado").sort(porFecha);
  const porVencer = obligaciones.filter((item) => item.clase === "por_vencer").sort(porFecha);
  const futuros = obligaciones.filter((item) => item.clase === "futuro").sort(porFecha);
  const proxima = atrasados[0] ?? porVencer[0] ?? futuros[0];

  return {
    propiedadId: propiedad.id,
    estado: estadoDe(atrasados.length, porVencer.length),
    cuotas,
    cuotasPagadas,
    cuotasTotales: cuotas.length,
    montoFinanciado,
    totalEsperadoCuotas,
    totalPagadoCuotas,
    saldoCuotas,
    impuestosImpagos,
    saldoPendiente: redondearMoneda(saldoCuotas + impuestosImpagos),
    planIncompleto: propiedad.esFinanciado && cuotas.length === 0,
    diferenciaPlan: cuotas.length > 0 ? redondearMoneda(montoFinanciado - totalEsperadoCuotas) : 0,
    atrasados,
    porVencer,
    futuros,
    proxima,
  };
}

export function peorEstado(estados: EstadoCuenta[]): EstadoCuenta {
  if (estados.includes("atrasado")) return "atrasado";
  if (estados.includes("por_vencer")) return "por_vencer";
  return "al_dia";
}

export function evaluarCartera(datos: BaseDatos, hoy: string): Cartera {
  const porId: Record<string, ResumenPropiedad> = {};
  const saldoPorMoneda: Record<Moneda, number> = { ARS: 0, USD: 0 };

  for (const propiedad of datos.propiedades) {
    const resumen = evaluarPropiedad(propiedad, datos.impuestos, datos.pagos, hoy);
    porId[propiedad.id] = resumen;
    saldoPorMoneda[propiedad.moneda] = redondearMoneda(
      saldoPorMoneda[propiedad.moneda] + resumen.saldoPendiente,
    );
  }

  const resumenes = Object.values(porId);
  const atrasados = resumenes.flatMap((item) => item.atrasados).sort(porFecha);
  const porVencer = resumenes.flatMap((item) => item.porVencer).sort(porFecha);
  const masAdelante = resumenes.flatMap((item) => item.futuros).sort(porFecha);

  return {
    hoy,
    porId,
    general: {
      estado: peorEstado(resumenes.map((item) => item.estado)),
      totalPropiedades: datos.propiedades.length,
      alDia: resumenes.filter((item) => item.estado === "al_dia").length,
      propiedadesPorVencer: resumenes.filter((item) => item.estado === "por_vencer").length,
      atrasadas: resumenes.filter((item) => item.estado === "atrasado").length,
      saldoPorMoneda,
      atrasados,
      porVencer,
      masAdelante,
    },
  };
}

const ORDEN_ESTADO: Record<EstadoCuenta, number> = {
  atrasado: 0,
  por_vencer: 1,
  al_dia: 2,
};

export interface MovimientoMes {
  moneda: Moneda;
  aPagar: number;
  aCobrar: number;
}

export interface ProximoVencimiento {
  propiedadId: string;
  titulo: string;
  numero: number;
  fechaVencimiento: string;
  monto: number;
  moneda: Moneda;
  sentido: "ingreso" | "egreso";
  diasHastaVencimiento: number;
}

/** Cuotas impagas que vencen en el mes de `hoy`, separadas por moneda y por compra/venta. */
export function resumenDelMes(datos: BaseDatos, hoy: string): MovimientoMes[] {
  const totales: Record<Moneda, { aPagar: number; aCobrar: number }> = {
    ARS: { aPagar: 0, aCobrar: 0 },
    USD: { aPagar: 0, aCobrar: 0 },
  };

  for (const propiedad of datos.propiedades) {
    for (const cuota of armarCuotas(propiedad, datos.pagos)) {
      if (cuota.pagada || cuota.pendiente <= 0 || !mismoMes(cuota.fechaVencimiento, hoy)) continue;
      const lado = propiedad.tipoOperacion === "venta" ? "aCobrar" : "aPagar";
      totales[propiedad.moneda][lado] = redondearMoneda(totales[propiedad.moneda][lado] + cuota.pendiente);
    }
  }

  return MONEDAS.filter((moneda) => totales[moneda].aPagar > 0 || totales[moneda].aCobrar > 0).map(
    (moneda) => ({ moneda, aPagar: totales[moneda].aPagar, aCobrar: totales[moneda].aCobrar }),
  );
}

/** Cuotas impagas más cercanas, vencidas primero. */
export function proximosVencimientos(datos: BaseDatos, hoy: string, limite = 5): ProximoVencimiento[] {
  const items: ProximoVencimiento[] = [];
  for (const propiedad of datos.propiedades) {
    for (const cuota of armarCuotas(propiedad, datos.pagos)) {
      if (cuota.pagada || cuota.pendiente <= 0 || !esFechaISO(cuota.fechaVencimiento)) continue;
      items.push({
        propiedadId: propiedad.id,
        titulo: propiedad.titulo || "Sin título",
        numero: cuota.numero,
        fechaVencimiento: cuota.fechaVencimiento,
        monto: cuota.pendiente,
        moneda: propiedad.moneda,
        sentido: propiedad.tipoOperacion === "venta" ? "ingreso" : "egreso",
        diasHastaVencimiento: diasEntre(hoy, cuota.fechaVencimiento),
      });
    }
  }
  items.sort((a, b) => {
    if (a.fechaVencimiento === b.fechaVencimiento) return a.titulo.localeCompare(b.titulo, "es");
    return a.fechaVencimiento < b.fechaVencimiento ? -1 : 1;
  });
  return items.slice(0, limite);
}

export function ordenarPropiedades(
  propiedades: Propiedad[],
  porId: Record<string, ResumenPropiedad>,
): Propiedad[] {
  return [...propiedades].sort((a, b) => {
    const diferencia =
      ORDEN_ESTADO[porId[a.id]?.estado ?? "al_dia"] - ORDEN_ESTADO[porId[b.id]?.estado ?? "al_dia"];
    if (diferencia !== 0) return diferencia;
    return a.titulo.localeCompare(b.titulo, "es");
  });
}
