import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { randomUUID } from "expo-crypto";
import { borrarFoto, borrarCarpetaFotos } from "../storage/fotos";
import { borrarDatos, cargarDatos, guardarDatos } from "../storage/repositorio";
import { BASE_VACIA, type BaseDatos, type Impuesto, type Pago, type Propiedad } from "../types/models";

type DatosContextValue = {
  datos: BaseDatos;
  cargando: boolean;
  errorCarga: string | null;
  agregarPropiedad: (entrada: Omit<Propiedad, "id">, pagos?: Omit<Pago, "id">[]) => Promise<string>;
  actualizarPropiedad: (
    propiedad: Propiedad,
    ajustePagos?: { agregar: Omit<Pago, "id">[]; quitarIds: string[] },
  ) => Promise<void>;
  eliminarPropiedad: (id: string) => Promise<void>;
  agregarImpuesto: (entrada: Omit<Impuesto, "id" | "pagado">) => Promise<string>;
  actualizarImpuesto: (entrada: Omit<Impuesto, "pagado">) => Promise<void>;
  eliminarImpuesto: (id: string) => Promise<void>;
  registrarPago: (entrada: Omit<Pago, "id">) => Promise<void>;
  eliminarPago: (id: string) => Promise<void>;
  vaciar: () => Promise<void>;
};

const DatosContext = createContext<DatosContextValue | null>(null);

export function DatosProvider({ children }: { children: ReactNode }) {
  const [datos, setDatos] = useState<BaseDatos>(BASE_VACIA);
  const [cargando, setCargando] = useState(true);
  const [errorCarga, setErrorCarga] = useState<string | null>(null);
  const datosRef = useRef<BaseDatos>(BASE_VACIA);
  const generacion = useRef(0);

  const aplicar = useCallback(async (siguiente: BaseDatos) => {
    datosRef.current = siguiente;
    setDatos(siguiente);
    await guardarDatos(siguiente);
  }, []);

  const mutar = useCallback(
    async (cambio: (prev: BaseDatos) => BaseDatos) => {
      await aplicar(cambio(datosRef.current));
    },
    [aplicar],
  );

  useEffect(() => {
    const gen = generacion.current;
    cargarDatos()
      .then((cargados) => {
        if (gen !== generacion.current) return;
        datosRef.current = cargados;
        setDatos(cargados);
        setErrorCarga(null);
      })
      .catch(() => {
        if (gen !== generacion.current) return;
        setErrorCarga("No se pudieron leer los datos guardados en el teléfono.");
      })
      .finally(() => {
        if (gen === generacion.current) setCargando(false);
      });
  }, []);

  const agregarPropiedad = useCallback(
    async (entrada: Omit<Propiedad, "id">, pagos: Omit<Pago, "id">[] = []) => {
      const id = randomUUID();
      const pagosNuevos = pagos.map((entradaPago) => ({
        ...entradaPago,
        id: randomUUID(),
        propiedadId: id,
      }));
      await mutar((prev) => ({
        ...prev,
        propiedades: [{ ...entrada, id }, ...prev.propiedades],
        pagos: [...pagosNuevos, ...prev.pagos],
      }));
      return id;
    },
    [mutar],
  );

  const actualizarPropiedad = useCallback(
    async (propiedad: Propiedad, ajustePagos?: { agregar: Omit<Pago, "id">[]; quitarIds: string[] }) => {
      const quitar = new Set(ajustePagos?.quitarIds ?? []);
      const agregar = (ajustePagos?.agregar ?? []).map((entradaPago) => ({
        ...entradaPago,
        id: randomUUID(),
        propiedadId: propiedad.id,
      }));
      await mutar((prev) => ({
        ...prev,
        propiedades: prev.propiedades.map((item) => (item.id === propiedad.id ? propiedad : item)),
        pagos: [
          ...agregar,
          ...prev.pagos.filter((pago) => !(quitar.has(pago.id) && pago.propiedadId === propiedad.id)),
        ],
      }));
    },
    [mutar],
  );

  const eliminarPropiedad = useCallback(async (id: string) => {
    const prev = datosRef.current;
    const foto = prev.propiedades.find((item) => item.id === id)?.foto;
    const siguiente: BaseDatos = {
      propiedades: prev.propiedades.filter((item) => item.id !== id),
      impuestos: prev.impuestos.filter((item) => item.propiedadId !== id),
      pagos: prev.pagos.filter((item) => item.propiedadId !== id),
    };
    await guardarDatos(siguiente);
    datosRef.current = siguiente;
    setDatos(siguiente);
    borrarFoto(foto);
  }, []);

  const agregarImpuesto = useCallback(
    async (entrada: Omit<Impuesto, "id" | "pagado">) => {
      const id = randomUUID();
      await mutar((prev) => ({
        ...prev,
        impuestos: [{ ...entrada, id, pagado: false }, ...prev.impuestos],
      }));
      return id;
    },
    [mutar],
  );

  const actualizarImpuesto = useCallback(
    async (entrada: Omit<Impuesto, "pagado">) => {
      await mutar((prev) => ({
        ...prev,
        impuestos: prev.impuestos.map((item) =>
          item.id === entrada.id ? { ...entrada, pagado: item.pagado } : item,
        ),
      }));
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
      await mutar((prev) => ({
        ...prev,
        pagos: [pago, ...prev.pagos],
        impuestos:
          pago.tipo === "impuesto" && pago.impuestoId
            ? prev.impuestos.map((item) =>
                item.id === pago.impuestoId ? { ...item, pagado: true } : item,
              )
            : prev.impuestos,
      }));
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

  const vaciar = useCallback(async () => {
    generacion.current += 1;
    datosRef.current = BASE_VACIA;
    setDatos(BASE_VACIA);
    setCargando(false);
    setErrorCarga(null);
    await borrarDatos();
    borrarCarpetaFotos();
  }, []);

  const valor = useMemo<DatosContextValue>(
    () => ({
      datos,
      cargando,
      errorCarga,
      agregarPropiedad,
      actualizarPropiedad,
      eliminarPropiedad,
      agregarImpuesto,
      actualizarImpuesto,
      eliminarImpuesto,
      registrarPago,
      eliminarPago,
      vaciar,
    }),
    [
      datos,
      cargando,
      errorCarga,
      agregarPropiedad,
      actualizarPropiedad,
      eliminarPropiedad,
      agregarImpuesto,
      actualizarImpuesto,
      eliminarImpuesto,
      registrarPago,
      eliminarPago,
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
