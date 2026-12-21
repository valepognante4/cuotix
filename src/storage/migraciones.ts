import { BASE_VACIA, MONEDAS, type BaseDatos, type Impuesto, type Moneda, type Propiedad } from "../types/models";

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

/** Completa `moneda` en impuestos viejos sin romper montos ni IDs. */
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
    return { ...(item as Impuesto), moneda };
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
