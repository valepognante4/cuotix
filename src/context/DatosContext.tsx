import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { randomUUID } from "expo-crypto";
import { aplicarAjusteAlquiler } from "../domain/ajusteAlquiler";
import {
  aplicarFicha,
  cambiarEstadoAlquiler,
  renovarAlquileres,
  type EntradaFicha,
} from "../domain/alquileres";
import type { EstadoAlquiler, FrecuenciaAjusteAlquiler } from "../types/models";
import {
  recortePropiedad,
  restaurarPropiedad,
  sinPropiedad,
  verificarCobro,
  type BajaPropiedad,
} from "../domain/contratos";
import { diaDeFechaISO, hoyISO } from "../domain/fechas";
import {
  aplicarMontoImpuesto,
  asegurarOcurrenciasImpuestos,
  esRecurrente,
  type AlcanceMonto,
} from "../domain/impuestosRecurrentes";
import { borrarFoto, borrarCarpetaFotos } from "../storage/fotos";
import { borrarDatos, cargarDatos, guardarDatos } from "../storage/repositorio";
import { BASE_VACIA, type BaseDatos, type Impuesto, type Pago } from "../types/models";

type DatosContextValue = {
  datos: BaseDatos;
  cargando: boolean;
  errorCarga: string | null;
  guardarPropiedad: (entrada: EntradaFicha) => Promise<void>;
  eliminarPropiedad: (id: string) => Promise<void>;
  deshacerBaja: () => Promise<boolean>;
  confirmarBajaPendiente: () => void;
  agregarImpuesto: (entrada: Omit<Impuesto, "id" | "pagado">) => Promise<string>;
  actualizarImpuesto: (entrada: Omit<Impuesto, "pagado">, alcanceMonto?: AlcanceMonto) => Promise<void>;
  eliminarImpuesto: (id: string) => Promise<void>;
  registrarPago: (entrada: Omit<Pago, "id">) => Promise<void>;
  eliminarPago: (id: string) => Promise<void>;
  setEstadoAlquiler: (contratoId: string, estado: EstadoAlquiler) => Promise<void>;
  aplicarAjuste: (entrada: {
    contratoId: string;
    nuevoMonto: number;
    fechaAjuste: string;
    frecuenciaAjuste?: FrecuenciaAjusteAlquiler;
  }) => Promise<void>;
  vaciar: () => Promise<void>;
};

const DatosContext = createContext<DatosContextValue | null>(null);

