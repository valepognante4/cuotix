import { parseMonto } from "./format";
import type { Propiedad, TipoInmueble } from "../types/models";

const MAXIMO_AMBIENTES = 99;
const MAXIMA_SUPERFICIE = 1_000_000;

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

function leerEntero(
  valor: string,
  errores: ErroresCaracteristicas,
  clave: ClaveEntera,
  etiqueta: string,
): number | undefined {
  const limpio = valor.trim();
  if (!limpio) return undefined;
  if (!/^\d+$/.test(limpio)) {
    errores[clave] = `${etiqueta} tiene que ser un número entero.`;
    return undefined;
  }
  const numero = Number(limpio);
  if (numero > MAXIMO_AMBIENTES) {
    errores[clave] = `${etiqueta} es demasiado grande.`;
    return undefined;
  }
  return numero;
}

function leerSuperficie(
  valor: string,
  errores: ErroresCaracteristicas,
  clave: ClaveSuperficie,
  etiqueta: string,
): number | undefined {
  const limpio = valor.trim();
  if (!limpio) return undefined;
  const numero = parseMonto(limpio);
  if (numero == null) {
    errores[clave] = `${etiqueta} tiene que ser un número.`;
    return undefined;
  }
  if (numero > MAXIMA_SUPERFICIE) {
    errores[clave] = `${etiqueta} es demasiado grande.`;
    return undefined;
  }
  return numero;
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

  return {
    errores,
    datos: {
      tipoInmueble: entrada.tipoInmueble,
      dormitorios,
      banos,
      ambientes,
      superficieTotal: leerSuperficie(entrada.superficieTotal, errores, "superficieTotal", "Superficie total"),
      superficieCubierta: leerSuperficie(
        entrada.superficieCubierta,
        errores,
        "superficieCubierta",
        "Superficie cubierta",
      ),
      cochera: entrada.cochera ? true : undefined,
    },
  };
}
