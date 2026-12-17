import { useEffect, useRef, type ReactNode } from "react";
import { Animated, Easing, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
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
import { coloresEstado, composicion, espacio, formulario, tipo } from "../theme/tema";
import { ALTO_MENU, useRecorrido } from "../ui/recorrido";
import type { EstadoCuenta, Moneda } from "../types/models";
import type { RootStackParamList, TabParamList } from "../navigation/types";

const ALTO_CON_PROPIEDADES = 220;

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

export function ResumenScreen({ navigation }: Props) {
  const auth = useAuth();
  const recorrido = useRecorrido();
  const enfocado = useIsFocused();
  const insets = useSafeAreaInsets();
  const aireMenu = insets.bottom + ALTO_MENU;
  const { datos, errorCarga } = useDatos();
  const cartera = useCartera();
  const { general } = cartera;
  const ordenadas = ordenarPropiedades(datos.propiedades, cartera.porId);
  const mes = resumenDelMes(datos, cartera.hoy);
  const proximo = proximosVencimientos(datos, cartera.hoy)[0];
  const hayPropiedades = datos.propiedades.length > 0;

  function agregar() {
    navigation.navigate("PropiedadForm", {});
  }

  function irAPropiedades(filtro: EstadoCuenta) {
    recorrido.pedir(1, () => navigation.navigate("Propiedades", { screen: "Lista", params: { filtro } }));
  }

  const barra = <BarraInicio paddingSuperior={insets.top + composicion.tituloBajoArea} onBloquear={auth.bloquear} />;

  return (
    <View style={estilos.base}>
      {enfocado ? <StatusBar style="light" /> : null}
      <LinearGradient
        pointerEvents="none"
        colors={["rgba(8,16,12,0.72)", "rgba(8,16,12,0.28)", "rgba(8,16,12,0)"]}
        locations={[0, 0.42, 1]}
        style={estilos.scrim}
      />

      {hayPropiedades ? (
      <ScrollView
        contentInsetAdjustmentBehavior="never"
        contentContainerStyle={{ flexGrow: 1, paddingBottom: aireMenu + 88 }}
        showsVerticalScrollIndicator={false}
      >
        <View style={estilos.fotoRecorte}>{barra}</View>
          <View style={estilos.hoja}>
            {errorCarga ? <Aviso tono="alerta" texto={errorCarga} /> : null}
            <View style={estilos.cuerpo}>
              <CartelEntrada visible={recorrido.asentado}>
                <View style={estilos.tarjeta}>
                  <Text style={[tipo.cartel, estilos.cartelTitulo]}>
                    {datos.propiedades.length === 1
                      ? "Tenés 1 propiedad cargada"
                      : `Tenés ${datos.propiedades.length} propiedades cargadas`}
                  </Text>
                  {proximo ? (
                    <Text style={[tipo.texto, estilos.ayuda]}>
                      Próximo vencimiento: {proximo.titulo} · {formatoFecha(proximo.fechaVencimiento)} ·{" "}
                      {formatoMoneda(proximo.monto, proximo.moneda)}
                    </Text>
                  ) : null}
                  <Pressable
                    accessibilityRole="button"
                    onPress={() =>
                      recorrido.pedir(1, () =>
                        navigation.navigate("Propiedades", { screen: "Lista", params: { filtro: undefined } }),
                      )
                    }
                    style={({ pressed }) => [estilos.boton, pressed && estilos.presionada]}
                  >
                    <Text style={[tipo.boton, estilos.botonTexto]}>Ver propiedades</Text>
                  </Pressable>
                </View>
              </CartelEntrada>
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
                  <Text style={[tipo.cartel, estilos.tituloTarjeta]}>Resumen del mes</Text>
                  <Text style={[tipo.negrita, estilos.mes]}>{tituloMes(cartera.hoy)}</Text>
                </View>
                {mes.length === 0 ? (
                  <Text style={[tipo.texto, estilos.ayuda]}>Este mes no hay cuotas pendientes de pagar ni de cobrar.</Text>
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
                  <Text style={[tipo.cartel, estilos.tituloTarjeta]}>Próximo vencimiento</Text>
                  <Text style={[tipo.semi, estilos.proximoPropiedad]}>
                    {proximo.titulo}
                  </Text>
                  <Text style={[tipo.numero, estilos.proximoMonto]}>{formatoMoneda(proximo.monto, proximo.moneda)}</Text>
                  <Text style={[tipo.texto, estilos.ayuda]}>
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
          {barra}
          <ScrollView
            style={estilos.flex}
            contentInsetAdjustmentBehavior="never"
            contentContainerStyle={[estilos.vacioScroll, { paddingBottom: aireMenu + 24 }]}
            showsVerticalScrollIndicator={false}
          >
            <CartelEntrada visible={recorrido.asentado}>
            <View style={estilos.vidrio}>
              {errorCarga ? <Aviso tono="alerta" texto={errorCarga} /> : null}
              <Text style={[tipo.cartel, estilos.vacioTitulo]}>Todavía no hay propiedades</Text>
              <Text style={[tipo.texto, estilos.vacioDetalle]}>
                Cargá una compra o una venta para seguir cuotas, impuestos y si la cuenta está al día.
              </Text>
              <Pressable
                accessibilityRole="button"
                onPress={agregar}
                style={({ pressed }) => [estilos.boton, estilos.botonAmbar, pressed && estilos.presionada]}
              >
                <Text style={[tipo.boton, estilos.botonTextoAmbar]}>Agregar propiedad</Text>
              </Pressable>
            </View>
            </CartelEntrada>
          </ScrollView>
        </View>
      )}

      {hayPropiedades ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Agregar propiedad"
          onPress={agregar}
          style={[estilos.flotante, { bottom: aireMenu + 16 }]}
        >
          <Ionicons name="add" size={30} color={formulario.blanco} />
        </Pressable>
      ) : null}
    </View>
  );
}

function CartelEntrada({ visible, children }: { visible: boolean; children: ReactNode }) {
  const opacidad = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!visible) {
      opacidad.setValue(0);
      return;
    }
    const entrada = Animated.timing(opacidad, {
      toValue: 1,
      duration: 220,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    });
    entrada.start();
    return () => entrada.stop();
  }, [opacidad, visible]);

  return (
    <Animated.View style={{ opacity: opacidad }} pointerEvents={visible ? "auto" : "none"}>
      {children}
    </Animated.View>
  );
}

