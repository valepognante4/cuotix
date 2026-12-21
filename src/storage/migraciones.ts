import {
  BASE_VACIA,
  ESTADOS_ALQUILER,
  MONEDAS,
  type BaseDatos,
  type Contrato,
  type EstadoAlquiler,
  type EstadoSerieImpuesto,
  type FrecuenciaImpuesto,
  type Impuesto,
  type Moneda,
  type Propiedad,
} from "../types/models";
import { esFrecuenciaAjuste, proximaFechaAjuste } from "../domain/ajusteAlquiler";
import {
  diaDeFechaISO,
  esEstadoSerieImpuesto,
  esFrecuenciaImpuesto,
  esRecurrente,
} from "../domain/impuestosRecurrentes";
import { esFechaISO } from "../domain/fechas";

const CLAVE_ANTERIOR = "cuotix.datos.v1";
const CLAVE_ACTUAL = "cuotix.datos.v2";

interface Almacen {
  getItem(clave: string): Promise<string | null>;
  setItem(clave: string, valor: string): Promise<void>;
  removeItem(clave: string): Promise<void>;
}

function esMoneda(valor: unknown): valor is Moneda {
  return typeof valor === "string" && (MONEDAS as readonly string[]).includes(valor);
}

function normalizarUnImpuesto(raw: Record<string, unknown>, moneda: Moneda): Impuesto {
  const base = raw as unknown as Impuesto;
  const frecuencia: FrecuenciaImpuesto = esFrecuenciaImpuesto(raw.frecuencia) ? raw.frecuencia : "unica";

  if (!esRecurrente({ frecuencia })) {
    const unico: Impuesto = {
      ...base,
      moneda,
      frecuencia: "unica",
    };
    // Idempotente: no inventa serie en los de una sola vez.
    delete unico.serieId;
    delete unico.diaVencimiento;
    delete unico.estadoSerie;
    return unico;
  }

  const serieId =
    typeof raw.serieId === "string" && raw.serieId.length > 0
      ? raw.serieId
      : typeof raw.id === "string"
        ? raw.id
        : undefined;
  const diaRaw = raw.diaVencimiento;
  const diaVencimiento =
    typeof diaRaw === "number" && Number.isInteger(diaRaw) && diaRaw >= 1 && diaRaw <= 31
      ? diaRaw
      : typeof base.fechaVencimiento === "string"
        ? diaDeFechaISO(base.fechaVencimiento)
        : 1;
  const estadoSerie: EstadoSerieImpuesto = esEstadoSerieImpuesto(raw.estadoSerie)
    ? raw.estadoSerie
    : "activa";
  const montoActualizadoEn =
    typeof raw.montoActualizadoEn === "string" && raw.montoActualizadoEn.length > 0
      ? raw.montoActualizadoEn
      : typeof base.fechaVencimiento === "string"
        ? base.fechaVencimiento
        : undefined;

  return {
    ...base,
    moneda,
    frecuencia,
    serieId,
    diaVencimiento,
    estadoSerie,
    montoActualizadoEn,
  };
}

/**
 * Completa `moneda` y `frecuencia` en impuestos viejos.
 * Idempotente: correrla dos veces no duplica ni cambia valores ya normalizados.
 * Sin frecuencia → `unica` (no genera serie).
 */
export function normalizarImpuestos(
  impuestos: unknown[],
  propiedades: Propiedad[],
): Impuesto[] {
  const monedaPorPropiedad = new Map(propiedades.map((p) => [p.id, p.moneda]));
  return impuestos.map((item) => {
    const raw = item as Record<string, unknown>;
    const propiedadId = typeof raw.propiedadId === "string" ? raw.propiedadId : "";
    const monedaGuardada = esMoneda(raw.moneda) ? raw.moneda : undefined;
    const moneda = monedaGuardada ?? monedaPorPropiedad.get(propiedadId) ?? "ARS";
    return normalizarUnImpuesto(raw, moneda);
  });
}

function esEstadoAlquiler(valor: unknown): valor is EstadoAlquiler {
  return typeof valor === "string" && (ESTADOS_ALQUILER as readonly string[]).includes(valor);
}

/**
 * Alquileres viejos → Sin ajuste (frecuenciaAjuste 0). Conserva inicio, monto y resto.
 * Idempotente.
 */
