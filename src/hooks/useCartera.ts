import { useMemo } from "react";
import { evaluarCartera, type Cartera } from "../domain/estadoCuenta";
import { hoyISO } from "../domain/fechas";
import { useDatos } from "../context/DatosContext";

export function useCartera(): Cartera {
  const { datos } = useDatos();
  const hoy = hoyISO();
  return useMemo(() => evaluarCartera(datos, hoy), [datos, hoy]);
}
