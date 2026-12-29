import {
  claveMes,
  diaDeFechaISO,
  esFechaISO,
  fechasMensualesEnVentana,
  isoADate,
  vencimientoConDiaOriginal,
} from "./fechas";
import {
  ESTADOS_SERIE_IMPUESTO,
  FRECUENCIAS_IMPUESTO,
  type BaseDatos,
  type EstadoSerieImpuesto,
  type FrecuenciaImpuesto,
  type Impuesto,
} from "../types/models";

export { diaDeFechaISO, vencimientoConDiaOriginal } from "./fechas";

export const MESES_VENTANA_IMPUESTO = 12;
export const MESES_MONTO_DESACTUALIZADO = 3;

export const ETIQUETA_FRECUENCIA: Record<FrecuenciaImpuesto, string> = {
  unica: "Solo esta vez",
  mensual: "Mensual",
  bimestral: "Bimestral",
  anual: "Anual",
};

/** Frecuencias que ofrece el alta. Bimestral solo aparece si ya estaba guardada. */
export const FRECUENCIAS_FORMULARIO: FrecuenciaImpuesto[] = ["mensual", "anual", "unica"];

export function frecuenciaAlAbrirFormulario(
  existente?: Pick<Impuesto, "frecuencia"> | null,
): FrecuenciaImpuesto {
  return existente?.frecuencia ?? "mensual";
}

export function frecuenciasVisiblesEnFormulario(actual: FrecuenciaImpuesto): FrecuenciaImpuesto[] {
  if (actual === "bimestral" && !FRECUENCIAS_FORMULARIO.includes("bimestral")) {
    return ["mensual", "bimestral", "anual", "unica"];
  }
  return FRECUENCIAS_FORMULARIO;
}

export function esFrecuenciaImpuesto(valor: unknown): valor is FrecuenciaImpuesto {
  return typeof valor === "string" && (FRECUENCIAS_IMPUESTO as readonly string[]).includes(valor);
}

export function esEstadoSerieImpuesto(valor: unknown): valor is EstadoSerieImpuesto {
  return typeof valor === "string" && (ESTADOS_SERIE_IMPUESTO as readonly string[]).includes(valor);
}

export function esRecurrente(impuesto: Pick<Impuesto, "frecuencia">): boolean {
  return impuesto.frecuencia !== "unica";
}

export function pasoMeses(frecuencia: Exclude<FrecuenciaImpuesto, "unica">): number {
  if (frecuencia === "mensual") return 1;
  if (frecuencia === "bimestral") return 2;
  return 12;
}

/**
 * Fechas de una serie dentro de la ventana [mes de hoy, mes de hoy + mesesVentana).
 * No incluye meses ya pasados. Cada fecha usa siempre `diaVencimiento` original.
 */
export function fechasOcurrenciasEnVentana(entrada: {
  frecuencia: Exclude<FrecuenciaImpuesto, "unica">;
  diaVencimiento: number;
  /** Cualquier ocurrencia (o el primer vencimiento) que define la fase del ciclo. */
  ancla: string;
  hoy: string;
  mesesVentana?: number;
}): string[] {
  return fechasMensualesEnVentana({
    diaVencimiento: entrada.diaVencimiento,
    ancla: entrada.ancla,
    hoy: entrada.hoy,
    mesesVentana: entrada.mesesVentana ?? MESES_VENTANA_IMPUESTO,
    pasoMeses: pasoMeses(entrada.frecuencia),
  });
}

function plantillaDeSerie(miembros: Impuesto[]): Impuesto {
  const ordenados = [...miembros].sort((a, b) => {
    const porFecha = b.fechaVencimiento.localeCompare(a.fechaVencimiento);
    if (porFecha !== 0) return porFecha;
    return (b.montoActualizadoEn ?? "").localeCompare(a.montoActualizadoEn ?? "");
  });
  return ordenados[0]!;
}

function estadoDeSerie(miembros: Impuesto[]): EstadoSerieImpuesto {
  const conEstado = miembros.find((item) => esEstadoSerieImpuesto(item.estadoSerie));
  return conEstado?.estadoSerie ?? "activa";
}

function diaDeSerie(miembros: Impuesto[], plantilla: Impuesto): number {
  const conDia = miembros.find((item) => typeof item.diaVencimiento === "number" && item.diaVencimiento >= 1);
  if (conDia?.diaVencimiento != null) return conDia.diaVencimiento;
  return diaDeFechaISO(plantilla.fechaVencimiento);
}

function anclaDeSerie(miembros: Impuesto[]): string {
  return [...miembros].sort((a, b) => a.fechaVencimiento.localeCompare(b.fechaVencimiento))[0]!.fechaVencimiento;
}

