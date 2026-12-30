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
import { AppState, Platform } from "react-native";
import * as Notifications from "expo-notifications";
import { alquilerDe } from "../domain/alquileres";
import { useAuth } from "./AuthContext";
import { useDatos } from "./DatosContext";
import {
  configurarManejadorNotificaciones,
  pedirPermisoNotificaciones,
  programarNotificacionPrueba,
  propiedadIdDeNotificacion,
  reprogramarAvisosAjuste,
} from "../services/notificacionesAjuste";

type NotificacionesContextValue = {
  propiedadPendiente: string | null;
  consumirPendiente: () => void;
  programarPrueba: () => Promise<boolean>;
};

const NotificacionesContext = createContext<NotificacionesContextValue | null>(null);

function tomarPropiedad(respuesta: Notifications.NotificationResponse | null): string | null {
  if (!respuesta) return null;
  if (respuesta.actionIdentifier !== Notifications.DEFAULT_ACTION_IDENTIFIER) return null;
  return propiedadIdDeNotificacion(
    respuesta.notification.request.content.data as Record<string, unknown> | undefined,
  );
}

export function NotificacionesProvider({ children }: { children: ReactNode }) {
  const auth = useAuth();
  const { datos, cargando } = useDatos();
  const [propiedadPendiente, setPropiedadPendiente] = useState<string | null>(null);
  const permisoPedido = useRef(false);

  const guardarDestino = useCallback((propiedadId: string | null) => {
    if (!propiedadId) return;
    setPropiedadPendiente(propiedadId);
    try {
      Notifications.clearLastNotificationResponse();
    } catch {
      /* web o módulo aún no listo */
    }
  }, []);

  useEffect(() => {
    configurarManejadorNotificaciones();
    if (Platform.OS === "web") return;
    try {
      guardarDestino(tomarPropiedad(Notifications.getLastNotificationResponse()));
    } catch {
      /* sin respuesta previa */
    }
    const sub = Notifications.addNotificationResponseReceivedListener((respuesta) => {
      guardarDestino(tomarPropiedad(respuesta));
    });
    return () => sub.remove();
  }, [guardarDestino]);

  useEffect(() => {
    if (!auth.desbloqueado || cargando || Platform.OS === "web") return;
    let vivo = true;
    void (async () => {
      if (!permisoPedido.current) {
        permisoPedido.current = true;
        await pedirPermisoNotificaciones();
      }
      if (!vivo) return;
      await reprogramarAvisosAjuste(datos);
    })();
    return () => {
      vivo = false;
    };
  }, [auth.desbloqueado, cargando, datos]);

  useEffect(() => {
    if (Platform.OS === "web") return;
    const sub = AppState.addEventListener("change", (estado) => {
      if (estado !== "active" || !auth.desbloqueado || cargando) return;
      void reprogramarAvisosAjuste(datos);
    });
    return () => sub.remove();
  }, [auth.desbloqueado, cargando, datos]);

  const consumirPendiente = useCallback(() => {
    setPropiedadPendiente(null);
  }, []);

  const programarPrueba = useCallback(async () => {
    if (!__DEV__) return false;
    const alquiler = datos.propiedades
      .map((propiedad) => alquilerDe(datos, propiedad))
      .find((contrato) => contrato != null);
    return programarNotificacionPrueba(alquiler?.propiedadId);
  }, [datos]);

  const valor = useMemo<NotificacionesContextValue>(
    () => ({ propiedadPendiente, consumirPendiente, programarPrueba }),
    [propiedadPendiente, consumirPendiente, programarPrueba],
  );

  return <NotificacionesContext.Provider value={valor}>{children}</NotificacionesContext.Provider>;
}

export function useNotificaciones(): NotificacionesContextValue {
  const valor = useContext(NotificacionesContext);
  if (!valor) throw new Error("useNotificaciones debe usarse dentro de NotificacionesProvider.");
  return valor;
}
