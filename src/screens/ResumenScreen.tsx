import { useEffect, useRef } from "react";
import {
  AccessibilityInfo,
  Animated,
  Easing,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { StatusBar } from "expo-status-bar";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useIsFocused, type CompositeScreenProps } from "@react-navigation/native";
import type { BottomTabScreenProps } from "@react-navigation/bottom-tabs";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { useAuth } from "../context/AuthContext";
import { useDatos } from "../context/DatosContext";
import { useCartera } from "../hooks/useCartera";
import { formatoFecha, formatoMoneda, textoPlazo, tituloMes } from "../domain/format";
import { ordenarPropiedades, proximosVencimientos, resumenDelMes } from "../domain/estadoCuenta";
import { TarjetaPropiedadInicio } from "../components/listas";
import { Aviso } from "../components/piezas";
import { coloresEstado, espacio, formulario } from "../theme/tema";
import { alTerminarApertura } from "../ui/apertura";
import type { EstadoCuenta, Moneda } from "../types/models";
import type { RootStackParamList, TabParamList } from "../navigation/types";

const casaNoche = require("../../assets/casa-noche.jpg");

const ALTO_CON_PROPIEDADES = 220;
const OSCURIDAD_INICIAL = 0.82;

let vacioYaVisto = false;
let reducirMovimiento = false;
let reducirConocido = false;

AccessibilityInfo.isReduceMotionEnabled()
  .then((valor) => {
    reducirMovimiento = valor;
    reducirConocido = true;
  })
  .catch(() => {
    reducirConocido = true;
  });

type Props = CompositeScreenProps<
  BottomTabScreenProps<TabParamList, "Inicio">,
  NativeStackScreenProps<RootStackParamList>
>;

function saludo(ahora = new Date()): string {
  const hora = ahora.getHours();
  if (hora >= 6 && hora < 12) return "Buenos días";
  if (hora >= 12 && hora < 20) return "Buenas tardes";
  return "Buenas noches";
}

function aplicarFinal(oscuridad: Animated.Value, escala: Animated.Value, panel: Animated.Value) {
  oscuridad.setValue(0);
  escala.setValue(1);
  panel.setValue(0);
}

