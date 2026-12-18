import { useEffect, useMemo, useState } from "react";
import { AppState } from "react-native";
import { evaluarCartera, type Cartera } from "../domain/estadoCuenta";
import { hoyISO } from "../domain/fechas";
import { useDatos } from "../context/DatosContext";

export function useCartera(): Cartera {
  const { datos } = useDatos();
  const [hoy, setHoy] = useState(() => hoyISO());
  useEffect(() => {
    let reloj: ReturnType<typeof setTimeout>;
    function actualizar() {
      clearTimeout(reloj);
      const ahora = new Date();
      setHoy(hoyISO(ahora));
      const manana = new Date(ahora.getFullYear(), ahora.getMonth(), ahora.getDate() + 1);
      reloj = setTimeout(actualizar, manana.getTime() - ahora.getTime() + 100);
    }
    actualizar();
    const escucha = AppState.addEventListener("change", (estado) => {
      if (estado === "active") actualizar();
    });
    return () => {
      clearTimeout(reloj);
      escucha.remove();
    };
  }, []);
  return useMemo(() => evaluarCartera(datos, hoy), [datos, hoy]);
}
