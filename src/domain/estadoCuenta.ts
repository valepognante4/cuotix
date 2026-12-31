import { renovarAlquileres } from "./alquileres";
import { cuotasDePropiedad, sentidoDeContrato, type CuotaOperacion } from "./contratos";
import { esPagoDeFicha } from "./cuotas";
import { diasEntre, enAgendaCorta, esFechaISO, mismoMes } from "./fechas";
import { numeroFinito, redondearMoneda, tituloMes } from "./format";
import {
  MONEDAS,
  type BaseDatos,
  type EstadoCuenta,
  type Impuesto,
  type Moneda,
  type Propiedad,
  type TipoOperacion,
  type TipoPago,
} from "../types/models";

/** Incluye hoy y los 7 días siguientes. Ayer ya es atraso. */
export const DIAS_POR_VENCER = 7;

export interface Obligacion {
  tipo: TipoPago;
  tipoOperacion: TipoOperacion;
  sentido: "ingreso" | "egreso";
  cuotaId?: string;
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
  cuotas: CuotaOperacion[];
  cuotasPagadas: number;
  cuotasTotales: number;
  montoFinanciado: number;
  totalEsperadoCuotas: number;
  totalPagadoCuotas: number;
  saldoCuotas: number;
  /** Impagos sumados por la moneda de cada impuesto, sin convertir. */
  impuestosImpagos: Record<Moneda, number>;
  /** Cuotas de la ficha en la moneda de la propiedad + impuestos impagos por moneda. */
  saldoPendiente: Record<Moneda, number>;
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

function monedaDeImpuesto(impuesto: Impuesto, propiedad: Propiedad): Moneda {
  return impuesto.moneda === "ARS" || impuesto.moneda === "USD" ? impuesto.moneda : propiedad.moneda;
}

/** Suma impagos en la moneda de cada impuesto. No convierte ni usa la moneda de la propiedad. */
export function sumarImpuestosImpagos(
  impuestos: Impuesto[],
  propiedad: Propiedad,
): Record<Moneda, number> {
  const totales: Record<Moneda, number> = { ARS: 0, USD: 0 };
  for (const impuesto of impuestos) {
    if (impuesto.pagado || impuesto.propiedadId !== propiedad.id) continue;
    const moneda = monedaDeImpuesto(impuesto, propiedad);
    totales[moneda] = redondearMoneda(totales[moneda] + numeroFinito(impuesto.monto));
  }
  return totales;
}

/** Textos listos para mostrar: una línea por moneda con monto, sin mezclar ARS y USD. */
export function textosImpuestosImpagos(
  totales: Record<Moneda, number>,
  monedaSiVacio: Moneda,
  formato: (monto: number, moneda: Moneda) => string,
): { etiqueta: string; valor: string }[] {
  const conMonto = MONEDAS.filter((moneda) => totales[moneda] > 0);
  if (conMonto.length === 0) {
    return [{ etiqueta: "Impuestos impagos", valor: formato(0, monedaSiVacio) }];
  }
  if (conMonto.length === 1) {
    const moneda = conMonto[0]!;
    return [{ etiqueta: "Impuestos impagos", valor: formato(totales[moneda], moneda) }];
  }
  return conMonto.map((moneda) => ({
    etiqueta: `Impuestos impagos ${moneda}`,
    valor: formato(totales[moneda], moneda),
  }));
}

export interface ProximoImpuesto {
  id: string;
  concepto: string;
  fechaVencimiento: string;
  monto: number;
  moneda: Moneda;
}

export interface ImpuestosAPagarEsteMes {
  porMoneda: Record<Moneda, number>;
  atrasadosPorMoneda: Record<Moneda, number>;
  hayAtrasados: boolean;
  hayEsteMes: boolean;
  proximo: ProximoImpuesto | null;
}

/**
 * Impagos que vencen este mes más los atrasados.
 * Un anual entra solo en el mes de su vencimiento (o si ya está atrasado).
 * Los meses futuros no se suman: si no hay nada este mes, queda el próximo.
 */
export function impuestosAPagarEsteMes(
  impuestos: Impuesto[],
  propiedad: Propiedad,
  hoy: string,
): ImpuestosAPagarEsteMes {
  const porMoneda: Record<Moneda, number> = { ARS: 0, USD: 0 };
  const atrasadosPorMoneda: Record<Moneda, number> = { ARS: 0, USD: 0 };
  let proximo: ProximoImpuesto | null = null;

  const propios = impuestos
    .filter((item) => item.propiedadId === propiedad.id && !item.pagado && esFechaISO(item.fechaVencimiento))
    .sort((a, b) => a.fechaVencimiento.localeCompare(b.fechaVencimiento) || a.id.localeCompare(b.id));

  for (const impuesto of propios) {
    const moneda = monedaDeImpuesto(impuesto, propiedad);
    const monto = numeroFinito(impuesto.monto);
    const atrasado = impuesto.fechaVencimiento < hoy;
    const esteMes = mismoMes(impuesto.fechaVencimiento, hoy);
    if (atrasado || esteMes) {
      porMoneda[moneda] = redondearMoneda(porMoneda[moneda] + monto);
      if (atrasado) {
        atrasadosPorMoneda[moneda] = redondearMoneda(atrasadosPorMoneda[moneda] + monto);
      }
      continue;
    }
    if (
      impuesto.fechaVencimiento > hoy &&
      (!proximo ||
        impuesto.fechaVencimiento < proximo.fechaVencimiento ||
        (impuesto.fechaVencimiento === proximo.fechaVencimiento && impuesto.id < proximo.id))
    ) {
      proximo = {
        id: impuesto.id,
        concepto: impuesto.concepto || "Impuesto",
        fechaVencimiento: impuesto.fechaVencimiento,
        monto,
        moneda,
      };
    }
  }

  const hayEsteMes = MONEDAS.some((moneda) => porMoneda[moneda] > 0);
  return {
    porMoneda,
    atrasadosPorMoneda,
    hayAtrasados: MONEDAS.some((moneda) => atrasadosPorMoneda[moneda] > 0),
    hayEsteMes,
    proximo: hayEsteMes ? null : proximo,
  };
}

/** Texto compacto del próximo impago, para mostrar debajo del total del mes. */
export function textoProximoImpuesto(
  proximo: ProximoImpuesto,
  formato: (monto: number, moneda: Moneda) => string,
  fecha: (iso: string) => string,
): string {
  return `Próximo: ${proximo.concepto} · ${fecha(proximo.fechaVencimiento)} · ${formato(proximo.monto, proximo.moneda)}`;
}

/** Líneas del detalle: este mes + atrasados, o “Nada este mes” si no hay vencimientos ahora. */
export function textosImpuestosAPagarEsteMes(
  resumen: ImpuestosAPagarEsteMes,
  monedaSiVacio: Moneda,
  formato: (monto: number, moneda: Moneda) => string,
  fecha: (iso: string) => string,
): { etiqueta: string; valor: string }[] {
  if (!resumen.hayEsteMes) {
    if (resumen.proximo) {
      return [{ etiqueta: "Impuestos a pagar este mes", valor: "Nada este mes" }];
    }
    return [{ etiqueta: "Impuestos a pagar este mes", valor: formato(0, monedaSiVacio) }];
  }

  const conMonto = MONEDAS.filter((moneda) => resumen.porMoneda[moneda] > 0);
  const lineas =
    conMonto.length === 1
      ? [{ etiqueta: "Impuestos a pagar este mes", valor: formato(resumen.porMoneda[conMonto[0]!], conMonto[0]!) }]
      : conMonto.map((moneda) => ({
          etiqueta: `Impuestos a pagar este mes ${moneda}`,
          valor: formato(resumen.porMoneda[moneda], moneda),
        }));
  if (resumen.hayAtrasados) {
    const atrasados = MONEDAS.filter((moneda) => resumen.atrasadosPorMoneda[moneda] > 0);
    if (atrasados.length === 1) {
      const moneda = atrasados[0]!;
      lineas.push({
        etiqueta: "Incluye atrasados",
        valor: formato(resumen.atrasadosPorMoneda[moneda], moneda),
      });
    } else {
      for (const moneda of atrasados) {
        lineas.push({
          etiqueta: `Incluye atrasados ${moneda}`,
          valor: formato(resumen.atrasadosPorMoneda[moneda], moneda),
        });
      }
    }
  }
  return lineas;
}

export function evaluarPropiedad(
  propiedad: Propiedad,
  datos: BaseDatos,
  hoy: string,
): ResumenPropiedad {
  const impuestosPropios = datos.impuestos.filter((item) => item.propiedadId === propiedad.id);
  const pagosPropios = datos.pagos.filter((item) => item.propiedadId === propiedad.id);
  const cuotas = cuotasDePropiedad(datos, propiedad);
  // El saldo de la ficha no mezcla contratos adicionales ni sus monedas.
  const principales = cuotas.filter((cuota) => cuota.contratoId === propiedad.contratoAlquilerId);
  const cuotasPagadas = cuotas.filter((cuota) => cuota.pagada).length;
  const totalEsperadoCuotas = redondearMoneda(principales.reduce((suma, cuota) => suma + cuota.monto, 0));
  const alquiler = propiedad.tipoOperacion === "alquiler";
  const totalPagadoCuotas = redondearMoneda(alquiler
    ? principales.reduce((suma, cuota) => suma + cuota.montoPagado, 0)
    : pagosPropios.filter(esPagoDeFicha).reduce((suma, pago) => suma + numeroFinito(pago.monto), 0));
  const saldoCuotas = redondearMoneda(alquiler
    ? principales.reduce((suma, cuota) => suma + cuota.pendiente, 0)
    : Math.max(0, totalEsperadoCuotas - totalPagadoCuotas));
  const montoFinanciado = propiedad.esFinanciado
    ? redondearMoneda(
        Math.max(0, numeroFinito(propiedad.precioTotal) - numeroFinito(propiedad.entregaInicial)),
      )
    : 0;
  const impuestosImpagos = sumarImpuestosImpagos(impuestosPropios, propiedad);
  const saldoPendiente: Record<Moneda, number> = {
    ARS: impuestosImpagos.ARS,
    USD: impuestosImpagos.USD,
  };
  saldoPendiente[propiedad.moneda] = redondearMoneda(saldoPendiente[propiedad.moneda] + saldoCuotas);

  const obligaciones: Array<Obligacion & { clase: "atrasado" | "por_vencer" | "futuro" }> = [];

  for (const cuota of cuotas) {
    if (cuota.pagada || !esFechaISO(cuota.fechaVencimiento)) continue;
    const dias = diasEntre(hoy, cuota.fechaVencimiento);
    obligaciones.push({
      tipo: "cuota",
      tipoOperacion: cuota.tipoOperacion,
      sentido: sentidoDeContrato(cuota.tipoOperacion),
      cuotaId: cuota.cuotaId,
      propiedadId: propiedad.id,
      tituloPropiedad: propiedad.titulo || "Sin título",
      etiqueta: cuota.tipoOperacion === "alquiler" ? tituloMes(cuota.fechaVencimiento) : `Cuota ${cuota.numero}`,
      fechaVencimiento: cuota.fechaVencimiento,
      monto: cuota.pendiente,
      moneda: cuota.moneda,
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
      tipoOperacion: propiedad.tipoOperacion,
      sentido: "egreso",
      propiedadId: propiedad.id,
      tituloPropiedad: propiedad.titulo || "Sin título",
      etiqueta: impuesto.concepto || "Impuesto",
      fechaVencimiento: impuesto.fechaVencimiento,
      monto: numeroFinito(impuesto.monto),
      moneda: monedaDeImpuesto(impuesto, propiedad),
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
    saldoPendiente,
    planIncompleto: propiedad.esFinanciado && principales.length === 0,
    diferenciaPlan: !alquiler && principales.length > 0 ? redondearMoneda(montoFinanciado - totalEsperadoCuotas) : 0,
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

export function evaluarCartera(base: BaseDatos, hoy: string): Cartera {
  const datos = renovarAlquileres(base, hoy);
  const porId: Record<string, ResumenPropiedad> = {};
  const saldoPorMoneda: Record<Moneda, number> = { ARS: 0, USD: 0 };

  for (const propiedad of datos.propiedades) {
    const resumen = evaluarPropiedad(propiedad, datos, hoy);
    porId[propiedad.id] = resumen;
    for (const moneda of MONEDAS) {
      saldoPorMoneda[moneda] = redondearMoneda(saldoPorMoneda[moneda] + resumen.saldoPendiente[moneda]);
    }
    for (const cuota of resumen.cuotas) {
      if (cuota.contratoId === propiedad.contratoAlquilerId) continue;
      saldoPorMoneda[cuota.moneda] = redondearMoneda(saldoPorMoneda[cuota.moneda] + cuota.pendiente);
    }
  }

  const resumenes = Object.values(porId);
  const atrasados = resumenes.flatMap((item) => item.atrasados).sort(porFecha);
  const porVencer = resumenes.flatMap((item) => item.porVencer).sort(porFecha);
  // Alquileres: la agenda pública solo llega al mes siguiente; la ventana de 12 queda en porId.
  const masAdelante = resumenes
    .flatMap((item) => item.futuros)
    .filter((item) => item.tipoOperacion !== "alquiler" || enAgendaCorta(item.fechaVencimiento, hoy))
    .sort(porFecha);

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
  ventas: number;
  alquileres: number;
}

export interface SaldoTotalMoneda {
  moneda: Moneda;
  aPagar: number;
  aCobrar: number;
}

export interface SaldoTotalRestante {
  porMoneda: SaldoTotalMoneda[];
  planIncompleto: boolean;
}

export type FiltroCartera = {
  propiedadId?: string | null;
  tipoOperacion?: TipoOperacion | null;
};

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

function cuotasPendientes({ general }: Cartera) {
  return [...general.atrasados, ...general.porVencer, ...general.masAdelante].filter((item) => item.tipo === "cuota");
}

function cuotasFiltradas(cartera: Cartera, filtro?: FiltroCartera) {
  return cuotasPendientes(cartera).filter((item) => {
    if (filtro?.propiedadId && item.propiedadId !== filtro.propiedadId) return false;
    if (filtro?.tipoOperacion && item.tipoOperacion !== filtro.tipoOperacion) return false;
    return true;
  });
}

function impuestosDelMes(cartera: Cartera, hoy: string, filtro?: FiltroCartera): Obligacion[] {
  return [...cartera.general.atrasados, ...cartera.general.porVencer, ...cartera.general.masAdelante]
    .filter((item) => item.tipo === "impuesto")
    .filter((item) => {
      if (!mismoMes(item.fechaVencimiento, hoy)) return false;
      if (filtro?.propiedadId && item.propiedadId !== filtro.propiedadId) return false;
      if (filtro?.tipoOperacion && item.tipoOperacion !== filtro.tipoOperacion) return false;
      return true;
    });
}

/** Atrasados primero; dentro de cada grupo, por fecha y concepto. */
export function ordenarListaInicio(items: Obligacion[]): Obligacion[] {
  return [...items].sort((a, b) => {
    const atrasoA = a.diasHastaVencimiento < 0 ? 0 : 1;
    const atrasoB = b.diasHastaVencimiento < 0 ? 0 : 1;
    if (atrasoA !== atrasoB) return atrasoA - atrasoB;
    return porFecha(a, b);
  });
}

/**
 * Ítems que arman el resumen del mes: cuotas pendientes e impuestos impagos de ese mes.
 * A pagar: compras e impuestos. A cobrar: ventas y alquileres.
 */
export function itemsResumenDelMes(
  datos: BaseDatos,
  hoy: string,
  cartera = evaluarCartera(datos, hoy),
  filtro?: FiltroCartera,
): { aPagar: Obligacion[]; aCobrar: Obligacion[] } {
  const cuotas = cuotasFiltradas(cartera, filtro).filter((item) => mismoMes(item.fechaVencimiento, hoy));
  const impuestos = impuestosDelMes(cartera, hoy, filtro);
  return {
    aPagar: ordenarListaInicio([
      ...cuotas.filter((item) => item.sentido === "egreso"),
      ...impuestos,
    ]),
    aCobrar: ordenarListaInicio(cuotas.filter((item) => item.sentido === "ingreso")),
  };
}

export function conceptoListaInicio(item: Obligacion): string {
  if (item.tipo === "impuesto") return `Impuesto · ${item.etiqueta}`;
  if (item.tipoOperacion === "alquiler") return `Cuota · ${item.etiqueta}`;
  return item.etiqueta.startsWith("Cuota") ? item.etiqueta : `Cuota · ${item.etiqueta}`;
}

/**
 * Cuotas pendientes del mes + impuestos impagos del mes (van a "a pagar").
 * Depósitos no entran. El saldo total restante excluye impuestos aparte.
 */
export function resumenDelMes(
  datos: BaseDatos,
  hoy: string,
  cartera = evaluarCartera(datos, hoy),
  filtro?: FiltroCartera,
): MovimientoMes[] {
  const { aPagar, aCobrar } = itemsResumenDelMes(datos, hoy, cartera, filtro);
  const mes = [...aPagar.filter((item) => item.tipo === "cuota"), ...aCobrar];
  const impuestosMes = aPagar.filter((item) => item.tipo === "impuesto");

  return MONEDAS.map((moneda) => {
    const totales = { compra: 0, venta: 0, alquiler: 0 };
    for (const item of mes) {
      if (item.moneda !== moneda) continue;
      totales[item.tipoOperacion] = redondearMoneda(totales[item.tipoOperacion] + item.monto);
    }
    const impuestos = redondearMoneda(
      impuestosMes.filter((item) => item.moneda === moneda).reduce((suma, item) => suma + item.monto, 0),
    );
    const { compra, venta: ventas, alquiler: alquileres } = totales;
    const pagar = redondearMoneda(compra + impuestos);
    return { moneda, aPagar: pagar, ventas, alquileres, aCobrar: redondearMoneda(ventas + alquileres) };
  }).filter((item) => item.aPagar > 0 || item.aCobrar > 0);
}

/**
 * Suma el pendiente de todas las cuotas de compra y venta (atrasadas y futuras).
 * Los alquileres no entran: no tienen un total que se agote.
 */
export function saldoTotalRestante(cartera: Cartera, filtro?: FiltroCartera): SaldoTotalRestante {
  if (filtro?.tipoOperacion === "alquiler") {
    return { porMoneda: [], planIncompleto: false };
  }
  const cuotas = cuotasFiltradas(cartera, filtro).filter(
    (item) => item.tipoOperacion === "compra" || item.tipoOperacion === "venta",
  );
  const porMoneda = MONEDAS.map((moneda) => {
    const delTipo = cuotas.filter((item) => item.moneda === moneda);
    return {
      moneda,
      aPagar: redondearMoneda(
        delTipo.filter((item) => item.sentido === "egreso").reduce((suma, item) => suma + item.monto, 0),
      ),
      aCobrar: redondearMoneda(
        delTipo.filter((item) => item.sentido === "ingreso").reduce((suma, item) => suma + item.monto, 0),
      ),
    };
  }).filter((item) => item.aPagar > 0 || item.aCobrar > 0);

  const planIncompleto = Object.values(cartera.porId).some((resumen) => {
    if (!resumen.planIncompleto) return false;
    if (filtro?.propiedadId && resumen.propiedadId !== filtro.propiedadId) return false;
    return true;
  });

  return { porMoneda, planIncompleto };
}

/** Cuotas impagas más cercanas, vencidas primero. */
export function proximosVencimientos(datos: BaseDatos, hoy: string, limite = 5, cartera = evaluarCartera(datos, hoy)): ProximoVencimiento[] {
  const items = cuotasPendientes(cartera).map((item) => ({
    ...item, titulo: item.tituloPropiedad, numero: item.numeroCuota!,
  }));
  items.sort((a, b) => {
    if (a.fechaVencimiento === b.fechaVencimiento) return a.titulo.localeCompare(b.titulo, "es");
    return a.fechaVencimiento < b.fechaVencimiento ? -1 : 1;
  });
  return items.slice(0, limite);
}

/** Propiedades del tipo, incluyendo una compra que también tiene contrato de alquiler. */
export function propiedadesDeOperacion(
  datos: BaseDatos,
  operacion: TipoOperacion | null,
): Propiedad[] {
  if (!operacion) return datos.propiedades;
  const conContrato = new Set(
    datos.contratos.filter((contrato) => contrato.tipo === operacion).map((contrato) => contrato.propiedadId),
  );
  return datos.propiedades.filter(
    (propiedad) => propiedad.tipoOperacion === operacion || conContrato.has(propiedad.id),
  );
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