function BarraInicio({ paddingSuperior, onBloquear }: { paddingSuperior: number; onBloquear: () => void }) {
  return (
    <View style={[estilos.barra, { paddingTop: paddingSuperior }]}>
      <View style={estilos.saludoBloque}>
        <Text style={[tipo.tituloPantalla, estilos.saludo]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.4}>
          {saludo()}
        </Text>
        <Text style={[tipo.texto, estilos.bajada]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>
          Estado de tus cuentas
        </Text>
      </View>
      <Pressable
        onPress={onBloquear}
        hitSlop={10}
        accessibilityRole="button"
        accessibilityLabel="Bloquear"
        style={estilos.icono}
      >
        <Ionicons name="lock-closed-outline" size={22} color={formulario.blanco} />
      </Pressable>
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
      <Text style={[tipo.numero, estilos.contadorValor, { color: tono.texto }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>
        {valor}
      </Text>
      <Text style={[tipo.semi, estilos.contadorEtiqueta]} numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.7}>
        {etiqueta}
      </Text>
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
      <Text style={[tipo.negrita, estilos.moneda]}>{moneda}</Text>
      <View style={estilos.par}>
        <View style={estilos.metrica}>
          <Text style={[tipo.semi, estilos.metricaEtiqueta]}>A pagar</Text>
          <Text style={[tipo.numero, estilos.metricaValor]}>{aPagar}</Text>
        </View>
        <View style={[estilos.metrica, estilos.metricaCobrar]}>
          <Text style={[tipo.semi, estilos.metricaEtiqueta, estilos.cobrar]}>A cobrar</Text>
          <Text style={[tipo.numero, estilos.metricaValor, estilos.cobrar]}>{aCobrar}</Text>
        </View>
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  base: {
    flex: 1,
    backgroundColor: "transparent",
  },
  scrim: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    height: 280,
  },
  flex: { flex: 1 },
  fotoRecorte: {
    minHeight: ALTO_CON_PROPIEDADES,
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
  },
  saludo: {
    color: formulario.blanco,
    width: "100%",
  },
  bajada: {
    marginTop: 8,
    color: "rgba(255,255,255,0.88)",
    fontSize: 15,
    lineHeight: 20,
    width: "100%",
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
    lineHeight: 26,
    width: "100%",
    textAlign: "center",
  },
  contadorEtiqueta: {
    fontSize: 11,
    lineHeight: 14,
    color: formulario.texto,
    textAlign: "center",
    width: "100%",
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
  cartelTitulo: {
    color: formulario.texto,
  },
  tituloTarjeta: {
    color: formulario.texto,
    flexShrink: 1,
  },
  mes: {
    color: formulario.verde,
    fontSize: 13,
    lineHeight: 18,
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
    fontSize: 12,
    lineHeight: 16,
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
    lineHeight: 16,
  },
  metricaValor: {
    color: formulario.texto,
    fontSize: 14,
    lineHeight: 18,
  },
  cobrar: {
    color: formulario.verde,
  },
  proximoPropiedad: {
    color: formulario.texto,
    fontSize: 15,
    lineHeight: 20,
  },
  proximoMonto: {
    color: formulario.texto,
    fontSize: 22,
    lineHeight: 28,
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
    color: "#FFFFFF",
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
  },
  botonAmbar: {
    backgroundColor: "#F2B35D",
  },
  botonTextoAmbar: {
    color: "#2B211C",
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
