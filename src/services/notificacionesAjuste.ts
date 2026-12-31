import { Platform } from "react-native";
import * as Notifications from "expo-notifications";
import {
  avisosAjusteAProgramar,
  esIdentificadorAvisoAjuste,
  ID_NOTIF_PRUEBA,
  textoAvisoAjuste,
} from "../domain/notificacionesAjuste";
import type { BaseDatos } from "../types/models";

export const CANAL_AJUSTES = "ajustes-alquiler";
export const NOMBRE_CANAL_AVISOS = "Avisos de Cuotix";
export const COLOR_AVISO = "#F2B35D";

let cola = Promise.resolve();

function enCola<T>(tarea: () => Promise<T>): Promise<T> {
  const siguiente = cola.then(tarea, tarea);
  cola = siguiente.then(
    () => undefined,
    () => undefined,
  );
  return siguiente;
}

export function configurarManejadorNotificaciones(): void {
  if (Platform.OS === "web") return;
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldPlaySound: true,
      shouldSetBadge: false,
      shouldShowBanner: true,
      shouldShowList: true,
    }),
  });
}

async function prepararCanal(): Promise<void> {
  if (Platform.OS !== "android") return;
  try {
    const creado = await Notifications.setNotificationChannelAsync(CANAL_AJUSTES, {
      name: NOMBRE_CANAL_AVISOS,
      importance: Notifications.AndroidImportance.HIGH,
    });
    const leido = await Notifications.getNotificationChannelAsync(CANAL_AJUSTES);
    if (creado?.name !== NOMBRE_CANAL_AVISOS || leido?.name !== NOMBRE_CANAL_AVISOS) {
      console.warn("[notificaciones] canal", creado?.name ?? null, leido?.name ?? null);
    }
  } catch (error) {
    console.warn("[notificaciones] canal", error);
  }
}

function permisoConcedido(estado: Notifications.NotificationPermissionsStatus): boolean {
  return (
    estado.granted ||
    estado.ios?.status === Notifications.IosAuthorizationStatus.PROVISIONAL
  );
}

export async function estadoPermisoNotificaciones(): Promise<boolean> {
  if (Platform.OS === "web") return false;
  try {
    await prepararCanal();
    return permisoConcedido(await Notifications.getPermissionsAsync());
  } catch (error) {
    console.warn("[notificaciones] permiso", error);
    return false;
  }
}

/** Pide el permiso una vez. Si lo rechazan, los avisos de la app siguen. */
export async function pedirPermisoNotificaciones(): Promise<boolean> {
  if (Platform.OS === "web") return false;
  try {
    await prepararCanal();
    const actual = await Notifications.getPermissionsAsync();
    if (permisoConcedido(actual)) return true;
    if (!actual.canAskAgain) return false;
    const pedido = await Notifications.requestPermissionsAsync({
      ios: { allowAlert: true, allowBadge: false, allowSound: true },
    });
    return permisoConcedido(pedido);
  } catch (error) {
    console.warn("[notificaciones] permiso", error);
    return false;
  }
}

async function cancelarAvisosAjuste(): Promise<void> {
  const programadas = await Notifications.getAllScheduledNotificationsAsync();
  await Promise.all(
    programadas
      .filter((item) => esIdentificadorAvisoAjuste(item.identifier))
      .map((item) => Notifications.cancelScheduledNotificationAsync(item.identifier)),
  );
}

async function reprogramarAhora(datos: BaseDatos, ahora: Date): Promise<void> {
  if (Platform.OS === "web") return;
  try {
    await prepararCanal();
    const permitido = permisoConcedido(await Notifications.getPermissionsAsync());
    await cancelarAvisosAjuste();
    if (!permitido) return;
    const avisos = avisosAjusteAProgramar(datos, ahora);
    for (const aviso of avisos) {
      await Notifications.scheduleNotificationAsync({
        identifier: aviso.identificador,
        content: {
          title: aviso.titulo,
          body: aviso.cuerpo,
          color: COLOR_AVISO,
          data: { propiedadId: aviso.propiedadId, tipo: "ajuste-alquiler" },
          sound: true,
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DATE,
          date: aviso.cuando,
          channelId: CANAL_AJUSTES,
        },
      });
    }
  } catch (error) {
    console.warn("[notificaciones] programar", error);
  }
}

export function reprogramarAvisosAjuste(datos: BaseDatos, ahora: Date = new Date()): Promise<void> {
  return enCola(() => reprogramarAhora(datos, ahora));
}

export function propiedadIdDeNotificacion(
  data: Record<string, unknown> | undefined,
): string | null {
  const id = data?.propiedadId;
  return typeof id === "string" && id.length > 0 ? id : null;
}

/** Solo desarrollo: dispara un aviso en unos segundos, con el mismo texto genérico. */
export async function programarNotificacionPrueba(propiedadId?: string): Promise<boolean> {
  if (!__DEV__ || Platform.OS === "web") return false;
  return enCola(async () => {
    try {
      const permitido = await pedirPermisoNotificaciones();
      if (!permitido) return false;
      await Notifications.cancelScheduledNotificationAsync(ID_NOTIF_PRUEBA).catch(() => undefined);
      const texto = textoAvisoAjuste("dia");
      await Notifications.scheduleNotificationAsync({
        identifier: ID_NOTIF_PRUEBA,
        content: {
          title: texto.titulo,
          body: texto.cuerpo,
          color: COLOR_AVISO,
          data: {
            tipo: "ajuste-alquiler-prueba",
            ...(propiedadId ? { propiedadId } : {}),
          },
          sound: true,
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
          seconds: 5,
          channelId: CANAL_AJUSTES,
        },
      });
      return true;
    } catch (error) {
      console.warn("[notificaciones] prueba", error);
      return false;
    }
  });
}