export function ResumenScreen({ navigation }: Props) {
  const auth = useAuth();
  const enfocado = useIsFocused();
  const insets = useSafeAreaInsets();
  const { datos, errorCarga } = useDatos();
  const cartera = useCartera();
  const { general } = cartera;
  const ordenadas = ordenarPropiedades(datos.propiedades, cartera.porId);
  const mes = resumenDelMes(datos, cartera.hoy);
  const proximo = proximosVencimientos(datos, cartera.hoy)[0];
  const hayPropiedades = datos.propiedades.length > 0;

  const estaticaEscala = useRef(new Animated.Value(1)).current;
  const estaticaOscuridad = useRef(new Animated.Value(0)).current;
  const oscuridad = useRef(new Animated.Value(vacioYaVisto ? 0 : OSCURIDAD_INICIAL)).current;
  const escala = useRef(new Animated.Value(vacioYaVisto ? 1 : 1.08)).current;
  const panel = useRef(new Animated.Value(vacioYaVisto ? 0 : 28)).current;
  const tarjetaOpacidad = useRef(
    panel.interpolate({
      inputRange: [0, 28],
      outputRange: [1, 0],
    }),
  ).current;
  const corrida = useRef<Animated.CompositeAnimation | null>(null);

  useEffect(() => {
    const suscripcion = AccessibilityInfo.addEventListener("reduceMotionChanged", (valor) => {
      reducirMovimiento = valor;
      reducirConocido = true;
      if (!valor || hayPropiedades) return;
      corrida.current?.stop();
      aplicarFinal(oscuridad, escala, panel);
      vacioYaVisto = true;
    });
    return () => suscripcion.remove();
  }, [escala, hayPropiedades, oscuridad, panel]);

  useEffect(() => {
    if (hayPropiedades) return;
    let vigente = true;

    const movimientoListo = new Promise<boolean>((resolver) => {
      if (reducirConocido) {
        resolver(reducirMovimiento);
        return;
      }
      AccessibilityInfo.isReduceMotionEnabled()
        .then((valor) => {
          reducirMovimiento = valor;
          reducirConocido = true;
          resolver(valor);
        })
        .catch(() => {
          reducirConocido = true;
          resolver(false);
        });
    });

    movimientoListo.then((reducir) => {
      if (!vigente || !reducir) return;
      corrida.current?.stop();
      aplicarFinal(oscuridad, escala, panel);
      vacioYaVisto = true;
    });

    const empezar = () => {
      movimientoListo.then((reducir) => {
        if (!vigente) return;
        if (reducir || vacioYaVisto) {
          aplicarFinal(oscuridad, escala, panel);
          vacioYaVisto = true;
          return;
        }
        vacioYaVisto = true;
        corrida.current = Animated.parallel([
          Animated.timing(oscuridad, {
            toValue: 0,
            duration: 1200,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
          }),
          Animated.timing(escala, {
            toValue: 1,
            duration: 1200,
            easing: Easing.out(Easing.quad),
            useNativeDriver: true,
          }),
          Animated.timing(panel, {
            toValue: 0,
            duration: 700,
            delay: 160,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
          }),
        ]);
        corrida.current.start();
      });
    };

    const cancelarEspera = alTerminarApertura(empezar);
    return () => {
      vigente = false;
      cancelarEspera();
      corrida.current?.stop();
    };
  }, [escala, hayPropiedades, oscuridad, panel]);

  function agregar() {
    navigation.navigate("PropiedadForm", {});
  }

  function irAPropiedades(filtro: EstadoCuenta) {
    navigation.navigate("Propiedades", { screen: "Lista", params: { filtro } });
  }

  const barra = (
    <BarraInicio
      paddingSuperior={Math.max(insets.top, 24) + 18}
      onBloquear={auth.bloquear}
      onAjustes={() => navigation.navigate("Ajustes")}
    />
  );

  return (
    <View style={estilos.base}>
      {enfocado ? <StatusBar style="light" /> : null}

      {hayPropiedades ? (
      <ScrollView
        contentInsetAdjustmentBehavior="never"
        contentContainerStyle={{ flexGrow: 1, paddingBottom: 96 }}
        showsVerticalScrollIndicator={false}
      >
        <View style={estilos.fotoRecorte}>
          <FotoFondo escala={estaticaEscala} oscuridad={estaticaOscuridad} amplio={false} />
          {barra}
        </View>
          <View style={estilos.hoja}>
            {errorCarga ? <Aviso tono="alerta" texto={errorCarga} /> : null}
            <View style={estilos.cuerpo}>
              <View style={estilos.contadores}>
                <Contador
                  etiqueta="Al día"
                  valor={general.alDia}
                  estado="al_dia"
                  activo={general.estado === "al_dia"}
                  onPress={() => irAPropiedades("al_dia")}
                />
                <Contador
                  etiqueta="Por vencer"
                  valor={general.propiedadesPorVencer}
                  estado="por_vencer"
                  activo={general.estado === "por_vencer"}
                  onPress={() => irAPropiedades("por_vencer")}
                />
                <Contador
                  etiqueta="Atrasadas"
                  valor={general.atrasadas}
                  estado="atrasado"
                  activo={general.estado === "atrasado"}
                  onPress={() => irAPropiedades("atrasado")}
                />
              </View>

              <View style={estilos.tarjeta}>
                <View style={estilos.filaTitulo}>
                  <Text style={estilos.tituloTarjeta}>Resumen del mes</Text>
                  <Text style={estilos.mes}>{tituloMes(cartera.hoy)}</Text>
                </View>
                {mes.length === 0 ? (
                  <Text style={estilos.ayuda}>Este mes no hay cuotas pendientes de pagar ni de cobrar.</Text>
                ) : (
                  mes.map((movimiento) => (
                    <BloqueMoneda
                      key={movimiento.moneda}
                      moneda={movimiento.moneda}
                      aPagar={formatoMoneda(movimiento.aPagar, movimiento.moneda)}
                      aCobrar={formatoMoneda(movimiento.aCobrar, movimiento.moneda)}
                    />
                  ))
                )}
              </View>

              {proximo ? (
                <Pressable
                  onPress={() => navigation.navigate("PropiedadDetalle", { id: proximo.propiedadId })}
                  style={estilos.tarjeta}
                >
                  <Text style={estilos.tituloTarjeta}>Próximo vencimiento</Text>
                  <Text style={estilos.proximoPropiedad} numberOfLines={1}>
                    {proximo.titulo}
                  </Text>
                  <Text style={estilos.proximoMonto}>{formatoMoneda(proximo.monto, proximo.moneda)}</Text>
                  <Text style={estilos.ayuda}>
                    {formatoFecha(proximo.fechaVencimiento)} · {textoPlazo(proximo.fechaVencimiento, cartera.hoy)}
                  </Text>
                </Pressable>
              ) : null}

              <View style={estilos.lista}>
                {ordenadas.map((propiedad) => (
                  <TarjetaPropiedadInicio
                    key={propiedad.id}
                    propiedad={propiedad}
                    resumen={cartera.porId[propiedad.id]}
                    onPress={() => navigation.navigate("PropiedadDetalle", { id: propiedad.id })}
                  />
                ))}
              </View>
            </View>
          </View>
        </ScrollView>
      ) : (
        <View style={estilos.flex}>
          <FotoFondo escala={escala} oscuridad={oscuridad} amplio />
          {barra}
          <ScrollView
            style={estilos.flex}
            contentInsetAdjustmentBehavior="never"
            contentContainerStyle={estilos.vacioScroll}
            showsVerticalScrollIndicator={false}
          >
            <Animated.View
              style={[estilos.vidrio, { opacity: tarjetaOpacidad, transform: [{ translateY: panel }] }]}
            >
              {errorCarga ? <Aviso tono="alerta" texto={errorCarga} /> : null}
              <Text style={estilos.vacioTitulo}>Todavía no hay propiedades</Text>
              <Text style={estilos.vacioDetalle}>
                Cargá una compra o una venta para seguir cuotas, impuestos y si la cuenta está al día.
              </Text>
              <Pressable
                accessibilityRole="button"
                onPress={agregar}
                style={({ pressed }) => [estilos.boton, pressed && estilos.presionada]}
              >
                <Text style={estilos.botonTexto}>Agregar propiedad</Text>
              </Pressable>
            </Animated.View>
          </ScrollView>
        </View>
      )}

      {hayPropiedades ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Agregar propiedad"
          onPress={agregar}
          style={estilos.flotante}
        >
          <Ionicons name="add" size={30} color={formulario.blanco} />
        </Pressable>
      ) : null}
    </View>
  );
}