export function normalizarContratos(contratos: unknown[]): Contrato[] {
  return contratos.map((item) => {
    const raw = item as Record<string, unknown>;
    const base = item as Contrato;
    if (base.tipo !== "alquiler") return base;

    const frecuenciaAjuste = esFrecuenciaAjuste(raw.frecuenciaAjuste) ? raw.frecuenciaAjuste : 0;
    const estadoAlquiler: EstadoAlquiler = esEstadoAlquiler(raw.estadoAlquiler)
      ? raw.estadoAlquiler
      : "activo";
    const fechaInicio = typeof base.fechaInicio === "string" ? base.fechaInicio : "";
    const fechaUltimoAjuste =
      typeof raw.fechaUltimoAjuste === "string" && esFechaISO(raw.fechaUltimoAjuste)
        ? raw.fechaUltimoAjuste
        : fechaInicio;
    const fechaProximoGuardada =
      typeof raw.fechaProximoAjuste === "string" && esFechaISO(raw.fechaProximoAjuste)
        ? raw.fechaProximoAjuste
        : undefined;
    const fechaProximoAjuste =
      frecuenciaAjuste > 0
        ? (fechaProximoGuardada ??
          proximaFechaAjuste(fechaUltimoAjuste, frecuenciaAjuste, base.diaVencimiento) ??
          undefined)
        : undefined;

    return {
      ...base,
      estadoAlquiler,
      frecuenciaAjuste,
      fechaUltimoAjuste,
      ...(frecuenciaAjuste > 0
        ? {
            fechaProximoAjuste,
            ...(raw.tipoAjuste === "icl" || raw.tipoAjuste === "porcentaje" || raw.tipoAjuste === "manual"
              ? { tipoAjuste: raw.tipoAjuste }
              : {}),
            ...(typeof raw.porcentajeAjuste === "number" ? { porcentajeAjuste: raw.porcentajeAjuste } : {}),
          }
        : {}),
    };
  });
}

/**
 * La ficha sigue siendo la única fuente de su plan original. No se inventan
 * personas, contratos ni pagos al abrir una cartera anterior.
 */
export function migrarDatos(valor: unknown): BaseDatos {
  if (!valor || typeof valor !== "object" || Array.isArray(valor)) {
    throw new Error("Formato de datos inválido.");
  }
  const datos = valor as Record<string, unknown>;
  const version = datos.version === undefined ? 1 : datos.version;
  if (version !== 1 && version !== 2) throw new Error("Versión de datos no compatible.");

  const anteriores = ["propiedades", "impuestos", "pagos"] as const;
  if (!anteriores.some((campo) => campo in datos)) throw new Error("No se reconoce la cartera guardada.");
  const resultado: BaseDatos = { ...BASE_VACIA, ...datos, version: 2 };
  for (const campo of [...anteriores, "personas", "contratos", "cuotas"] as const) {
    const lista = datos[campo];
    if (version === 1 && lista === undefined) {
      resultado[campo] = [];
      continue;
    }
    if (!Array.isArray(lista) || lista.some((item) => !item || typeof item.id !== "string")) {
      throw new Error(`No se pudo leer la lista de ${campo}.`);
    }
  }
  resultado.impuestos = normalizarImpuestos(resultado.impuestos, resultado.propiedades);
  resultado.contratos = normalizarContratos(resultado.contratos);
  return resultado;
}

export function crearRepositorio(almacen: Almacen) {
  async function cargarDatos(): Promise<BaseDatos> {
    const actual = await almacen.getItem(CLAVE_ACTUAL);
    if (actual !== null) {
      const datos = JSON.parse(actual);
      if (datos?.version !== 2) throw new Error("Versión de datos no compatible.");
      return migrarDatos(datos);
    }
    const anterior = await almacen.getItem(CLAVE_ANTERIOR);
    return anterior === null ? BASE_VACIA : migrarDatos(JSON.parse(anterior));
  }

  async function guardarDatos(datos: BaseDatos): Promise<void> {
    // Solo una modificación explícita guarda v2. La lectura nunca escribe sobre v1.
    const normalizados: BaseDatos = {
      ...datos,
      impuestos: normalizarImpuestos(datos.impuestos, datos.propiedades),
      contratos: normalizarContratos(datos.contratos),
    };
    await almacen.setItem(CLAVE_ACTUAL, JSON.stringify(normalizados));
  }

  async function borrarDatos(): Promise<void> {
    // Solo para «Borrar todo». Borrar primero v1 evita que reaparezca al iniciar.
    await almacen.removeItem(CLAVE_ANTERIOR);
    await almacen.removeItem(CLAVE_ACTUAL);
  }

  return { cargarDatos, guardarDatos, borrarDatos };
}
