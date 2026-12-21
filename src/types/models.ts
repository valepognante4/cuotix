export const TIPOS_OPERACION = ["compra", "venta", "alquiler"] as const;
export type TipoOperacion = (typeof TIPOS_OPERACION)[number];

export const ESTADOS_COMERCIALES = [
  "en_venta",
  "en_alquiler",
  "alquilada",
  "vendida",
  "escrituracion_pendiente",
] as const;
export type EstadoComercial = (typeof ESTADOS_COMERCIALES)[number];

/** Opciones del formulario anterior. No se reclasifican las fichas históricas. */
export const ESTADOS_PROPIEDAD = [
  "en_financiacion",
  "cancelada",
  "en_venta",
  "alquilada",
  "escrituracion_pendiente",
] as const;
export type EstadoPropiedad = EstadoComercial | (typeof ESTADOS_PROPIEDAD)[number];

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
  /** Operación principal. Los contratos adicionales tienen su propio sentido y moneda. */
  tipoOperacion: TipoOperacion;
  contraparteId?: string;
  contratoAlquilerId?: string;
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

/** El rol de la persona depende del contrato, no de la persona. */
export interface Persona {
  id: string;
  nombre: string;
  telefono?: string;
  dni?: string;
  email?: string;
}

export const TIPOS_CONTRATO = TIPOS_OPERACION;
export type TipoContrato = TipoOperacion;

interface ContratoBase {
  id: string;
  propiedadId: string;
  personaId: string;
  moneda: Moneda;
  fechaInicio: string;
  cantidadCuotas: number;
  montoTotal: number;
}

export interface ContratoAlquiler extends ContratoBase {
  tipo: "alquiler";
  montoMensual: number;
  fechaFin?: string;
  depositoGarantia?: number;
  ajusteCadaMeses?: number;
  /** Día pactado (1–31), aunque un mes en particular sea más corto. */
  diaVencimiento: number;
}

export interface ContratoCompraventa extends ContratoBase {
  tipo: Exclude<TipoOperacion, "alquiler">;
  entregaInicial: number;
  montoCuota: number;
  primerVencimiento: string;
}

export type Contrato = ContratoAlquiler | ContratoCompraventa;

/** La fecha de pago vive en Pago. El estado se obtiene del saldo y del vencimiento. */
export interface Cuota {
  id: string;
  contratoId: string;
  numero: number;
  monto: number;
  fechaVencimiento: string;
}

export type EstadoCuota = "pendiente" | "pagada" | "vencida";

export interface Impuesto {
  id: string;
  propiedadId: string;
  concepto: string;
  monto: number;
  /** Moneda del impuesto. Los históricos sin campo se migran desde la propiedad. */
  moneda: Moneda;
  fechaVencimiento: string;
  pagado: boolean;
}

export interface Pago {
  id: string;
  propiedadId: string;
  tipo: TipoPago;
  impuestoId?: string;
  /** Para contratos nuevos. Sin cuotaId, numeroCuota pertenece al plan de la ficha. */
  cuotaId?: string;
  numeroCuota?: number;
  monto: number;
  fechaPago: string;
  medioPago: string;
  nota: string;
}

export interface BaseDatosV1 {
  propiedades: Propiedad[];
  impuestos: Impuesto[];
  pagos: Pago[];
}

export interface BaseDatos extends BaseDatosV1 {
  version: 2;
  personas: Persona[];
  contratos: Contrato[];
  cuotas: Cuota[];
}

export const BASE_VACIA: BaseDatos = {
  version: 2,
  propiedades: [],
  impuestos: [],
  pagos: [],
  personas: [],
  contratos: [],
  cuotas: [],
};
