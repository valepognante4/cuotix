import AsyncStorage from "@react-native-async-storage/async-storage";
import { BASE_VACIA, type BaseDatos } from "../types/models";

const CLAVE = "cuotix.datos.v1";

function esLista(valor: unknown): valor is unknown[] {
  return Array.isArray(valor);
}

export async function cargarDatos(): Promise<BaseDatos> {
  try {
    const crudo = await AsyncStorage.getItem(CLAVE);
    if (!crudo) return BASE_VACIA;
    const parsed = JSON.parse(crudo) as Partial<BaseDatos>;
    return {
      propiedades: esLista(parsed.propiedades) ? (parsed.propiedades as BaseDatos["propiedades"]) : [],
      impuestos: esLista(parsed.impuestos) ? (parsed.impuestos as BaseDatos["impuestos"]) : [],
      pagos: esLista(parsed.pagos) ? (parsed.pagos as BaseDatos["pagos"]) : [],
    };
  } catch {
    return BASE_VACIA;
  }
}

export async function guardarDatos(datos: BaseDatos): Promise<void> {
  await AsyncStorage.setItem(CLAVE, JSON.stringify(datos));
}

export async function borrarDatos(): Promise<void> {
  await AsyncStorage.removeItem(CLAVE);
}
