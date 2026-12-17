import { useCallback, useEffect, useRef, useState } from "react";
import {
  PlusJakartaSans_400Regular,
  PlusJakartaSans_600SemiBold,
  PlusJakartaSans_700Bold,
} from "@expo-google-fonts/plus-jakarta-sans";
import { useFonts } from "expo-font";
import { StatusBar } from "expo-status-bar";
import { Animated, Image, StyleSheet, View } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { CasaCargando } from "./src/components/CasaCargando";
import { Cargando } from "./src/components/piezas";
import { AuthProvider, useAuth } from "./src/context/AuthContext";
import { DatosProvider, useDatos } from "./src/context/DatosContext";
import { Navegacion } from "./src/navigation/Navegacion";
import { BloqueoScreen } from "./src/screens/BloqueoScreen";
import { ConfigurarClaveScreen } from "./src/screens/ConfigurarClaveScreen";
import { colores, definirTipografia, familia, formulario } from "./src/theme/tema";
import { marcarAperturaLista } from "./src/ui/apertura";

const logo = require("./assets/icon.png");
let aperturaMostrada = false;

function Puerta() {
  const auth = useAuth();
  const datos = useDatos();
  const [fuentesListas, errorFuentes] = useFonts({
    [familia.titulo]: PlusJakartaSans_700Bold,
    [familia.texto]: PlusJakartaSans_400Regular,
    [familia.semi]: PlusJakartaSans_600SemiBold,
  });
  const fuentesDefinidas = fuentesListas || errorFuentes != null;
  definirTipografia(fuentesListas && errorFuentes == null);
  const oscuro = !auth.listo || !auth.claveConfigurada || !auth.desbloqueado;
  const listoParaApp = auth.listo && auth.claveConfigurada && auth.desbloqueado && !datos.cargando && fuentesDefinidas;
  const [verApertura, setVerApertura] = useState(false);
  const cerrarApertura = useCallback(() => {
    setVerApertura(false);
    marcarAperturaLista();
  }, []);

  useEffect(() => {
    if (!listoParaApp) return;
    if (aperturaMostrada) {
      marcarAperturaLista();
      return;
    }
    aperturaMostrada = true;
    setVerApertura(true);
  }, [listoParaApp]);

  let contenido = <Cargando />;
  if (!fuentesDefinidas) contenido = auth.listo && auth.desbloqueado ? <CasaCargando /> : <Cargando />;
  else if (auth.listo && !auth.claveConfigurada) contenido = <ConfigurarClaveScreen />;
  else if (auth.listo && auth.claveConfigurada && !auth.desbloqueado) contenido = <BloqueoScreen />;
  else if (auth.listo && auth.desbloqueado && datos.cargando) contenido = <CasaCargando />;
  else if (auth.listo && auth.desbloqueado) contenido = <Navegacion />;

  return (
    <View style={[estilos.base, { backgroundColor: oscuro ? colores.bloqueo : colores.fondo }]}>
      <StatusBar style={verApertura ? "dark" : oscuro ? "light" : "dark"} />
      {contenido}
      {verApertura ? <Apertura onFin={cerrarApertura} /> : null}
    </View>
  );
}

function Apertura({ onFin }: { onFin: () => void }) {
  const opacidad = useRef(new Animated.Value(0)).current;
  const escala = useRef(new Animated.Value(0.92)).current;
  const velo = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    let vigente = true;
    Animated.parallel([
      Animated.timing(opacidad, { toValue: 1, duration: 320, useNativeDriver: true }),
      Animated.timing(escala, { toValue: 1, duration: 420, useNativeDriver: true }),
    ]).start(() => {
      Animated.timing(velo, { toValue: 0, duration: 260, useNativeDriver: true }).start(() => {
        if (vigente) onFin();
      });
    });
    return () => {
      vigente = false;
    };
  }, [escala, onFin, opacidad, velo]);

  return (
    <Animated.View style={[estilos.apertura, { opacity: velo }]}>
      <StatusBar style="dark" />
      <Animated.View style={{ opacity: opacidad, transform: [{ scale: escala }] }}>
        <Image source={logo} style={estilos.logo} />
      </Animated.View>
    </Animated.View>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <AuthProvider>
        <DatosProvider>
          <Puerta />
        </DatosProvider>
      </AuthProvider>
    </SafeAreaProvider>
  );
}

const estilos = StyleSheet.create({
  base: { flex: 1 },
  apertura: {
    ...StyleSheet.absoluteFill,
    backgroundColor: formulario.fondo,
    alignItems: "center",
    justifyContent: "center",
  },
  logo: {
    width: 128,
    height: 128,
    borderRadius: 28,
  },
});