function FotoFondo({
  escala,
  oscuridad,
  amplio,
}: {
  escala: Animated.Value;
  oscuridad: Animated.Value;
  amplio: boolean;
}) {
  return (
    <View style={amplio ? estilos.fotoLlena : StyleSheet.absoluteFill} pointerEvents="none">
      <Animated.View style={[StyleSheet.absoluteFill, { transform: [{ scale: escala }] }]}>
        <Image
          source={casaNoche}
          style={StyleSheet.absoluteFill}
          resizeMode="cover"
          accessible={false}
          accessibilityIgnoresInvertColors
        />
      </Animated.View>
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, estilos.velo, { opacity: oscuridad }]} />
      {amplio ? (
        <LinearGradient
          pointerEvents="none"
          colors={["rgba(8,16,12,0.58)", "rgba(8,16,12,0.24)", "rgba(8,16,12,0.48)"]}
          locations={[0, 0.46, 1]}
          style={StyleSheet.absoluteFill}
        />
      ) : (
        <LinearGradient
          pointerEvents="none"
          colors={["rgba(8,16,12,0.78)", "rgba(8,16,12,0)"]}
          style={estilos.degrade}
        />
      )}
    </View>
  );
}

function BarraInicio({
  paddingSuperior,
  onBloquear,
  onAjustes,
}: {
  paddingSuperior: number;
  onBloquear: () => void;
  onAjustes: () => void;
}) {
  return (
    <View style={[estilos.barra, { paddingTop: paddingSuperior }]}>
      <View style={estilos.saludoBloque}>
        <Text style={estilos.saludo} numberOfLines={1}>
          {saludo()}
        </Text>
        <Text style={estilos.bajada} numberOfLines={1}>
          Estado de tus cuentas
        </Text>
      </View>
      <View style={estilos.iconos}>
        <Pressable
          onPress={onBloquear}
          hitSlop={10}
          accessibilityRole="button"
          accessibilityLabel="Bloquear"
          style={estilos.icono}
        >
          <Ionicons name="lock-closed-outline" size={22} color={formulario.blanco} />
        </Pressable>
        <Pressable
          onPress={onAjustes}
          hitSlop={10}
          accessibilityRole="button"
          accessibilityLabel="Ajustes"
          style={estilos.icono}
        >
          <Ionicons name="settings-outline" size={22} color={formulario.blanco} />
        </Pressable>
      </View>
    </View>
  );
}

