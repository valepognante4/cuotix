import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { AppState } from "react-native";
import {
  cotizacionEfectiva,
  logCotizacion,
  prefsTrasActualizacion,
  warnCotizacion,
  type CotizacionActiva,
  type PreferenciasCotizacion,
  type TipoDolar,
  PREFERENCIAS_COTIZACION_VACIAS,
} from "../domain/cotizacion";
import {
  actualizarCotizacionDesdeApi,
  cargarPreferenciasCotizacion,
  guardarPreferenciasCotizacion,
  type ResultadoActualizacionCotizacion,
} from "../storage/cotizacion";

type CotizacionContextValue = {
  listo: boolean;
  prefs: PreferenciasCotizacion;
  cotizacion: CotizacionActiva | null;
  /** Último error técnico de red/parseo (para logs / Ajustes interno). */
  ultimoError: string | null;
  actualizando: boolean;
  /** Refresh silencioso al volver a primer plano / apertura. */
  actualizarEnSegundoPlano: () => void;
  /** Refresh con resultado para Ajustes (también con manual activa: actualiza caché API). */
  actualizarAhora: () => Promise<ResultadoActualizacionCotizacion>;
  setTipo: (tipo: TipoDolar) => Promise<void>;
  setManual: (activa: boolean, valor?: number) => Promise<void>;
};

const CotizacionContext = createContext<CotizacionContextValue | null>(null);

