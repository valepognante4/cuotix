import { useEffect, useRef, useState } from "react";
import { AccessibilityInfo, Alert, Pressable, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import * as Haptics from "expo-haptics";
import { useAuth } from "../context/AuthContext";
import { useDatos } from "../context/DatosContext";
import { LogoCuotix } from "../components/LogoCuotix";
import { PuntosClave, TecladoNumerico } from "../components/TecladoNumerico";
import { FondoCasa } from "../components/FondoCasa";
import { colores, espacio, tipo } from "../theme/tema";

export function BloqueoScreen() {
  const auth = useAuth();
  const datos = useDatos();
  const [clave, setClave] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [fallos, setFallos] = useState(0);
  const [bloqueoHasta, setBloqueoHasta] = useState<number | null>(null);
  const [ahora, setAhora] = useState(() => Date.now());
  const enviando = useRef(false);
  const pidioBio = useRef(false);
  const [sacudidas, setSacudidas] = useState(0);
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

  const restante = bloqueoHasta ? Math.max(0, Math.ceil((bloqueoHasta - ahora) / 1000)) : 0;
  const bloqueado = restante > 0;

  useEffect(() => {
    if (!bloqueoHasta) return;
    const id = setInterval(() => setAhora(Date.now()), 250);
    return () => clearInterval(id);
  }, [bloqueoHasta]);

  useEffect(() => {
    if (pidioBio.current) return;
    pidioBio.current = true;
    if (!auth.biometriaHabilitada || !auth.biometriaDisponible) return;
    void auth.desbloquearConBiometria();
  }, [auth]);

  useEffect(() => {
    if (clave.length !== auth.largoClave || bloqueado || enviando.current) return;
    enviando.current = true;
    void intentar(clave).finally(() => {
      enviando.current = false;
    });
  }, [clave, auth.largoClave, bloqueado]);

  async function intentar(pin: string) {
    const ok = await auth.desbloquearConClave(pin);
    if (ok) return;
    const proximo = fallos + 1;
    setSacudidas((actual) => actual + 1);
    setClave("");
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => undefined);
    if (proximo >= 5) {
      setFallos(0);
      setBloqueoHasta(Date.now() + 30_000);
      setAhora(Date.now());
      setError("Demasiados intentos. Esperá 30 segundos.");
      return;
    }
    setFallos(proximo);
    setError("Clave incorrecta.");
  }

  function olvidar() {
    Alert.alert(
      "Borrar acceso y datos",
      "Si olvidaste la clave no se puede recuperar. Se elimina la clave y también las propiedades, impuestos y pagos de este teléfono.",
      [
        { text: "Cancelar", style: "cancel" },
        {
          text: "Borrar todo",
          style: "destructive",
          onPress: () => {
            void datos.vaciar().then(() => auth.borrarAcceso());
          },
        },
      ],
    );
  }

  return (
    <View style={estilos.base}>
      <FondoCasa />
      <SafeAreaView style={estilos.contenido} edges={["top", "bottom", "left", "right"]}>
      <View style={estilos.cabecera}>
        <LogoCuotix
          alto={96}
          encender={definido && !reducir}
          reducir={reducir || !definido}
          sacudir={sacudidas}
        />
        <Text style={[tipo.cartel, estilos.nombre]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>
          Cuotix
        </Text>
        <Text style={[tipo.texto, estilos.detalle]}>Ingresá tu clave para ver el estado de cuenta.</Text>
      </View>
      <View style={estilos.centro}>
        <PuntosClave cantidad={clave.length} total={auth.largoClave} />
        {bloqueado ? (
          <Text style={[tipo.texto, estilos.error]}>Esperá {restante}s para volver a intentar.</Text>
        ) : error ? (
          <Text style={[tipo.texto, estilos.error]}>{error}</Text>
        ) : (
          <Text style={[tipo.texto, estilos.pista]}>La clave no se guarda en texto plano.</Text>
        )}
      </View>
      <View style={estilos.abajo}>
        <TecladoNumerico
          deshabilitado={bloqueado}
          onTecla={(digito) => {
            setError(null);
            setClave((actual) => (actual.length >= auth.largoClave ? actual : actual + digito));
          }}
          onBorrar={() => setClave((actual) => actual.slice(0, -1))}
          onBiometria={
            auth.biometriaHabilitada && auth.biometriaDisponible
              ? () => {
                  void auth.desbloquearConBiometria();
                }
              : undefined
          }
        />
        <Pressable onPress={olvidar} style={estilos.olvido}>
          <Text style={[tipo.texto, estilos.olvidoTexto]}>Olvidé mi clave</Text>
        </Pressable>
      </View>
      </SafeAreaView>
    </View>
  );
}

const estilos = StyleSheet.create({
  base: {
    flex: 1,
    backgroundColor: colores.bloqueo,
  },
  contenido: {
    flex: 1,
    backgroundColor: "transparent",
    paddingBottom: 8,
  },
  cabecera: {
    alignItems: "center",
    gap: espacio.sm,
    paddingTop: espacio.xxl,
    paddingHorizontal: 28,
  },
  nombre: {
    color: colores.bloqueoTexto,
    width: "100%",
    textAlign: "center",
  },
  detalle: {
    color: colores.bloqueoSuave,
    textAlign: "center",
    fontSize: 15,
    lineHeight: 21,
  },
  centro: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: espacio.md,
    paddingHorizontal: 28,
  },
  error: {
    color: "#F0B4AE",
    textAlign: "center",
    fontSize: 14,
  },
  pista: {
    color: colores.bloqueoSuave,
    textAlign: "center",
    fontSize: 13,
  },
  abajo: {
    gap: espacio.md,
  },
  olvido: {
    alignItems: "center",
    paddingVertical: 4,
  },
  olvidoTexto: {
    color: colores.bloqueoSuave,
    fontSize: 13,
  },
});