function Contador({
  etiqueta,
  valor,
  estado,
  activo,
  onPress,
}: {
  etiqueta: string;
  valor: number;
  estado: EstadoCuenta;
  activo: boolean;
  onPress: () => void;
}) {
  const tono = coloresEstado(estado);
  return (
    <Pressable
      onPress={onPress}
      style={[estilos.contador, activo && { backgroundColor: tono.fondo, borderColor: tono.fondo }]}
    >
      <Text style={[estilos.contadorValor, { color: tono.texto }]}>{valor}</Text>
      <Text style={estilos.contadorEtiqueta}>{etiqueta}</Text>
    </Pressable>
  );
}

function BloqueMoneda({
  moneda,
  aPagar,
  aCobrar,
}: {
  moneda: Moneda;
  aPagar: string;
  aCobrar: string;
}) {
  return (
    <View style={estilos.monedaBloque}>
      <Text style={estilos.moneda}>{moneda}</Text>
      <View style={estilos.par}>
        <View style={estilos.metrica}>
          <Text style={estilos.metricaEtiqueta}>A pagar</Text>
          <Text style={estilos.metricaValor}>{aPagar}</Text>
        </View>
        <View style={[estilos.metrica, estilos.metricaCobrar]}>
          <Text style={[estilos.metricaEtiqueta, estilos.cobrar]}>A cobrar</Text>
          <Text style={[estilos.metricaValor, estilos.cobrar]}>{aCobrar}</Text>
        </View>
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  base: {
    flex: 1,
    backgroundColor: formulario.fondo,
  },
  flex: { flex: 1 },
  fotoRecorte: {
    height: ALTO_CON_PROPIEDADES,
    overflow: "hidden",
  },
  fotoLlena: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    overflow: "hidden",
  },
  velo: {
    backgroundColor: "#000000",
  },
  degrade: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    height: 168,
  },
  barra: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
    paddingHorizontal: 20,
    paddingBottom: 12,
    zIndex: 2,
  },
  saludoBloque: {
    flex: 1,
    minWidth: 0,
    paddingTop: 2,
  },
  iconos: {
    flexDirection: "row",
    alignItems: "center",
    flexShrink: 0,
    gap: 8,
  },
  saludo: {
    color: formulario.blanco,
    fontSize: 26,
    fontWeight: "700",
    letterSpacing: -0.5,
  },
  bajada: {
    marginTop: 2,
    color: "rgba(255,255,255,0.88)",
    fontSize: 15,
  },
  icono: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(0,0,0,0.28)",
  },
  hoja: {
    zIndex: 2,
    marginTop: -20,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    backgroundColor: formulario.fondo,
    flexGrow: 1,
    paddingTop: 18,
    paddingHorizontal: 20,
    gap: 14,
  },
  cuerpo: {
    gap: 14,
  },
  contadores: {
    flexDirection: "row",
    gap: espacio.sm,
  },
  contador: {
    flex: 1,
    backgroundColor: formulario.tarjeta,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: formulario.borde,
    paddingVertical: 12,
    paddingHorizontal: 6,
    alignItems: "center",
    gap: 2,
  },
  contadorValor: {
    fontSize: 22,
    fontWeight: "700",
    letterSpacing: -0.4,
  },
  contadorEtiqueta: {
    fontSize: 11,
    fontWeight: "700",
    color: formulario.texto,
    textAlign: "center",
  },
  tarjeta: {
    backgroundColor: formulario.tarjeta,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: formulario.borde,
    padding: 16,
    gap: 10,
  },
  filaTitulo: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 8,
  },
  tituloTarjeta: {
    fontSize: 16,
    fontWeight: "700",
    color: formulario.texto,
    letterSpacing: -0.2,
  },
  mes: {
    color: formulario.verde,
    fontWeight: "700",
    fontSize: 13,
  },
  ayuda: {
    color: formulario.textoSuave,
    fontSize: 13,
    lineHeight: 18,
  },
  monedaBloque: {
    gap: 8,
  },
  moneda: {
    alignSelf: "flex-start",
    color: formulario.verde,
    fontWeight: "700",
    fontSize: 12,
    letterSpacing: 0.4,
  },
  par: {
    flexDirection: "row",
    gap: 8,
  },
  metrica: {
    flex: 1,
    backgroundColor: formulario.fondo,
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 10,
    gap: 4,
  },
  metricaCobrar: {
    backgroundColor: "#E7F3EC",
  },
  metricaEtiqueta: {
    color: formulario.texto,
    fontSize: 12,
    fontWeight: "700",
  },
  metricaValor: {
    color: formulario.texto,
    fontSize: 14,
    fontWeight: "700",
    letterSpacing: -0.2,
  },
  cobrar: {
    color: formulario.verde,
  },
  proximoPropiedad: {
    color: formulario.texto,
    fontSize: 15,
    fontWeight: "600",
  },
  proximoMonto: {
    color: formulario.texto,
    fontSize: 22,
    fontWeight: "700",
    letterSpacing: -0.4,
  },
  lista: {
    gap: 12,
  },
  vacioScroll: {
    flexGrow: 1,
    justifyContent: "center",
    paddingHorizontal: 24,
    paddingBottom: 24,
  },
  vidrio: {
    borderRadius: 28,
    paddingHorizontal: 22,
    paddingVertical: 26,
    gap: 14,
    backgroundColor: "rgba(32,36,40,0.62)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.28)",
  },
  vacioTitulo: {
    fontSize: 24,
    fontWeight: "700",
    color: "#FFFFFF",
    letterSpacing: -0.4,
  },
  vacioDetalle: {
    color: "rgba(255,255,255,0.86)",
    fontSize: 15,
    lineHeight: 22,
  },
  boton: {
    minHeight: 52,
    borderRadius: 16,
    backgroundColor: formulario.verde,
    alignItems: "center",
    justifyContent: "center",
  },
  botonTexto: {
    color: formulario.blanco,
    fontSize: 16,
    fontWeight: "700",
  },
  presionada: {
    opacity: 0.82,
  },
  flotante: {
    position: "absolute",
    right: 20,
    bottom: 16,
    width: 58,
    height: 58,
    borderRadius: 29,
    backgroundColor: formulario.verde,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#1F5C3A",
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.28,
    shadowRadius: 12,
    elevation: 6,
  },
});