export function DatosProvider({ children }: { children: ReactNode }) {
  const [datos, setDatos] = useState<BaseDatos>(BASE_VACIA);
  const [cargando, setCargando] = useState(true);
  const [errorCarga, setErrorCarga] = useState<string | null>(null);
  const datosRef = useRef<BaseDatos>(BASE_VACIA);
  const lecturaCompleta = useRef(false);
  const escrituras = useRef(Promise.resolve());
  const generacion = useRef(0);
  const bajaPendiente = useRef<BajaPropiedad | null>(null);

  const mutar = useCallback(async (cambio: (prev: BaseDatos) => BaseDatos) => {
    if (!lecturaCompleta.current) throw new Error("No se puede guardar sin leer los datos anteriores.");
    // Cada cambio parte del último guardado exitoso, incluso si llegan dos juntos.
    const escritura = escrituras.current.then(async () => {
      const siguiente = cambio(renovarAlquileres(datosRef.current, hoyISO()));
      await guardarDatos(siguiente);
      datosRef.current = siguiente;
      setDatos(siguiente);
    });
    escrituras.current = escritura.catch(() => undefined);
    return escritura;
  }, []);

  useEffect(() => {
    const gen = generacion.current;
    cargarDatos()
      .then((cargados) => {
        if (gen !== generacion.current) return;
        lecturaCompleta.current = true;
        datosRef.current = cargados;
        setDatos(cargados);
        setErrorCarga(null);
        // Generación de impuestos recurrentes en segundo plano: no bloquea la UI.
        Promise.resolve().then(() => {
          if (gen !== generacion.current || !lecturaCompleta.current) return;
          void mutar((prev) => asegurarOcurrenciasImpuestos(prev, hoyISO(), randomUUID));
        });
      })
      .catch((error: unknown) => {
        if (gen !== generacion.current) return;
        console.warn("[guardado] lectura", error);
        setErrorCarga("No se pudieron leer los datos guardados en el teléfono.");
      })
      .finally(() => {
        if (gen === generacion.current) setCargando(false);
      });
    // mutar es estable ([]); no re-cargar al montar de nuevo.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const guardarPropiedad = useCallback(
    (entrada: EntradaFicha) => mutar((prev) => aplicarFicha(prev, entrada, hoyISO(), randomUUID)),
    [mutar],
  );

  const confirmarBajaPendiente = useCallback(() => {
    const baja = bajaPendiente.current;
    if (!baja) return;
    bajaPendiente.current = null;
    borrarFoto(baja.propiedad.foto);
  }, []);

  const eliminarPropiedad = useCallback(async (id: string) => {
    confirmarBajaPendiente();
    let baja: BajaPropiedad | null = null;
    await mutar((prev) => {
      baja = recortePropiedad(prev, id);
      return baja ? sinPropiedad(prev, id) : prev;
    });
    bajaPendiente.current = baja;
  }, [confirmarBajaPendiente, mutar]);

  const deshacerBaja = useCallback(async () => {
    const baja = bajaPendiente.current;
    if (!baja) return false;
    bajaPendiente.current = null;
    await mutar((prev) => restaurarPropiedad(prev, baja));
    return true;
  }, [mutar]);

  const agregarImpuesto = useCallback(
    async (entrada: Omit<Impuesto, "id" | "pagado">) => {
      const id = randomUUID();
      const hoy = hoyISO();
      await mutar((prev) => {
        const base: Impuesto = {
          ...entrada,
          id,
          pagado: false,
          montoActualizadoEn: entrada.montoActualizadoEn ?? hoy,
        };
        const impuesto: Impuesto = esRecurrente(base)
          ? {
              ...base,
              serieId: base.serieId ?? id,
              diaVencimiento: base.diaVencimiento ?? diaDeFechaISO(base.fechaVencimiento),
              estadoSerie: base.estadoSerie ?? "activa",
            }
          : { ...base, frecuencia: "unica" };
        const conNuevo = { ...prev, impuestos: [impuesto, ...prev.impuestos] };
        return esRecurrente(impuesto)
          ? asegurarOcurrenciasImpuestos(conNuevo, hoy, randomUUID)
          : conNuevo;
      });
      return id;
    },
    [mutar],
  );

  const actualizarImpuesto = useCallback(
    async (entrada: Omit<Impuesto, "pagado">, alcanceMonto: AlcanceMonto = "solo") => {
      const hoy = hoyISO();
      await mutar((prev) => {
        const anterior = prev.impuestos.find((item) => item.id === entrada.id);
        if (!anterior) return prev;
        let impuestos = prev.impuestos.map((item) =>
          item.id === entrada.id ? { ...entrada, pagado: item.pagado } : item,
        );
        const montoCambio = anterior.monto !== entrada.monto || anterior.moneda !== entrada.moneda;
        if (montoCambio) {
          impuestos = aplicarMontoImpuesto(impuestos, {
            id: entrada.id,
            monto: entrada.monto,
            moneda: entrada.moneda,
            alcance: alcanceMonto,
            hoy,
          });
        }
        // Concepto / frecuencia / estado de serie: alinear miembros no pagados de la serie.
        if (esRecurrente(entrada) && entrada.serieId) {
          impuestos = impuestos.map((item) => {
            if (item.pagado) return item;
            if ((item.serieId ?? item.id) !== entrada.serieId) return item;
            return {
              ...item,
              concepto: entrada.concepto,
              frecuencia: entrada.frecuencia,
              diaVencimiento: entrada.diaVencimiento ?? item.diaVencimiento,
              estadoSerie: entrada.estadoSerie ?? item.estadoSerie,
            };
          });
        }
        const siguiente = { ...prev, impuestos };
        return esRecurrente(entrada)
          ? asegurarOcurrenciasImpuestos(siguiente, hoy, randomUUID)
          : siguiente;
      });
    },
    [mutar],
  );

  const eliminarImpuesto = useCallback(
    async (id: string) => {
      await mutar((prev) => ({
        ...prev,
        impuestos: prev.impuestos.filter((item) => item.id !== id),
        pagos: prev.pagos.filter((item) => item.impuestoId !== id),
      }));
    },
    [mutar],
  );

  const registrarPago = useCallback(
    async (entrada: Omit<Pago, "id">) => {
      const pago: Pago = { ...entrada, id: randomUUID() };
      await mutar((prev) => {
        verificarCobro(prev, pago);
        return {
          ...prev,
          pagos: [pago, ...prev.pagos],
          impuestos:
            pago.tipo === "impuesto" && pago.impuestoId
              ? prev.impuestos.map((item) =>
                  item.id === pago.impuestoId ? { ...item, pagado: true } : item,
                )
              : prev.impuestos,
        };
      });
    },
    [mutar],
  );

  const eliminarPago = useCallback(
    async (id: string) => {
      await mutar((prev) => {
        const pago = prev.pagos.find((item) => item.id === id);
        const pagos = prev.pagos.filter((item) => item.id !== id);
        if (!pago || pago.tipo !== "impuesto" || !pago.impuestoId) {
          return { ...prev, pagos };
        }
        const quedaOtro = pagos.some((item) => item.impuestoId === pago.impuestoId);
        return {
          ...prev,
          pagos,
          impuestos: quedaOtro
            ? prev.impuestos
            : prev.impuestos.map((item) =>
                item.id === pago.impuestoId ? { ...item, pagado: false } : item,
              ),
        };
      });
    },
    [mutar],
  );

  const setEstadoAlquiler = useCallback(
    (contratoId: string, estado: EstadoAlquiler) =>
      mutar((prev) => cambiarEstadoAlquiler(prev, contratoId, estado)),
    [mutar],
  );

  const aplicarAjuste = useCallback(
    (entrada: {
      contratoId: string;
      nuevoMonto: number;
      fechaAjuste: string;
      frecuenciaAjuste?: FrecuenciaAjusteAlquiler;
    }) =>
      mutar((prev) =>
        aplicarAjusteAlquiler(prev, {
          ...entrada,
          hoy: hoyISO(),
        }),
      ),
    [mutar],
  );

  const vaciar = useCallback(async () => {
    generacion.current += 1;
    lecturaCompleta.current = false;
    await escrituras.current;
    bajaPendiente.current = null;
    await borrarDatos();
    lecturaCompleta.current = true;
    datosRef.current = BASE_VACIA;
    setDatos(BASE_VACIA);
    setCargando(false);
    setErrorCarga(null);
    borrarCarpetaFotos();
  }, []);

  const valor = useMemo<DatosContextValue>(
    () => ({
      datos,
      cargando,
      errorCarga,
      guardarPropiedad,
      eliminarPropiedad,
      deshacerBaja,
      confirmarBajaPendiente,
      agregarImpuesto,
      actualizarImpuesto,
      eliminarImpuesto,
      registrarPago,
      eliminarPago,
      setEstadoAlquiler,
      aplicarAjuste,
      vaciar,
    }),
    [
      datos,
      cargando,
      errorCarga,
      guardarPropiedad,
      eliminarPropiedad,
      deshacerBaja,
      confirmarBajaPendiente,
      agregarImpuesto,
      actualizarImpuesto,
      eliminarImpuesto,
      registrarPago,
      eliminarPago,
      setEstadoAlquiler,
      aplicarAjuste,
      vaciar,
    ],
  );

  return <DatosContext.Provider value={valor}>{children}</DatosContext.Provider>;
}

export function useDatos(): DatosContextValue {
  const valor = useContext(DatosContext);
  if (!valor) throw new Error("useDatos debe usarse dentro de DatosProvider.");
  return valor;
}
