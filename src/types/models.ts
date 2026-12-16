export const TIPOS_OPERACION = ["compra", "venta"] as const;
export type TipoOperacion = (typeof TIPOS_OPERACION)[number];

export const ESTADOS_PROPIEDAD = [
  "en_financiacion",
  "cancelada",
  "en_venta",
  "alquilada",
  "escrituracion_pendiente",
] as const;
export type EstadoPropiedad = (typeof ESTADOS_PROPIEDAD)[number];

export const MONEDAS = ["ARS", "USD"] as const;
export type Moneda = (typeof MONEDAS)[number];

export const TIPOS_INMUEBLE = ["casa", "departamento", "terreno", "local"] as const;
export type TipoInmueble = (typeof TIPOS_INMUEBLE)[number];

export const TIPOS_PAGO = ["cuota", "impuesto"] as const;
export type TipoPago = (typeof TIPOS_PAGO)[number];

export const CONCEPTOS_IMPUESTO = [
  "Municipal",
  "Inmobiliario / Rentas",
  "Expensas",
  "Otro",
] as const;

export const MEDIOS_PAGO = [
  "Efectivo",
  "Transferencia",
  "Débito",
  "Crédito",
  "Otro",
] as const;

/** Estado de cuenta. Es independiente del estado comercial de la propiedad. */
export const ESTADOS_CUENTA = ["al_dia", "por_vencer", "atrasado"] as const;
export type EstadoCuenta = (typeof ESTADOS_CUENTA)[number];

export interface Propiedad {
  id: string;
  titulo: string;
  direccion: string;
  tipoOperacion: TipoOperacion;
  estadoPropiedad: EstadoPropiedad;
  moneda: Moneda;
  precioTotal: number;
  entregaInicial: number;
  esFinanciado: boolean;
  cantidadCuotas?: number;
  montoCuota?: number;
  /**
   * Cuotas ya pagadas al armar el plan. Si está, `fechaInicio` es el vencimiento
   * de la primera cuota pendiente. Si no, `fechaInicio` sigue siendo la cuota 1.
   */
  cuotasAdelantadas?: number;
  /**
   * Vencimiento de la próxima cuota pendiente si hay cuotas adelantadas.
   * Si no, vencimiento de la cuota 1, o fecha de la operación sin financiación.
   * Formato YYYY-MM-DD.
   */
  fechaInicio: string;
  notas: string;
  /** Ruta relativa dentro de la carpeta de documentos, por ejemplo `fotos/uuid.jpg`. */
  foto?: string;
  tipoInmueble?: TipoInmueble;
  dormitorios?: number;
  banos?: number;
  ambientes?: number;
  superficieTotal?: number;
  superficieCubierta?: number;
  cochera?: boolean;
}

export interface Impuesto {
  id: string;
  propiedadId: string;
  concepto: string;
  monto: number;
  fechaVencimiento: string;
  pagado: boolean;
}

export interface Pago {
  id: string;
  propiedadId: string;
  tipo: TipoPago;
  impuestoId?: string;
  numeroCuota?: number;
  monto: number;
  fechaPago: string;
  medioPago: string;
  nota: string;
}

export interface BaseDatos {
  propiedades: Propiedad[];
  impuestos: Impuesto[];
  pagos: Pago[];
}

export const BASE_VACIA: BaseDatos = {
  propiedades: [],
  impuestos: [],
  pagos: [],
};
