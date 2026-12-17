import { useCallback, useEffect, useRef, useState } from "react";
import { AccessibilityInfo, Animated, Easing, Image, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect } from "@react-navigation/native";
import type { CompositeScreenProps } from "@react-navigation/native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ordenarPropiedades, type ResumenPropiedad } from "../domain/estadoCuenta";
import { ETIQUETA_ESTADO_CUENTA } from "../domain/format";
import { useDatos } from "../context/DatosContext";
import { useCartera } from "../hooks/useCartera";
import { PantallaBase } from "../components/PantallaBase";
import { uriDeFoto } from "../storage/fotos";
import { ALTO_MENU } from "../ui/recorrido";
import { ESTADOS_CUENTA, type EstadoCuenta, type Propiedad } from "../types/models";
import type { PropiedadesStackParamList, RootStackParamList } from "../navigation/types";

const AMBAR = "#F2B35D";
const TINTA_BOTON = "#2B211C";

type Props = CompositeScreenProps<
  NativeStackScreenProps<PropiedadesStackParamList, "Lista">,
  NativeStackScreenProps<RootStackParamList>
>;
type Filtro = "todas" | EstadoCuenta;

export function PropiedadesScreen({ navigation, route }: Props) {
  const { datos } = useDatos();
  const cartera = useCartera();
  const insets = useSafeAreaInsets();
  const [filtro, setFiltro] = useState<Filtro>(route.params?.filtro ?? "todas");
  const [reducir, setReducir] = useState(false);

  useEffect(() => {
    let vigente = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((valor) => {
        if (vigente) setReducir(valor);
      })
      .catch(() => undefined);
    const suscripcion = AccessibilityInfo.addEventListener("reduceMotionChanged", (valor) => {
      setReducir(valor);
    });
    return () => {
      vigente = false;
      suscripcion.remove();
    };
  }, []);

  useFocusEffect(
    useCallback(() => {
      setFiltro(route.params?.filtro ?? "todas");
    }, [route.params?.filtro]),
  );

  function aplicarFiltro(siguiente: Filtro) {
    setFiltro(siguiente);
    navigation.setParams({ filtro: siguiente === "todas" ? undefined : siguiente });
  }

  function agregar() {
    navigation.navigate("PropiedadForm", {});
  }

  const ordenadas = ordenarPropiedades(datos.propiedades, cartera.porId).filter((propiedad) => {
    if (filtro === "todas") return true;
    return cartera.porId[propiedad.id]?.estado === filtro;
  });

  const conteos: Record<Filtro, number> = {
    todas: datos.propiedades.length,
    al_dia: 0,
    por_vencer: 0,
    atrasado: 0,
  };
  for (const propiedad of datos.propiedades) {
    const estado = cartera.porId[propiedad.id]?.estado;
    if (estado) conteos[estado] += 1;
  }

  const hayPropiedades = datos.propiedades.length > 0;
  const sinResultados = hayPropiedades && ordenadas.length === 0;
  const aireMenu = insets.bottom + ALTO_MENU;
  const cantidad = datos.propiedades.length === 1 ? "1 propiedad" : `${datos.propiedades.length} propiedades`;

  return (
    <PantallaBase sobrePestanas velo scroll={false} contenidoStyle={estilos.lienzo}>
      <View style={estilos.marco}>
        <ScrollView
          style={estilos.flex}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={[
            estilos.scroll,
            !hayPropiedades || sinResultados ? estilos.scrollCrece : null,
            { paddingTop: Math.max(insets.top, 24) + 12, paddingBottom: aireMenu + (hayPropiedades ? 92 : 28) },
          ]}
        >
          <View style={estilos.encabezado}>
            <Text style={estilos.titulo}>Propiedades</Text>
            <Text style={estilos.cantidad}>{cantidad}</Text>
          </View>

          <View style={estilos.filtros}>
            <Pildora
              etiqueta="Todas"
              cantidad={conteos.todas}
              activo={filtro === "todas"}
              onPress={() => aplicarFiltro("todas")}
            />
            {ESTADOS_CUENTA.map((estado) => (
              <Pildora
                key={estado}
                etiqueta={ETIQUETA_ESTADO_CUENTA[estado]}
                cantidad={conteos[estado]}
                activo={filtro === estado}
                onPress={() => aplicarFiltro(estado)}
              />
            ))}
          </View>

          {!hayPropiedades ? (
            <View style={estilos.centro}>
              <View style={estilos.vidrio}>
                <View style={estilos.brillo}>
                  <View style={estilos.brilloNucleo}>
                    <Ionicons name="key" size={30} color={AMBAR} />
                  </View>
                </View>
                <Text style={estilos.vacioTitulo}>Sin propiedades</Text>
                <Text style={estilos.vacioTexto}>La primera ficha puede ser una compra financiada o una venta.</Text>
                <Pressable
                  accessibilityRole="button"
                  onPress={agregar}
                  style={({ pressed }) => [estilos.boton, pressed && estilos.botonPresionado]}
                >
                  <Text style={estilos.botonTexto}>Agregar propiedad</Text>
                </Pressable>
              </View>
            </View>
          ) : sinResultados ? (
            <View style={estilos.centro}>
              <View style={estilos.vidrio}>
                <Text style={estilos.filtroVacio}>No hay propiedades en este filtro</Text>
              </View>
            </View>
          ) : (
            <View key={filtro} style={estilos.lista}>
              {ordenadas.map((propiedad, indice) => (
                <TarjetaPropiedad
                  key={propiedad.id}
                  propiedad={propiedad}
                  resumen={cartera.porId[propiedad.id]}
                  indice={indice}
                  reducir={reducir}
                  onPress={() => navigation.navigate("PropiedadDetalle", { id: propiedad.id })}
                />
              ))}
            </View>
          )}
        </ScrollView>

        {hayPropiedades ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Agregar propiedad"
            onPress={agregar}
            style={({ pressed }) => [estilos.flotante, { bottom: aireMenu + 16 }, pressed && estilos.botonPresionado]}
          >
            <Ionicons name="add" size={30} color={TINTA_BOTON} />
          </Pressable>
        ) : null}
      </View>
    </PantallaBase>
  );
}

