import { diasEntre, esFechaISO, hoyISO } from "./fechas";
import type { EstadoCuenta, EstadoPropiedad, Moneda, TipoInmueble, TipoOperacion } from "../types/models";

export const MAX_DIGITOS_ENTEROS_MONTO = 12;
export const MAX_DECIMALES_MONTO = 2;

export function numeroFinito(valor: unknown): number {
  return typeof valor === "number" && Number.isFinite(valor) ? valor : 0;
}

export function redondearMoneda(valor: number): number {
  return Math.round((valor + Number.EPSILON) * 100) / 100;
}

export function formatoMoneda(monto: number, moneda: Moneda): string {
  const valor = redondearMoneda(monto);
  try {
    return new Intl.NumberFormat("es-AR", {
      style: "currency",
      currency: moneda,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(valor);
  } catch {
    const texto = valor.toFixed(2).replace(".", ",");
    return moneda === "USD" ? `US$ ${texto}` : `$ ${texto}`;
  }
}

function esSeparadorDeMiles(valor: string): boolean {
  return /^\d{1,3}(\.\d{3})+$/.test(valor);
}

/**
 * Acepta enteros (`150000`), miles con punto (`150.000`) y decimales con coma
 * (`150000,50`, `150.000,50`). El punto no es separador decimal.
 */
export function parseMonto(valor: string): number | null {
  const compacto = valor.trim().replace(/\s/g, "");
  if (!compacto) return null;
  if (compacto.endsWith(",")) return parseMonto(compacto.slice(0, -1));

  if (compacto.includes(",")) {
    const [enteraConPuntos, decimal, ...resto] = compacto.split(",");
    if (resto.length > 0 || !/^\d{1,2}$/.test(decimal)) return null;
    if (enteraConPuntos.includes(".") && !esSeparadorDeMiles(enteraConPuntos)) return null;
    const entera = enteraConPuntos.replace(/\./g, "");
    if (!/^\d+$/.test(entera) || !digitosEnterosValidos(entera) || decimal.length > MAX_DECIMALES_MONTO) {
      return null;
    }
    return redondearMoneda(Number(`${entera}.${decimal}`));
  }

  if (compacto.includes(".")) {
    if (!esSeparadorDeMiles(compacto)) return null;
    const entera = compacto.replace(/\./g, "");
    if (!digitosEnterosValidos(entera)) return null;
    return redondearMoneda(Number(entera));
  }

  if (!/^\d+$/.test(compacto) || !digitosEnterosValidos(compacto)) return null;
  return redondearMoneda(Number(compacto));
}

function digitosEnterosValidos(entera: string): boolean {
  const significativos = entera.replace(/^0+(?=\d)/, "");
  return significativos.length > 0 && significativos.length <= MAX_DIGITOS_ENTEROS_MONTO;
}

/** Muestra el monto con punto de miles y coma decimal, listo para volver a parsearse. */
export function montoAInput(valor: number): string {
  const redondo = redondearMoneda(valor);
  const absoluto = Math.abs(redondo);
  const [entera, decimal] = absoluto.toFixed(2).split(".");
  const conMiles = entera.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  const texto = decimal === "00" ? conMiles : `${conMiles},${decimal}`;
  return redondo < 0 ? `-${texto}` : texto;
}

/** Campo vacío si es 0/ausente (placeholder "0"); evita el bug de escribir al lado del 0. */
export function montoACampo(valor: number | null | undefined): string {
  if (valor == null || !(valor > 0)) return "";
  return montoAInput(valor);
}

/** Entero vacío si es 0/ausente. */
export function enteroACampo(valor: number | null | undefined): string {
  if (valor == null || !(valor > 0)) return "";
  return String(Math.trunc(valor));
}

/** Solo dígitos, sin ceros a la izquierda. Vacío permitido. */
export function enmascararEntero(entrada: string, maximoDigitos?: number): string {
  const limpio = entrada.replace(/\D/g, "").replace(/^0+(?=\d)/, "");
  return maximoDigitos != null ? limpio.slice(0, maximoDigitos) : limpio;
}

/** Vacío → 0; texto inválido → null. */
export function parseMontoOCero(valor: string): number | null {
  if (!valor.trim()) return 0;
  return parseMonto(valor);
}

/** Reformatea mientras se escribe: los puntos de miles se reponen y la coma marca centavos. */
export function enmascararMonto(entrada: string, maximoEnteros = MAX_DIGITOS_ENTEROS_MONTO): string {
  let texto = entrada.replace(/\s/g, "").replace(/[^\d.,]/g, "");
  if (!texto) return "";
  if (texto.endsWith(".") && !texto.slice(0, -1).includes(",")) {
    texto = `${texto.slice(0, -1)},`;
  }
  const coma = texto.indexOf(",");
  const enteraCruda = (coma === -1 ? texto : texto.slice(0, coma))
    .replace(/\./g, "")
    .replace(/^0+(?=\d)/, "")
    .slice(0, maximoEnteros);
  const decimales = coma === -1 ? "" : texto.slice(coma + 1).replace(/\D/g, "").slice(0, MAX_DECIMALES_MONTO);
  const entera = (enteraCruda || (coma === -1 ? "" : "0")).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  if (!entera) return "";
  if (coma === -1) return entera;
  return `${entera},${decimales}`;
}

export function enmascararSuperficie(entrada: string): string {
  return enmascararMonto(entrada, 7);
}

function digitosEnteros(valor: string): number {
  const enteros = valor.trim().replace(/\s/g, "").split(",")[0]?.replace(/\./g, "").replace(/\D/g, "") ?? "";
  return enteros.replace(/^0+(?=\d)/, "").length;
}

export function enmascararMontoVisible(
  entrada: string,
  actual: string,
  maximoEnteros = MAX_DIGITOS_ENTEROS_MONTO,
): string {
  if (digitosEnteros(actual) > maximoEnteros) return enmascararMonto(entrada, 24);
  return enmascararMonto(entrada, maximoEnteros);
}

export function enmascararSuperficieVisible(entrada: string, actual: string): string {
  return enmascararMontoVisible(entrada, actual, 7);
}

export function parseEnteroPositivo(valor: string, maximo: number): number | null {
  if (!/^\d+$/.test(valor.trim())) return null;
  const numero = Number(valor.trim());
  if (!Number.isInteger(numero) || numero < 1 || numero > maximo) return null;
  return numero;
}

/** Porcentaje con coma decimal, hasta 2 decimales. */
export function enmascararPorcentaje(entrada: string): string {
  const monto = enmascararMonto(entrada);
  const enteros = monto.split(",")[0]?.replace(/\./g, "") ?? "";
  if (enteros.length > 4) {
    const recorte = enteros.slice(0, 4);
    const decimales = monto.includes(",") ? `,${monto.split(",")[1] ?? ""}` : "";
    return `${recorte.replace(/\B(?=(\d{3})+(?!\d))/g, ".")}${decimales}`;
  }
  return monto;
}

const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
const MESES_NOMBRE = [
  "Enero",
  "Febrero",
  "Marzo",
  "Abril",
  "Mayo",
  "Junio",
  "Julio",
  "Agosto",
  "Septiembre",
  "Octubre",
  "Noviembre",
  "Diciembre",
];

export function tituloMes(iso: string): string {
  if (!esFechaISO(iso)) return "";
  const [anio, mes] = iso.split("-").map(Number);
  return `${MESES_NOMBRE[mes - 1]} ${anio}`;
}

export function formatoFecha(iso: string): string {
  if (!esFechaISO(iso)) return iso;
  const [anio, mes, dia] = iso.split("-").map(Number);
  return `${dia} ${MESES[mes - 1]} ${anio}`;
}

export function fechaISOaCorta(iso: string): string {
  if (!esFechaISO(iso)) return "";
  const [anio, mes, dia] = iso.split("-");
  return `${dia}/${mes}/${anio}`;
}

export function fechaCortaDesdeInstante(iso: string): string {
  const fecha = new Date(iso);
  if (Number.isNaN(fecha.getTime())) return "";
  const dia = String(fecha.getDate()).padStart(2, "0");
  const mes = String(fecha.getMonth() + 1).padStart(2, "0");
  return `${dia}/${mes}/${fecha.getFullYear()}`;
}

export function fechaCortaAISO(texto: string): string | null {
  const coincidencia = texto.trim().match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (!coincidencia) return null;
  const dia = Number(coincidencia[1]);
  const mes = Number(coincidencia[2]);
  const anio = Number(coincidencia[3]);
  const iso = `${coincidencia[3]}-${coincidencia[2]}-${coincidencia[1]}`;
  if (!esFechaISO(iso)) return null;
  if (anio < 1900 || anio > 2200 || mes < 1 || dia < 1) return null;
  return iso;
}

export function enmascararFecha(entrada: string): string {
  const digitos = entrada.replace(/\D/g, "").slice(0, 8);
  if (digitos.length <= 2) return digitos;
  if (digitos.length <= 4) return `${digitos.slice(0, 2)}/${digitos.slice(2)}`;
  return `${digitos.slice(0, 2)}/${digitos.slice(2, 4)}/${digitos.slice(4)}`;
}

export function textoPlazo(fechaISO: string, hoy: string = hoyISO()): string {
  const dias = diasEntre(hoy, fechaISO);
  if (dias < -1) return `Venció hace ${Math.abs(dias)} días`;
  if (dias === -1) return "Venció ayer";
  if (dias === 0) return "Vence hoy";
  if (dias === 1) return "Vence mañana";
  return `Vence en ${dias} días`;
}

export const ETIQUETA_ESTADO_CUENTA: Record<EstadoCuenta, string> = {
  al_dia: "Al día",
  por_vencer: "Por vencer",
  atrasado: "Atrasado",
};

export const ETIQUETA_ESTADO_PROPIEDAD: Record<EstadoPropiedad, string> = {
  en_financiacion: "En financiación",
  cancelada: "Cancelada",
  en_venta: "En venta",
  en_alquiler: "En alquiler",
  alquilada: "Alquilada",
  vendida: "Vendida",
  escrituracion_pendiente: "Escrituración pendiente",
};

export const ETIQUETA_OPERACION: Record<TipoOperacion, string> = {
  compra: "Compra",
  venta: "Venta",
  alquiler: "Alquiler",
};

export const ETIQUETA_INMUEBLE: Record<TipoInmueble, string> = {
  casa: "Casa",
  departamento: "Departamento",
  terreno: "Terreno",
  local: "Local",
  galpon: "Galpón",
};

export function fraseEstado(estado: EstadoCuenta, total: number, atrasadas: number): string {
  if (total === 0) return "Cuando cargues una propiedad, Cuotix calcula si la cuenta está al día.";
  if (estado === "atrasado") {
    return atrasadas === 1
      ? "Hay una propiedad con cuotas o impuestos vencidos sin pagar."
      : `Hay ${atrasadas} propiedades con cuotas o impuestos vencidos sin pagar.`;
  }
  if (estado === "por_vencer") return "Hay vencimientos hoy o dentro de los próximos 7 días.";
  return "No hay cuotas ni impuestos vencidos sin pagar.";
}

export function textoSinPropiedadesVencimientos(operacion: TipoOperacion | null): string {
  if (operacion === "compra") return "No hay propiedades de compra cargadas";
  if (operacion === "venta") return "No hay propiedades de venta cargadas";
  if (operacion === "alquiler") return "No hay propiedades de alquiler cargadas";
  return "Todavía no cargaste propiedades";
}

export function tituloAvisoPago(cobro: boolean): string {
  return cobro ? "¡Cobro registrado!" : "¡Pago registrado!";
}

export function conceptoAvisoPago(entrada: {
  tipo: "cuota" | "impuesto";
  tipoOperacion?: TipoOperacion;
  numeroCuota?: number;
  fechaVencimiento?: string;
  conceptoImpuesto?: string;
}): string {
  if (entrada.tipo === "impuesto") return `Impuesto · ${entrada.conceptoImpuesto || "Impuesto"}`;
  if (entrada.tipoOperacion === "alquiler") {
    return entrada.fechaVencimiento ? `Alquiler · ${tituloMes(entrada.fechaVencimiento)}` : "Alquiler";
  }
  return entrada.numeroCuota != null ? `Cuota ${entrada.numeroCuota}` : "Cuota";
}

/** “Este mes estás al día” solo con propiedades del filtro, sin pendientes de este mes ni atrasos previos. */
export function mesVencimientosAlDia(
  hayPropiedades: boolean,
  pendientesEsteMes: number,
  atrasadosPrevios: number,
): boolean {
  return hayPropiedades && pendientesEsteMes === 0 && atrasadosPrevios === 0;
}