export function CotizacionProvider({ children }: { children: ReactNode }) {
  const [listo, setListo] = useState(false);
  const [prefs, setPrefs] = useState<PreferenciasCotizacion>(PREFERENCIAS_COTIZACION_VACIAS);
  const [desdeRed, setDesdeRed] = useState(false);
  const [ultimoError, setUltimoError] = useState<string | null>(null);
  const [actualizando, setActualizando] = useState(false);
  const prefsRef = useRef(prefs);
  const refresco = useRef<Promise<ResultadoActualizacionCotizacion> | null>(null);
  const montado = useRef(true);

  useEffect(() => {
    montado.current = true;
    return () => {
      montado.current = false;
    };
  }, []);

  useEffect(() => {
    prefsRef.current = prefs;
  }, [prefs]);

  const aplicarResultado = useCallback((resultado: ResultadoActualizacionCotizacion) => {
    if (!montado.current) {
      logCotizacion("Resultado ignorado: provider desmontado");
      return;
    }
    if (!resultado.ok) {
      // No pisar prefs: el snapshot del fetch puede ser anterior a un setManual / setTipo.
      const intactas = prefsTrasActualizacion(prefsRef.current, { ok: false });
      prefsRef.current = intactas;
      setUltimoError(resultado.error);
      warnCotizacion("Fetch falló (prefs actuales intactas):", resultado.error, "| prefs actuales:", {
        tipo: intactas.tipo,
        manualActiva: intactas.manualActiva,
        manualValor: intactas.manualValor,
        tieneCache: !!intactas.cache,
      });
      return;
    }
    if (!resultado.prefs.cache) {
      warnCotizacion("Fetch OK sin caché en prefs; se ignora el merge");
      return;
    }
    const merged = prefsTrasActualizacion(prefsRef.current, {
      ok: true,
      cache: resultado.prefs.cache,
    });
    logCotizacion("Merge post-fetch OK", {
      manualActiva: merged.manualActiva,
      manualValor: merged.manualValor,
      cacheVenta: merged.cache?.venta,
      snapshotFetchTeníaManual: resultado.prefs.manualActiva,
    });
    prefsRef.current = merged;
    setPrefs(merged);
    setDesdeRed(true);
    setUltimoError(null);
    void guardarPreferenciasCotizacion(merged);
  }, []);

  const persistir = useCallback(async (siguientes: PreferenciasCotizacion) => {
    prefsRef.current = siguientes;
    setPrefs(siguientes);
    await guardarPreferenciasCotizacion(siguientes);
  }, []);

  const correrFetch = useCallback(
    async (motivo: string, forzar = false): Promise<ResultadoActualizacionCotizacion> => {
      if (refresco.current && !forzar) {
        logCotizacion("Fetch reutilizado (ya en curso). Motivo pedido:", motivo);
        return refresco.current;
      }
      logCotizacion("correrFetch", { motivo, forzar, tipo: prefsRef.current.tipo });
      const corrida = (async (): Promise<ResultadoActualizacionCotizacion> => {
        const actual = prefsRef.current;
        const resultado = await actualizarCotizacionDesdeApi(actual);
        aplicarResultado(resultado);
        return resultado;
      })().finally(() => {
        if (refresco.current === corrida) refresco.current = null;
      });
      refresco.current = corrida;
      return corrida;
    },
    [aplicarResultado],
  );

  const actualizarEnSegundoPlano = useCallback(() => {
    if (prefsRef.current.manualActiva) {
      logCotizacion("Skip refresh en segundo plano: cotización manual activa");
      return;
    }
    void correrFetch("segundo-plano/AppState", false);
  }, [correrFetch]);

  const actualizarAhora = useCallback(async () => {
    logCotizacion("Actualizar ahora (manual desde Ajustes)");
    setActualizando(true);
    try {
      return await correrFetch("ajustes-actualizar-ahora", true);
    } finally {
      setActualizando(false);
    }
  }, [correrFetch]);

  // Al montar el provider (App.tsx, por encima de Navegacion / Inicio / Ajustes):
  // 1) lee AsyncStorage  2) dispara fetch en segundo plano sin bloquear UI.
  useEffect(() => {
    let vigente = true;
    logCotizacion("Provider montado → carga inicial + fetch al abrir");

    (async () => {
      try {
        const cargadas = await cargarPreferenciasCotizacion();
        if (!vigente) {
          logCotizacion("Carga inicial cancelada (efecto limpio / Strict Mode)");
          return;
        }
        prefsRef.current = cargadas;
        setPrefs(cargadas);
        setListo(true);
        logCotizacion("listo=true; cotizacionEfectiva ahora:", cotizacionEfectiva(cargadas));

        if (cargadas.manualActiva) {
          logCotizacion("Manual activa → no se llama a la API al abrir");
          return;
        }

        logCotizacion("Disparando fetch automático al abrir la app");
        const resultado = await actualizarCotizacionDesdeApi(cargadas);
        if (!vigente) {
          if (montado.current && resultado.ok) {
            logCotizacion("Aplicando resultado OK tras cleanup del efecto");
            aplicarResultado(resultado);
          } else {
            logCotizacion("Fetch al abrir terminó tras cleanup; ok=", resultado.ok);
          }
          return;
        }
        aplicarResultado(resultado);
      } catch (error) {
        warnCotizacion("Falló la carga inicial:", error);
        if (vigente) setListo(true);
      }
    })();

    return () => {
      vigente = false;
      logCotizacion("Cleanup del efecto de apertura");
    };
  }, [aplicarResultado]);

  useEffect(() => {
    const escucha = AppState.addEventListener("change", (estado) => {
      logCotizacion("AppState →", estado);
      if (estado === "active") actualizarEnSegundoPlano();
    });
    return () => escucha.remove();
  }, [actualizarEnSegundoPlano]);

  const setTipo = useCallback(
    async (tipo: TipoDolar) => {
      logCotizacion("setTipo", tipo);
      const base = { ...prefsRef.current, tipo };
      await persistir(base);
      if (!base.manualActiva) {
        const resultado = await actualizarCotizacionDesdeApi(base, tipo);
        aplicarResultado(resultado);
      }
    },
    [aplicarResultado, persistir],
  );

  const setManual = useCallback(
    async (activa: boolean, valor?: number) => {
      logCotizacion("setManual llamado", {
        activa,
        valor,
        prefsAntes: {
          manualActiva: prefsRef.current.manualActiva,
          manualValor: prefsRef.current.manualValor,
        },
      });
      if (activa && (valor == null || !(valor > 0))) {
        warnCotizacion("setManual activar rechazado: valor inválido", valor);
        throw new Error("Ingresá un valor de venta mayor a cero (ARS por 1 USD).");
      }
      const base: PreferenciasCotizacion = {
        ...prefsRef.current,
        manualActiva: activa,
        manualValor: activa ? valor : prefsRef.current.manualValor,
        manualActualizadoEn: activa
          ? new Date().toISOString()
          : prefsRef.current.manualActualizadoEn,
      };
      await persistir(base);
      if (activa) {
        setUltimoError(null);
        logCotizacion("setManual activo y persistido", {
          manualActiva: base.manualActiva,
          manualValor: base.manualValor,
          efectiva: cotizacionEfectiva(base),
        });
      } else {
        logCotizacion("setManual desactivado; se pedirá API en segundo plano");
        actualizarEnSegundoPlano();
      }
    },
    [actualizarEnSegundoPlano, persistir],
  );

  const cotizacion = useMemo((): CotizacionActiva | null => {
    const base = cotizacionEfectiva(prefs);
    if (!base) return null;
    if (base.origen === "manual") return base;
    return { ...base, origen: desdeRed ? ("api" as const) : ("cache" as const) };
  }, [prefs, desdeRed]);

  useEffect(() => {
    if (cotizacion) {
      logCotizacion("UI usará cotización:", cotizacion);
      return;
    }
    logCotizacion("UI sin cotización", {
      listo,
      tipo: prefs.tipo,
      manualActiva: prefs.manualActiva,
      manualValor: prefs.manualValor,
      cache: prefs.cache ?? null,
      ultimoError,
    });
  }, [cotizacion, listo, prefs, ultimoError]);

  const valor = useMemo<CotizacionContextValue>(
    () => ({
      listo,
      prefs,
      cotizacion,
      ultimoError,
      actualizando,
      actualizarEnSegundoPlano,
      actualizarAhora,
      setTipo,
      setManual,
    }),
    [
      listo,
      prefs,
      cotizacion,
      ultimoError,
      actualizando,
      actualizarEnSegundoPlano,
      actualizarAhora,
      setTipo,
      setManual,
    ],
  );

  return <CotizacionContext.Provider value={valor}>{children}</CotizacionContext.Provider>;
}

export function useCotizacion(): CotizacionContextValue {
  const valor = useContext(CotizacionContext);
  if (!valor) throw new Error("useCotizacion debe usarse dentro de CotizacionProvider.");
  return valor;
}