function Pildora({
  etiqueta,
  cantidad,
  activo,
  onPress,
}: {
  etiqueta: string;
  cantidad: number;
  activo: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: activo }}
      onPress={onPress}
      style={[estilos.pildora, activo && estilos.pildoraActiva]}
    >
      <Text style={[estilos.pildoraTexto, activo && estilos.pildoraTextoActivo]}>{etiqueta}</Text>
      <Text style={[estilos.pildoraCantidad, activo && estilos.pildoraTextoActivo]}>{cantidad}</Text>
    </Pressable>
  );
}

function TarjetaPropiedad({
  propiedad,
  resumen,
  indice,
  reducir,
  onPress,
}: {
  propiedad: Propiedad;
  resumen?: ResumenPropiedad;
  indice: number;
  reducir: boolean;
  onPress: () => void;
}) {
  const uri = uriDeFoto(propiedad.foto);
  const totales = resumen?.cuotasTotales ?? 0;
  const pagadas = resumen?.cuotasPagadas ?? 0;
  const avance = totales > 0 ? Math.min(100, Math.round((pagadas / totales) * 100)) : 0;
  const opacidad = useRef(new Animated.Value(reducir ? 1 : 0)).current;
  const subida = useRef(new Animated.Value(reducir ? 0 : 16)).current;

  useEffect(() => {
    if (reducir) {
      opacidad.setValue(1);
      subida.setValue(0);
      return;
    }
    const entrada = Animated.parallel([
      Animated.timing(opacidad, {
        toValue: 1,
        duration: 320,
        delay: indice * 70,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(subida, {
        toValue: 0,
        duration: 320,
        delay: indice * 70,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
    ]);
    entrada.start();
    return () => entrada.stop();
  }, [indice, opacidad, reducir, subida]);

  return (
    <Animated.View style={{ opacity: opacidad, transform: [{ translateY: subida }] }}>
      <Pressable
        accessibilityRole="button"
        onPress={onPress}
        style={({ pressed }) => [estilos.tarjeta, pressed && estilos.hundida]}
      >
        {uri ? (
          <Image source={{ uri }} resizeMode="cover" style={estilos.foto} />
        ) : (
          <View style={estilos.sinFoto}>
            <View style={estilos.casaBrillo}>
              <Ionicons name="home" size={34} color={AMBAR} />
            </View>
          </View>
        )}
        <View style={estilos.cuerpo}>
          <Text style={estilos.tarjetaTitulo} numberOfLines={2}>
            {propiedad.titulo}
          </Text>
          <Text style={estilos.direccion} numberOfLines={2}>
            {propiedad.direccion}
          </Text>
          {resumen ? (
            <View style={estilos.estado}>
              <Text style={estilos.estadoTexto}>{ETIQUETA_ESTADO_CUENTA[resumen.estado]}</Text>
            </View>
          ) : null}
          <View style={estilos.barra}>
            <View style={[estilos.barraRelleno, { width: `${avance}%` }]} />
          </View>
          <Text style={estilos.cuotas}>
            {totales > 0 ? `${pagadas} de ${totales} cuotas` : "Sin cuotas"}
          </Text>
        </View>
      </Pressable>
    </Animated.View>
  );
}

const estilos = StyleSheet.create({
  lienzo: {
    paddingTop: 0,
    paddingBottom: 0,
    paddingHorizontal: 0,
    gap: 0,
  },
  marco: {
    flex: 1,
  },
  flex: {
    flex: 1,
  },
  scroll: {
    paddingHorizontal: 20,
    gap: 18,
  },
  scrollCrece: {
    flexGrow: 1,
  },
  encabezado: {
    gap: 4,
  },
  titulo: {
    color: "#FFFFFF",
    fontSize: 34,
    fontWeight: "700",
    letterSpacing: -0.6,
  },
  cantidad: {
    color: "rgba(255,255,255,0.78)",
    fontSize: 16,
    fontWeight: "600",
  },
  filtros: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  pildora: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.28)",
    backgroundColor: "rgba(18,22,26,0.42)",
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  pildoraActiva: {
    backgroundColor: AMBAR,
    borderColor: AMBAR,
  },
  pildoraTexto: {
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "700",
  },
  pildoraCantidad: {
    color: "rgba(255,255,255,0.82)",
    fontSize: 14,
    fontWeight: "700",
  },
  pildoraTextoActivo: {
    color: TINTA_BOTON,
  },
  lista: {
    gap: 14,
  },
  centro: {
    flexGrow: 1,
    justifyContent: "center",
  },
  vidrio: {
    borderRadius: 24,
    paddingHorizontal: 22,
    paddingVertical: 26,
    gap: 14,
    backgroundColor: "rgba(18,22,26,0.62)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.28)",
  },
  brillo: {
    alignSelf: "center",
    width: 92,
    height: 92,
    borderRadius: 46,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(242,179,93,0.16)",
  },
  brilloNucleo: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(242,179,93,0.28)",
    shadowColor: AMBAR,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.85,
    shadowRadius: 16,
    elevation: 8,
  },
  vacioTitulo: {
    color: "#FFFFFF",
    fontSize: 24,
    fontWeight: "700",
    letterSpacing: -0.4,
    textAlign: "center",
  },
  vacioTexto: {
    color: "rgba(255,255,255,0.86)",
    fontSize: 15,
    lineHeight: 22,
    textAlign: "center",
  },
  boton: {
    minHeight: 52,
    borderRadius: 16,
    backgroundColor: AMBAR,
    alignItems: "center",
    justifyContent: "center",
  },
  botonTexto: {
    color: TINTA_BOTON,
    fontSize: 16,
    fontWeight: "700",
  },
  botonPresionado: {
    opacity: 0.88,
  },
  filtroVacio: {
    color: "#FFFFFF",
    fontSize: 16,
    lineHeight: 22,
    fontWeight: "600",
    textAlign: "center",
  },
  tarjeta: {
    borderRadius: 24,
    overflow: "hidden",
    backgroundColor: "rgba(18,22,26,0.62)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.28)",
  },
  hundida: {
    transform: [{ scale: 0.98 }],
  },
  foto: {
    width: "100%",
    height: 156,
  },
  sinFoto: {
    height: 156,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(0,0,0,0.22)",
  },
  casaBrillo: {
    width: 72,
    height: 72,
    borderRadius: 36,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(242,179,93,0.18)",
  },
  cuerpo: {
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 16,
    gap: 8,
  },
  tarjetaTitulo: {
    color: "#FFFFFF",
    fontSize: 20,
    fontWeight: "700",
    letterSpacing: -0.3,
  },
  direccion: {
    color: "rgba(255,255,255,0.78)",
    fontSize: 14,
    lineHeight: 20,
  },
  estado: {
    alignSelf: "flex-start",
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
    backgroundColor: "rgba(255,255,255,0.14)",
  },
  estadoTexto: {
    color: "#FFFFFF",
    fontSize: 12,
    fontWeight: "700",
  },
  barra: {
    height: 6,
    borderRadius: 99,
    backgroundColor: "rgba(255,255,255,0.18)",
    overflow: "hidden",
  },
  barraRelleno: {
    height: "100%",
    borderRadius: 99,
    backgroundColor: AMBAR,
  },
  cuotas: {
    color: "rgba(255,255,255,0.78)",
    fontSize: 13,
    fontWeight: "600",
  },
  flotante: {
    position: "absolute",
    right: 20,
    width: 58,
    height: 58,
    borderRadius: 29,
    backgroundColor: AMBAR,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#2B211C",
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.28,
    shadowRadius: 12,
    elevation: 6,
  },
});