/** Ocurrencias nuevas a agregar. No muta ni toca pagadas. Idempotente si se vuelve a llamar. */
export function ocurrenciasFaltantes(
  impuestos: Impuesto[],
  hoy: string,
  nuevoId: () => string,
  mesesVentana = MESES_VENTANA_IMPUESTO,
): Impuesto[] {
  if (!esFechaISO(hoy)) return [];

  const porSerie = new Map<string, Impuesto[]>();
  for (const item of impuestos) {
    if (!esRecurrente(item)) continue;
    const serieId = item.serieId ?? item.id;
    const lista = porSerie.get(serieId);
    if (lista) lista.push(item);
    else porSerie.set(serieId, [item]);
  }

  const nuevas: Impuesto[] = [];
  for (const [serieId, miembros] of porSerie) {
    const estado = estadoDeSerie(miembros);
    if (estado !== "activa") continue;

    const frecuencia = miembros[0]!.frecuencia;
    if (frecuencia === "unica") continue;

    const plantilla = plantillaDeSerie(miembros);
    const diaVencimiento = diaDeSerie(miembros, plantilla);
    const ancla = anclaDeSerie(miembros);
    const existentes = new Set(miembros.map((item) => claveMes(item.fechaVencimiento)));

    for (const fecha of fechasOcurrenciasEnVentana({
      frecuencia,
      diaVencimiento,
      ancla,
      hoy,
      mesesVentana,
    })) {
      if (existentes.has(claveMes(fecha))) continue;
      existentes.add(claveMes(fecha));
      nuevas.push({
        id: nuevoId(),
        propiedadId: plantilla.propiedadId,
        concepto: plantilla.concepto,
        monto: plantilla.monto,
        moneda: plantilla.moneda,
        fechaVencimiento: fecha,
        pagado: false,
        frecuencia,
        serieId,
        diaVencimiento,
        estadoSerie: "activa",
        montoActualizadoEn: plantilla.montoActualizadoEn ?? plantilla.fechaVencimiento,
      });
    }
  }
  return nuevas;
}

/** Asegura la ventana de ocurrencias. Pura e idempotente. */
export function asegurarOcurrenciasImpuestos(
  datos: BaseDatos,
  hoy: string,
  nuevoId: () => string,
): BaseDatos {
  const nuevas = ocurrenciasFaltantes(datos.impuestos, hoy, nuevoId);
  if (nuevas.length === 0) return datos;
  return { ...datos, impuestos: [...datos.impuestos, ...nuevas] };
}

export type AlcanceMonto = "solo" | "proximos";

/**
 * Actualiza el monto (y moneda opcional). Nunca toca ocurrencias ya pagadas.
 * `proximos` = esta y las futuras de la misma serie (fecha >= la editada).
 */
export function aplicarMontoImpuesto(
  impuestos: Impuesto[],
  entrada: {
    id: string;
    monto: number;
    moneda?: Impuesto["moneda"];
    alcance: AlcanceMonto;
    hoy: string;
  },
): Impuesto[] {
  const objetivo = impuestos.find((item) => item.id === entrada.id);
  if (!objetivo) return impuestos;
  const actualizadoEn = esFechaISO(entrada.hoy) ? entrada.hoy : objetivo.fechaVencimiento;

  if (!esRecurrente(objetivo) || entrada.alcance === "solo" || !objetivo.serieId) {
    return impuestos.map((item) => {
      if (item.id !== objetivo.id || item.pagado) return item;
      return {
        ...item,
        monto: entrada.monto,
        ...(entrada.moneda ? { moneda: entrada.moneda } : {}),
        montoActualizadoEn: actualizadoEn,
      };
    });
  }

  const serieId = objetivo.serieId;
  return impuestos.map((item) => {
    if (item.pagado) return item;
    if ((item.serieId ?? item.id) !== serieId) return item;
    if (item.fechaVencimiento < objetivo.fechaVencimiento) return item;
    return {
      ...item,
      monto: entrada.monto,
      ...(entrada.moneda ? { moneda: entrada.moneda } : {}),
      montoActualizadoEn: actualizadoEn,
    };
  });
}

/** Pausa o termina la serie en todos los miembros. No borra ocurrencias ni pagos. */
export function cambiarEstadoSerie(
  impuestos: Impuesto[],
  serieId: string,
  estadoSerie: Exclude<EstadoSerieImpuesto, "activa">,
): Impuesto[] {
  return impuestos.map((item) => {
    if ((item.serieId ?? item.id) !== serieId) return item;
    if (!esRecurrente(item)) return item;
    return { ...item, estadoSerie, serieId: item.serieId ?? item.id };
  });
}

export function reactivarSerie(impuestos: Impuesto[], serieId: string): Impuesto[] {
  return impuestos.map((item) => {
    if ((item.serieId ?? item.id) !== serieId) return item;
    if (!esRecurrente(item)) return item;
    return { ...item, estadoSerie: "activa", serieId: item.serieId ?? item.id };
  });
}

/** True si el monto de un recurrente no se tocó en los últimos `meses` meses. */
export function montoDesactualizado(
  impuesto: Impuesto,
  hoy: string,
  meses = MESES_MONTO_DESACTUALIZADO,
): boolean {
  if (!esRecurrente(impuesto) || impuesto.pagado) return false;
  if (!esFechaISO(hoy)) return false;
  const referencia = impuesto.montoActualizadoEn ?? impuesto.fechaVencimiento;
  if (!esFechaISO(referencia)) return false;
  const desde = isoADate(referencia);
  const hasta = isoADate(hoy);
  const limite = new Date(hasta.getFullYear(), hasta.getMonth() - meses, hasta.getDate());
  return desde.getTime() <= limite.getTime();
}

export function etiquetaMesMonto(iso: string): string {
  if (!esFechaISO(iso)) return iso;
  const meses = [
    "enero",
    "febrero",
    "marzo",
    "abril",
    "mayo",
    "junio",
    "julio",
    "agosto",
    "septiembre",
    "octubre",
    "noviembre",
    "diciembre",
  ];
  const mes = Number(iso.slice(5, 7));
  const anio = iso.slice(0, 4);
  return `${meses[mes - 1]} ${anio}`;
}
