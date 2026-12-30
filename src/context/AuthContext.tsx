import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { AppState, type AppStateStatus } from "react-native";
import {
  autenticarBiometria,
  borrarSecreto,
  definirBiometria,
  guardarClaveNueva,
  leerSesion,
  verificarClave,
} from "../storage/secureAuth";

type AuthContextValue = {
  listo: boolean;
  claveConfigurada: boolean;
  biometriaHabilitada: boolean;
  biometriaDisponible: boolean;
  largoClave: number;
  desbloqueado: boolean;
  configurarClave: (clave: string, biometria: boolean) => Promise<void>;
  desbloquearConClave: (clave: string) => Promise<boolean>;
  desbloquearConBiometria: () => Promise<boolean>;
  probarBiometria: () => Promise<boolean>;
  setBiometria: (activa: boolean) => Promise<void>;
  cambiarClave: (actual: string, nueva: string) => Promise<boolean>;
  bloquear: () => void;
  borrarAcceso: () => Promise<void>;
  iniciarSelectorExterno: () => void;
  terminarSelectorExterno: () => void;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [listo, setListo] = useState(false);
  const [claveConfigurada, setClaveConfigurada] = useState(false);
  const [biometriaHabilitada, setBiometriaHabilitada] = useState(false);
  const [biometriaDisponible, setBiometriaDisponible] = useState(false);
  const [largoClave, setLargoClave] = useState(4);
  const [desbloqueado, setDesbloqueado] = useState(false);
  const autenticando = useRef(false);
  const vinoDeBackground = useRef(false);
  const ignorarHasta = useRef(0);
  const selectorExterno = useRef(false);

  useEffect(() => {
    let vivo = true;
    leerSesion()
      .then((sesion) => {
        if (!vivo) return;
        setClaveConfigurada(sesion.claveConfigurada);
        setBiometriaHabilitada(sesion.biometriaHabilitada);
        setBiometriaDisponible(sesion.biometriaDisponible);
        setLargoClave(sesion.largoClave);
      })
      .finally(() => {
        if (vivo) setListo(true);
      });
    return () => {
      vivo = false;
    };
  }, []);

  useEffect(() => {
    const sub = AppState.addEventListener("change", (estado: AppStateStatus) => {
      if (estado === "background" && !autenticando.current && Date.now() > ignorarHasta.current) {
        if (!selectorExterno.current) vinoDeBackground.current = true;
      }
      if (estado === "active") {
        if (selectorExterno.current) {
          vinoDeBackground.current = false;
          return;
        }
        if (vinoDeBackground.current && !autenticando.current) {
          vinoDeBackground.current = false;
          if (Date.now() < ignorarHasta.current) return;
          setDesbloqueado(false);
        }
      }
    });
    return () => sub.remove();
  }, []);

  const conBiometria = useCallback(async (): Promise<boolean> => {
    autenticando.current = true;
    try {
      const resultado = await autenticarBiometria();
      return resultado.success;
    } finally {
      autenticando.current = false;
      ignorarHasta.current = Date.now() + 1500;
    }
  }, []);

  const configurarClave = useCallback(async (clave: string, biometria: boolean) => {
    await guardarClaveNueva(clave, biometria);
    setClaveConfigurada(true);
    setBiometriaHabilitada(biometria);
    setLargoClave(clave.length);
    setDesbloqueado(true);
  }, []);

  const desbloquearConClave = useCallback(async (clave: string) => {
    const ok = await verificarClave(clave);
    if (ok) setDesbloqueado(true);
    return ok;
  }, []);

  const desbloquearConBiometria = useCallback(async () => {
    const ok = await conBiometria();
    if (ok) setDesbloqueado(true);
    return ok;
  }, [conBiometria]);

  const probarBiometria = useCallback(async () => conBiometria(), [conBiometria]);

  const setBiometria = useCallback(async (activa: boolean) => {
    await definirBiometria(activa);
    setBiometriaHabilitada(activa);
  }, []);

  const cambiarClave = useCallback(async (actual: string, nueva: string) => {
    const ok = await verificarClave(actual);
    if (!ok) return false;
    const sesion = await leerSesion();
    await guardarClaveNueva(nueva, sesion.biometriaHabilitada);
    setLargoClave(nueva.length);
    setBiometriaHabilitada(sesion.biometriaHabilitada);
    return true;
  }, []);

  const bloquear = useCallback(() => setDesbloqueado(false), []);

  const iniciarSelectorExterno = useCallback(() => {
    selectorExterno.current = true;
  }, []);

  const terminarSelectorExterno = useCallback(() => {
    selectorExterno.current = false;
    ignorarHasta.current = Date.now() + 1500;
  }, []);

  const borrarAcceso = useCallback(async () => {
    await borrarSecreto();
    setClaveConfigurada(false);
    setBiometriaHabilitada(false);
    setDesbloqueado(false);
    setLargoClave(4);
  }, []);

  const valor = useMemo<AuthContextValue>(
    () => ({
      listo,
      claveConfigurada,
      biometriaHabilitada,
      biometriaDisponible,
      largoClave,
      desbloqueado,
      configurarClave,
      desbloquearConClave,
      desbloquearConBiometria,
      probarBiometria,
      setBiometria,
      cambiarClave,
      bloquear,
      borrarAcceso,
      iniciarSelectorExterno,
      terminarSelectorExterno,
    }),
    [
      listo,
      claveConfigurada,
      biometriaHabilitada,
      biometriaDisponible,
      largoClave,
      desbloqueado,
      configurarClave,
      desbloquearConClave,
      desbloquearConBiometria,
      probarBiometria,
      setBiometria,
      cambiarClave,
      bloquear,
      borrarAcceso,
      iniciarSelectorExterno,
      terminarSelectorExterno,
    ],
  );

  return <AuthContext.Provider value={valor}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const valor = useContext(AuthContext);
  if (!valor) throw new Error("useAuth debe usarse dentro de AuthProvider.");
  return valor;
}
