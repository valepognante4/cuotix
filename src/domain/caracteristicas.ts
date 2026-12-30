import {
  errorCubiertaMayorQueTotal,
  errorEnteroEnRango,
  errorSuperficie,
  MAX_AMBIENTES,
  MAX_BANOS,
  MAX_DORMITORIOS,
  parseSuperficie,
} from "./validaciones";
import type { Propiedad, TipoInmueble } from "../types/models";

export type ErroresCaracteristicas = {
  dormitorios?: string;
  banos?: string;
  ambientes?: string;
  superficieTotal?: string;
  superficieCubierta?: string;
};

export type DatosCaracteristicas = Pick<
  Propiedad,
  | "tipoInmueble"
  | "dormitorios"
  | "banos"
  | "ambientes"
  | "superficieTotal"
  | "superficieCubierta"
  | "cochera"
>;

type ClaveEntera = "dormitorios" | "banos" | "ambientes";
type ClaveSuperficie = "superficieTotal" | "superficieCubierta";

const MAXIMO_POR_CLAVE: Record<ClaveEntera, number> = {
  dormitorios: MAX_DORMITORIOS,
  banos: MAX_BANOS,
  ambientes: MAX_AMBIENTES,
};

function leerEntero(
  valor: string,
  errores: ErroresCaracteristicas,
  clave: ClaveEntera,
  etiqueta: string,
): number | undefined {
  const error = errorEnteroEnRango(valor, {
    minimo: 0,
    maximo: MAXIMO_POR_CLAVE[clave],
    etiqueta: etiqueta.toLowerCase(),
  });
  if (error) {
    errores[clave] = error;
    return undefined;
  }
  const limpio = valor.trim();
  if (!limpio) return undefined;
  return Number(limpio);
}

function leerSuperficie(
  valor: string,
  errores: ErroresCaracteristicas,
  clave: ClaveSuperficie,
  etiqueta: string,
): number | undefined {
  const error = errorSuperficie(valor, etiqueta);
  if (error) {
    errores[clave] = error;
    return undefined;
  }
  if (!valor.trim()) return undefined;
  return parseSuperficie(valor) ?? undefined;
}

/**
 * Un terreno no persiste dormitorios, baños ni ambientes, aunque el formulario
 * todavía los tenga en memoria. Sin tipo de inmueble, esos campos quedan vacíos
 * si la persona no escribió nada.
 */
export function evaluarCaracteristicas(entrada: {
  tipoInmueble?: TipoInmueble;
  dormitorios: string;
  banos: string;
  ambientes: string;
  superficieTotal: string;
  superficieCubierta: string;
  cochera: boolean;
}): { errores: ErroresCaracteristicas; datos: DatosCaracteristicas } {
  const errores: ErroresCaracteristicas = {};
  const terreno = entrada.tipoInmueble === "terreno";
  const dormitorios = terreno
    ? undefined
    : leerEntero(entrada.dormitorios, errores, "dormitorios", "Dormitorios");
  const banos = terreno ? undefined : leerEntero(entrada.banos, errores, "banos", "Baños");
  const ambientes = terreno
    ? undefined
    : leerEntero(entrada.ambientes, errores, "ambientes", "Ambientes");
  const superficieTotal = leerSuperficie(entrada.superficieTotal, errores, "superficieTotal", "Superficie total");
  const superficieCubierta = leerSuperficie(
    entrada.superficieCubierta,
    errores,
    "superficieCubierta",
    "Superficie cubierta",
  );
  const cubiertaMayor = errorCubiertaMayorQueTotal(entrada.superficieTotal, entrada.superficieCubierta);
  if (cubiertaMayor) errores.superficieCubierta = cubiertaMayor;

  return {
    errores,
    datos: {
      tipoInmueble: entrada.tipoInmueble,
      dormitorios,
      banos,
      ambientes,
      superficieTotal,
      superficieCubierta,
      cochera: entrada.cochera ? true : undefined,
    },
  };
}
