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

const SEIS_HORAS_MS = 6 * 60 * 60 * 1000;
const INTERVALO_REINTENTO_MS = 30_000;
const MAX_REINTENTOS_SIN_COTIZACION = 5;

function cotizacionVencida(prefs: PreferenciasCotizacion, ahora = Date.now()): boolean {
  const entrada = prefs.cachePorTipo?.[prefs.tipo];
  const iso = entrada?.guardadoEn ?? entrada?.fechaActualizacion;
  if (!iso) return true;
  const ts = Date.parse(iso);
  if (Number.isNaN(ts)) return true;
  return ahora - ts > SEIS_HORAS_MS;
}

export function CotizacionProvider({ children }: { children: ReactNode }) {
  const [listo, setListo] = useState(false);
  const [prefs, setPrefs] = useState<PreferenciasCotizacion>(PREFERENCIAS_COTIZACION_VACIAS);
  const [desdeRed, setDesdeRed] = useState(false);
  const [ultimoError, setUltimoError] = useState<string | null>(null);
  const [actualizando, setActualizando] = useState(false);
  const prefsRef = useRef(prefs);
  const ultimoErrorRef = useRef<string | null>(null);
  const refresco = useRef<Promise<ResultadoActualizacionCotizacion> | null>(null);
  const montado = useRef(true);
  const intentosSinCotizacion = useRef(0);
  const appEnPrimerPlano = useRef(AppState.currentState === "active");

  useEffect(() => {
    montado.current = true;
    return () => {
      montado.current = false;
    };
  }, []);

  useEffect(() => {
    prefsRef.current = prefs;
  }, [prefs]);

  useEffect(() => {
    ultimoErrorRef.current = ultimoError;
  }, [ultimoError]);

  const aplicarResultado = useCallback((resultado: ResultadoActualizacionCotizacion) => {
    if (!montado.current) {
      logCotizacion("Resultado ignorado: provider desmontado");
      return;
    }
    if (!resultado.ok) {
      // No pisar prefs: el snapshot del fetch puede ser anterior a un setManual / setTipo.
      const intactas = prefsTrasActualizacion(prefsRef.current, { ok: false });
      prefsRef.current = intactas;
      ultimoErrorRef.current = resultado.error;
      setUltimoError(resultado.error);
      warnCotizacion("Fetch falló (prefs actuales intactas):", resultado.error, "| prefs actuales:", {
        tipo: intactas.tipo,
        manualActiva: intactas.manualActiva,
        manualValor: intactas.manualValor,
        cacheDelTipo: intactas.cachePorTipo?.[intactas.tipo]?.venta,
      });
      return;
    }
    const tipoCache = resultado.cotizacion.tipo;
    const entrada = resultado.prefs.cachePorTipo?.[tipoCache];
    if (!entrada) {
      warnCotizacion("Fetch OK sin caché del tipo", tipoCache);
      return;
    }
    // Solo incorpora el tipo traído; no cambia el tipo elegido ni el manual.
    const merged = prefsTrasActualizacion(prefsRef.current, {
      ok: true,
      cache: { tipo: tipoCache, ...entrada },
    });
    logCotizacion("Merge post-fetch OK", {
      tipoElegido: merged.tipo,
      tipoCache,
      manualActiva: merged.manualActiva,
      cacheVenta: merged.cachePorTipo[tipoCache]?.venta,
    });
    prefsRef.current = merged;
    setPrefs(merged);
    setDesdeRed(true);
    ultimoErrorRef.current = null;
    setUltimoError(null);
    intentosSinCotizacion.current = 0;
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

  const actualizarEnSegundoPlano = useCallback(
    (motivo = "segundo-plano") => {
      if (prefsRef.current.manualActiva) {
        logCotizacion("Skip refresh:", motivo, "→ cotización manual activa");
        return;
      }
      void correrFetch(motivo, false);
    },
    [correrFetch],
  );

  /** Al volver a primer plano: reintenta si falló la última o la cotización tiene > 6 h. */
  const reintentarAlVolverActiva = useCallback(() => {
    if (prefsRef.current.manualActiva) {
      logCotizacion("Skip AppState active: cotización manual activa");
      return;
    }
    const falloPrevio = ultimoErrorRef.current != null;
    const vencida = cotizacionVencida(prefsRef.current);
    if (!falloPrevio && !vencida) {
      logCotizacion("Skip AppState active: cotización ok y fresca (<6h)");
      return;
    }
    logCotizacion("Reintento AppState active", { falloPrevio, vencida });
    void correrFetch("appstate-active", false);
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
      appEnPrimerPlano.current = estado === "active";
      if (estado === "active") reintentarAlVolverActiva();
    });
    return () => escucha.remove();
  }, [reintentarAlVolverActiva]);

  // Mientras no haya cotización válida (ni manual ni caché): reintento cada 30s, máx. 5.
  useEffect(() => {
    if (!listo) return;
    if (prefs.manualActiva) return;
    if (cotizacionEfectiva(prefs) != null) {
      intentosSinCotizacion.current = 0;
      return;
    }

    const id = setInterval(() => {
      if (!montado.current || !appEnPrimerPlano.current) return;
      if (prefsRef.current.manualActiva) return;
      if (cotizacionEfectiva(prefsRef.current) != null) {
        intentosSinCotizacion.current = 0;
        return;
      }
      if (intentosSinCotizacion.current >= MAX_REINTENTOS_SIN_COTIZACION) {
        logCotizacion("Reintentos sin cotización agotados (máx.", MAX_REINTENTOS_SIN_COTIZACION, ")");
        return;
      }
      intentosSinCotizacion.current += 1;
      logCotizacion("Reintento periódico sin cotización", {
        intento: intentosSinCotizacion.current,
        max: MAX_REINTENTOS_SIN_COTIZACION,
      });
      void correrFetch(`polling-sin-cotizacion-${intentosSinCotizacion.current}`, false);
    }, INTERVALO_REINTENTO_MS);

    return () => clearInterval(id);
  }, [correrFetch, listo, prefs]);

  const setTipo = useCallback(
    async (tipo: TipoDolar) => {
      logCotizacion("setTipo", tipo, {
        cachePrevioDelTipo: prefsRef.current.cachePorTipo?.[tipo]?.venta,
        manualActiva: prefsRef.current.manualActiva,
      });
      // Guarda el tipo ya (usa caché de ese tipo al instante) y pide API en segundo plano.
      const base = { ...prefsRef.current, tipo };
      await persistir(base);
      ultimoErrorRef.current = null;
      setUltimoError(null);
      if (!base.manualActiva) {
        void actualizarCotizacionDesdeApi(base, tipo).then((resultado) => {
          aplicarResultado(resultado);
        });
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
        ultimoErrorRef.current = null;
        setUltimoError(null);
        intentosSinCotizacion.current = 0;
        logCotizacion("setManual activo y persistido", {
          manualActiva: base.manualActiva,
          manualValor: base.manualValor,
          efectiva: cotizacionEfectiva(base),
        });
      } else {
        logCotizacion("setManual desactivado; se pedirá API en segundo plano");
        actualizarEnSegundoPlano("manual-desactivada");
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
      cacheDelTipo: prefs.cachePorTipo?.[prefs.tipo] ?? null,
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
