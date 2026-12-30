import { useCallback, useEffect, useState } from "react";
import {
  PlusJakartaSans_400Regular,
  PlusJakartaSans_600SemiBold,
  PlusJakartaSans_700Bold,
} from "@expo-google-fonts/plus-jakarta-sans";
import { useFonts } from "expo-font";
import { StatusBar } from "expo-status-bar";
import * as SplashScreen from "expo-splash-screen";
import { AccessibilityInfo, StyleSheet, View } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { CasaCargando } from "./src/components/CasaCargando";
import { SplashCuotix } from "./src/components/LogoCuotix";
import { AuthProvider, useAuth } from "./src/context/AuthContext";
import { CotizacionProvider } from "./src/context/CotizacionContext";
import { DatosProvider, useDatos } from "./src/context/DatosContext";
import { NotificacionesProvider } from "./src/context/NotificacionesContext";
import { Navegacion } from "./src/navigation/Navegacion";
import { BloqueoScreen } from "./src/screens/BloqueoScreen";
import { ConfigurarClaveScreen } from "./src/screens/ConfigurarClaveScreen";
import { colores, definirTipografia, familia } from "./src/theme/tema";
import { LOGO_FONDO } from "./src/ui/logoCuotix";
import { marcarAperturaLista } from "./src/ui/apertura";

try {
  SplashScreen.setOptions({ fade: false, duration: 0 });
} catch {
  /* nativo aún no listo */
}

function useMovimiento() {
  const [reducir, setReducir] = useState(false);
  const [definido, setDefinido] = useState(false);

  useEffect(() => {
    let vigente = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((valor) => {
        if (!vigente) return;
        setReducir(valor);
        setDefinido(true);
      })
      .catch(() => {
        if (vigente) setDefinido(true);
      });
    const suscripcion = AccessibilityInfo.addEventListener("reduceMotionChanged", setReducir);
    return () => {
      vigente = false;
      suscripcion.remove();
    };
  }, []);

  return { reducir, definido };
}

function Puerta() {

  useEffect(() => {
    if (!__DEV__) return;
    try {
      // Evita que el engranaje de desarrollo tape botones en Expo Go / dev client.
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const DevMenu = require("expo-dev-menu");
      DevMenu.setToolsButtonVisible?.(false);
    } catch {
      /* sin menú de desarrollo */
    }
  }, []);

  const auth = useAuth();
  const datos = useDatos();
  const { reducir, definido } = useMovimiento();
  const [fuentesListas, errorFuentes] = useFonts({
    [familia.titulo]: PlusJakartaSans_700Bold,
    [familia.texto]: PlusJakartaSans_400Regular,
    [familia.semi]: PlusJakartaSans_600SemiBold,
  });
  const fuentesDefinidas = fuentesListas || errorFuentes != null;
  definirTipografia(fuentesListas && errorFuentes == null);
  const oscuro = !auth.listo || !auth.claveConfigurada || !auth.desbloqueado;
  const recursosListos = fuentesDefinidas && auth.listo && !datos.cargando;
  const jugarSplash = recursosListos && definido;
  const [verSplash, setVerSplash] = useState(true);

  useEffect(() => {
    if (!jugarSplash) return;
    void SplashScreen.hideAsync();
  }, [jugarSplash]);

  const cerrarSplash = useCallback(() => {
    setVerSplash(false);
    marcarAperturaLista();
  }, []);

  let contenido = <View style={estilos.espera} />;
  if (!verSplash) {
    if (auth.listo && !auth.claveConfigurada) contenido = <ConfigurarClaveScreen />;
    else if (auth.listo && auth.claveConfigurada && !auth.desbloqueado) contenido = <BloqueoScreen />;
    else if (auth.listo && auth.desbloqueado && datos.cargando) contenido = <CasaCargando />;
    else if (auth.listo && auth.desbloqueado) contenido = <Navegacion />;
  }

  return (
    <View style={[estilos.base, { backgroundColor: verSplash || oscuro ? LOGO_FONDO : colores.fondo }]}>
      <StatusBar style={verSplash || oscuro ? "light" : "dark"} />
      {contenido}
      {verSplash ? <SplashCuotix jugar={jugarSplash} reducir={reducir} onFin={cerrarSplash} /> : null}
    </View>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <AuthProvider>
        <DatosProvider>
          <NotificacionesProvider>
            {/* CotizacionProvider envuelve Puerta/Navegacion: Inicio y Ajustes comparten la misma cotización.
                El fetch a dolarapi se dispara al montar el provider (apertura de la app), en segundo plano. */}
            <CotizacionProvider>
              <Puerta />
            </CotizacionProvider>
          </NotificacionesProvider>
        </DatosProvider>
      </AuthProvider>
    </SafeAreaProvider>
  );
}

const estilos = StyleSheet.create({
  base: { flex: 1 },
  espera: { flex: 1, backgroundColor: LOGO_FONDO },
});
