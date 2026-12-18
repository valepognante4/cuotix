import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AccessibilityInfo, Animated, Easing, Image, PixelRatio, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect } from "@react-navigation/native";
import type { CompositeScreenProps } from "@react-navigation/native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { alquilerDe } from "../domain/alquileres";
import { ordenarPropiedades, type ResumenPropiedad } from "../domain/estadoCuenta";
import { ETIQUETA_ESTADO_CUENTA, formatoFecha, formatoMoneda } from "../domain/format";
import { useDatos } from "../context/DatosContext";
import { useCartera } from "../hooks/useCartera";
import { PantallaBase } from "../components/PantallaBase";
import { EtiquetaEstado, EtiquetaOperacion, FiltroOperacion, ICONO_OPERACION } from "../components/Operacion";
import { uriDeFoto } from "../storage/fotos";
import { ALTO_MENU } from "../ui/recorrido";
import { composicion, tipo } from "../theme/tema";
import { ESTADOS_CUENTA, type EstadoCuenta, type Propiedad, type TipoOperacion } from "../types/models";
import type { PropiedadesStackParamList, RootStackParamList } from "../navigation/types";

const AMBAR = "#F2B35D";
const TINTA_BOTON = "#2B211C";
const SEPARACION = 6;
const TOAST_MS = 4000;

type Props = CompositeScreenProps<
  NativeStackScreenProps<PropiedadesStackParamList, "Lista">,
  NativeStackScreenProps<RootStackParamList>
>;
type Filtro = "todas" | EstadoCuenta;

const VENTANAS: { id: Filtro; etiqueta: string }[] = [
  { id: "todas", etiqueta: "Todas" },
  ...ESTADOS_CUENTA.map((estado) => ({ id: estado, etiqueta: ETIQUETA_ESTADO_CUENTA[estado] })),
];

export function PropiedadesScreen({ navigation, route }: Props) {
  const { datos, deshacerBaja, confirmarBajaPendiente } = useDatos();
  const cartera = useCartera();
  const insets = useSafeAreaInsets();
  const [filtro, setFiltro] = useState<Filtro>(route.params?.filtro ?? "todas");
  const [operacion, setOperacion] = useState<TipoOperacion | null>(null);
  const [toast, setToast] = useState(false);
  const [deshaciendo, setDeshaciendo] = useState(false);
  const [reducir, setReducir] = useState(false);
  const [definido, setDefinido] = useState(false);
  const entradaPanel = useRef(new Animated.Value(0)).current;
  const toastOpacidad = useRef(new Animated.Value(0)).current;
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const desplazar = useMemo(
    () => entradaPanel.interpolate({ inputRange: [0, 1], outputRange: [340, 0] }),
    [entradaPanel],
  );

  const cerrarToast = useCallback((confirmar = true) => {
    if (toastTimer.current) {
      clearTimeout(toastTimer.current);
      toastTimer.current = null;
    }
    setToast(false);
    toastOpacidad.setValue(0);
    if (confirmar) confirmarBajaPendiente();
  }, [confirmarBajaPendiente, toastOpacidad]);

  const mostrarToast = useCallback(() => {
    if (toastTimer.current) clearTimeout(toastTimer.current);
    setToast(true);
    if (reducir) toastOpacidad.setValue(1);
    else {
      toastOpacidad.setValue(0);
      Animated.timing(toastOpacidad, { toValue: 1, duration: 220, useNativeDriver: true }).start();
    }
    toastTimer.current = setTimeout(() => cerrarToast(true), TOAST_MS);
  }, [cerrarToast, reducir, toastOpacidad]);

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
    const suscripcion = AccessibilityInfo.addEventListener("reduceMotionChanged", (valor) => {
      setReducir(valor);
    });
    return () => {
      vigente = false;
      suscripcion.remove();
    };
  }, []);

  useEffect(() => {
    if (!definido) return;
    if (reducir) {
      entradaPanel.setValue(1);
      return;
    }
    const animacion = Animated.timing(entradaPanel, {
      toValue: 1,
      duration: 460,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    });
    animacion.start();
    return () => animacion.stop();
  }, [definido, entradaPanel, reducir]);

  useFocusEffect(
    useCallback(() => {
      setFiltro(route.params?.filtro ?? "todas");
      return () => {
        if (toastTimer.current) {
          clearTimeout(toastTimer.current);
          toastTimer.current = null;
          confirmarBajaPendiente();
          setToast(false);
          toastOpacidad.setValue(0);
        }
      };
    }, [confirmarBajaPendiente, route.params?.filtro, toastOpacidad]),
  );

  useEffect(() => {
    if (!route.params?.aviso) return;
    navigation.setParams({ aviso: undefined });
    mostrarToast();
  }, [mostrarToast, navigation, route.params?.aviso]);

  function aplicarFiltro(siguiente: Filtro) {
    setFiltro(siguiente);
    navigation.setParams({ filtro: siguiente === "todas" ? undefined : siguiente });
  }

  function agregar() {
    navigation.navigate("PropiedadForm", {});
  }

  async function onDeshacer() {
    if (deshaciendo) return;
    setDeshaciendo(true);
    try {
      if (toastTimer.current) {
        clearTimeout(toastTimer.current);
        toastTimer.current = null;
      }
      const ok = await deshacerBaja();
      setToast(false);
      toastOpacidad.setValue(0);
      if (!ok) confirmarBajaPendiente();
    } finally {
      setDeshaciendo(false);
    }
  }

  const tipos = useMemo(() => {
    const mapa = new Map(datos.propiedades.map((p) => [p.id, new Set([p.tipoOperacion])]));
    for (const contrato of datos.contratos) mapa.get(contrato.propiedadId)?.add(contrato.tipo);
    return mapa;
  }, [datos.propiedades, datos.contratos]);
  const porTipo = datos.propiedades.filter((p) => !operacion || tipos.get(p.id)?.has(operacion));
  const ordenadas = ordenarPropiedades(porTipo, cartera.porId).filter((propiedad) => {
    if (filtro === "todas") return true;
    return cartera.porId[propiedad.id]?.estado === filtro;
  });

  const conteos: Record<Filtro, number> = {
    todas: porTipo.length,
    al_dia: 0,
    por_vencer: 0,
    atrasado: 0,
  };
  for (const propiedad of porTipo) {
    const estado = cartera.porId[propiedad.id]?.estado;
    if (estado) conteos[estado] += 1;
  }

  const hayPropiedades = datos.propiedades.length > 0;
  const sinResultados = hayPropiedades && ordenadas.length === 0;
  const aireMenu = insets.bottom + ALTO_MENU;
  const cantidad = porTipo.length === 1 ? "1 propiedad" : `${porTipo.length} propiedades`;

  return (
    <PantallaBase sobrePestanas velo scroll={false} contenidoStyle={estilos.lienzo}>
      <View style={estilos.marco}>
        <View style={[estilos.cabeza, { paddingTop: insets.top + composicion.tituloBajoArea }]}>
          <Text style={[tipo.tituloPantalla, estilos.titulo]} adjustsFontSizeToFit minimumFontScale={0.35} numberOfLines={1}>
            Propiedades
          </Text>
          <Text style={[tipo.semi, estilos.cantidad]}>{cantidad}</Text>
          <Text style={[tipo.semi, estilos.filtroTitulo]}>Estado</Text>
          <Ventanas filtro={filtro} conteos={conteos} reducir={reducir || !definido} onElegir={aplicarFiltro} />
          {hayPropiedades ? (
            <>
              <Text style={[tipo.semi, estilos.filtroTituloTipo]}>Tipo</Text>
              <FiltroOperacion valor={operacion} onChange={setOperacion} />
            </>
          ) : null}
        </View>

        <View style={estilos.hueco}>
          <Animated.View
            style={[
              estilos.panel,
              hayPropiedades ? estilos.panelCrece : estilos.panelCorto,
              { marginBottom: aireMenu, transform: [{ translateY: desplazar }] },
            ]}
          >
            {!hayPropiedades ? (
              <View style={estilos.vacio}>
                <View style={estilos.vacioFila}>
                  <Llave animar={definido && !reducir} />
                  <View style={estilos.vacioTextos}>
                    <Text style={[tipo.cartel, estilos.vacioTitulo]}>Sin propiedades</Text>
                    <Text style={[tipo.texto, estilos.vacioTexto]}>Cargá una compra, una venta o un alquiler.</Text>
                  </View>
                </View>
                <Pressable
                  accessibilityRole="button"
                  onPress={agregar}
                  style={({ pressed }) => [estilos.boton, pressed && estilos.botonPresionado]}
                >
                  <Text style={[tipo.boton, estilos.botonTexto]}>Agregar propiedad</Text>
                </Pressable>
              </View>
            ) : sinResultados ? (
              <View style={estilos.filtroVacioCaja}>
                <Text style={[tipo.semi, estilos.filtroVacio]}>No hay propiedades en este filtro</Text>
              </View>
            ) : (
              <ScrollView
                key={`${filtro}-${operacion}`}
                style={estilos.flex}
                showsVerticalScrollIndicator={false}
                contentContainerStyle={estilos.lista}
              >
                {ordenadas.map((propiedad, indice) => {
                  const contrato = alquilerDe(datos, propiedad);
                  return (
                  <TarjetaPropiedad
                    key={propiedad.id}
                    propiedad={propiedad}
                    operaciones={Array.from(tipos.get(propiedad.id) ?? [])}
                    resumen={cartera.porId[propiedad.id]}
                    inquilino={contrato ? datos.personas.find((p) => p.id === contrato.personaId)?.nombre : undefined}
                    alquiler={contrato}
                    indice={indice}
                    reducir={reducir}
                    preparado={definido}
                    onPress={() => navigation.navigate("PropiedadDetalle", { id: propiedad.id })}
                  />
                  );
                })}
              </ScrollView>
            )}

            {hayPropiedades ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Agregar propiedad"
                onPress={agregar}
                style={({ pressed }) => [estilos.flotante, pressed && estilos.botonPresionado]}
              >
                <Ionicons name="add" size={30} color={TINTA_BOTON} />
              </Pressable>
            ) : null}
          </Animated.View>
        </View>

        {toast ? (
          <Animated.View
            pointerEvents="box-none"
            style={[estilos.toastCapa, { bottom: aireMenu + 88, opacity: toastOpacidad }]}
          >
            <View style={estilos.toast}>
              <Ionicons name="trash-outline" size={18} color={AMBAR} />
              <Text style={[tipo.semi, estilos.toastTexto]} numberOfLines={1}>Propiedad eliminada</Text>
              <Pressable accessibilityRole="button" disabled={deshaciendo} onPress={() => void onDeshacer()} hitSlop={8}>
                <Text style={[tipo.boton, estilos.toastAccion]}>{deshaciendo ? "…" : "Deshacer"}</Text>
              </Pressable>
            </View>
          </Animated.View>
        ) : null}
      </View>
    </PantallaBase>
  );
}

function Ventanas({
  filtro,
  conteos,
  reducir,
  onElegir,
}: {
  filtro: Filtro;
  conteos: Record<Filtro, number>;
  reducir: boolean;
  onElegir: (siguiente: Filtro) => void;
}) {
  const [ancho, setAncho] = useState(0);
  const puesto = useRef(false);
  const anchoPrevio = useRef(0);
  const x = useRef(new Animated.Value(0)).current;
  const indice = Math.max(0, VENTANAS.findIndex((ventana) => ventana.id === filtro));
  const celda = ancho > 0 ? (ancho - SEPARACION * (VENTANAS.length - 1)) / VENTANAS.length : 0;
  const escalaLetra = PixelRatio.getFontScale();
  const altoVentana = Math.max(74, Math.ceil(16 + 26 * escalaLetra + 2 + 26 * escalaLetra));

  useEffect(() => {
    if (celda <= 0) return;
    const destino = indice * (celda + SEPARACION);
    const reacomodo = anchoPrevio.current !== 0 && anchoPrevio.current !== ancho;
    anchoPrevio.current = ancho;
    if (reducir || !puesto.current || reacomodo) {
      x.setValue(destino);
      puesto.current = true;
      return;
    }
    const animacion = Animated.timing(x, {
      toValue: destino,
      duration: 320,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    });
    animacion.start();
    return () => animacion.stop();
  }, [ancho, celda, indice, reducir, x]);

  return (
    <View
      collapsable={false}
      style={estilos.ventanas}
      onLayout={(evento) => setAncho(evento.nativeEvent.layout.width)}
    >
      <View pointerEvents="none" style={estilos.filaVentanas}>
        {VENTANAS.map((ventana) => (
          <View key={ventana.id} style={[estilos.marcoVentana, { minHeight: altoVentana }]} />
        ))}
      </View>
      {celda > 0 ? (
        <Animated.View pointerEvents="none" style={[estilos.encendido, { width: celda, transform: [{ translateX: x }] }]}>
          <View style={estilos.halo} />
          <View style={estilos.encendidoColor} />
        </Animated.View>
      ) : null}
      <View style={estilos.filaToque}>
        {VENTANAS.map((ventana) => {
          const activo = filtro === ventana.id;
          return (
            <Pressable
              key={ventana.id}
              accessibilityRole="button"
              accessibilityState={{ selected: activo }}
              accessibilityLabel={`${ventana.etiqueta}, ${conteos[ventana.id]}`}
              onPress={() => onElegir(ventana.id)}
              style={estilos.toque}
            >
              <Text
                style={[tipo.numero, estilos.numero, activo && estilos.textoActivo]}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.5}
              >
                {conteos[ventana.id]}
              </Text>
              <Text
                style={[tipo.filtro, estilos.nombre, activo && estilos.textoActivo]}
                numberOfLines={2}
                adjustsFontSizeToFit
                minimumFontScale={0.45}
              >
                {ventana.etiqueta}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

function Llave({ animar }: { animar: boolean }) {
  const giro = useRef(new Animated.Value(0)).current;
  const rotacion = useMemo(
    () => giro.interpolate({ inputRange: [-1, 0, 1], outputRange: ["-8deg", "0deg", "10deg"] }),
    [giro],
  );

  useEffect(() => {
    if (!animar) {
      giro.setValue(0);
      return;
    }
    const animacion = Animated.sequence([
      Animated.timing(giro, { toValue: 1, duration: 160, easing: Easing.out(Easing.quad), useNativeDriver: true }),
      Animated.timing(giro, { toValue: -0.7, duration: 210, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
      Animated.timing(giro, { toValue: 0.28, duration: 170, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
      Animated.timing(giro, { toValue: 0, duration: 190, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
    ]);
    const reloj = setTimeout(() => animacion.start(), 200);
    return () => {
      clearTimeout(reloj);
      animacion.stop();
    };
  }, [animar, giro]);

  return (
    <Animated.View style={{ transform: [{ rotate: rotacion }] }}>
      <View style={estilos.brillo}>
        <View style={estilos.brilloNucleo}>
          <Ionicons name="key" size={24} color={AMBAR} />
        </View>
      </View>
    </Animated.View>
  );
}

function TarjetaPropiedad({
  propiedad,
  operaciones,
  resumen,
  inquilino,
  alquiler,
  indice,
  reducir,
  preparado,
  onPress,
}: {
  propiedad: Propiedad;
  operaciones: TipoOperacion[];
  resumen?: ResumenPropiedad;
  inquilino?: string;
  alquiler?: ReturnType<typeof alquilerDe>;
  indice: number;
  reducir: boolean;
  preparado: boolean;
  onPress: () => void;
}) {
  const uri = uriDeFoto(propiedad.foto);
  const totales = resumen?.cuotasTotales ?? 0;
  const pagadas = resumen?.cuotasPagadas ?? 0;
  const avance = totales > 0 ? Math.min(100, Math.round((pagadas / totales) * 100)) : 0;
  const mostrarAlquiler = propiedad.tipoOperacion === "alquiler";
  const proxima = resumen?.proxima;
  const opacidad = useRef(new Animated.Value(0)).current;
  const subida = useRef(new Animated.Value(16)).current;
  const icono = ICONO_OPERACION[propiedad.tipoOperacion];

  useEffect(() => {
    if (!preparado) return;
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
  }, [indice, opacidad, preparado, reducir, subida]);

  return (
    <Animated.View style={{ opacity: opacidad, transform: [{ translateY: subida }] }}>
      <Pressable
        accessibilityRole="button"
        onPress={onPress}
        style={({ pressed }) => [estilos.tarjeta, pressed && estilos.hundida]}
      >
        <View style={estilos.iconoCaja}>
          {uri ? (
            <Image source={{ uri }} resizeMode="cover" style={estilos.miniFoto} />
          ) : (
            <Ionicons name={icono} size={22} color={AMBAR} />
          )}
        </View>
        <View style={estilos.cuerpo}>
          <Text style={[tipo.semi, estilos.tarjetaTitulo]} numberOfLines={1}>{propiedad.titulo}</Text>
          <Text style={[tipo.texto, estilos.direccion]} numberOfLines={1}>{propiedad.direccion || "Sin dirección"}</Text>
          <View style={estilos.operaciones}>
            {operaciones.map((valor) => <EtiquetaOperacion key={valor} operacion={valor} />)}
            {resumen ? <EtiquetaEstado estado={resumen.estado} /> : null}
          </View>
          {mostrarAlquiler && alquiler ? (
            <Text style={[tipo.texto, estilos.meta]} numberOfLines={2}>
              {inquilino ? `${inquilino} · ` : ""}
              {formatoMoneda(alquiler.montoMensual, alquiler.moneda)}/mes
              {proxima ? ` · ${formatoFecha(proxima.fechaVencimiento)}` : ""}
            </Text>
          ) : (
            <View style={estilos.progresoFila}>
              <View style={estilos.barra}>
                <View style={[estilos.barraRelleno, { width: `${avance}%` }]} />
              </View>
              <Text style={[tipo.semi, estilos.cuotas]}>
                {totales > 0 ? `${pagadas}/${totales}` : "Sin cuotas"}
              </Text>
            </View>
          )}
        </View>
        <Ionicons name="chevron-forward" size={18} color="rgba(255,255,255,0.45)" />
      </Pressable>
    </Animated.View>
  );
}

const estilos = StyleSheet.create({
  operaciones: { flexDirection: "row", flexWrap: "wrap", gap: 5 },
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
  cabeza: {
    paddingHorizontal: composicion.margen,
    flexShrink: 0,
  },
  titulo: {
    color: "#FFFFFF",
    width: "100%",
  },
  cantidad: {
    marginTop: composicion.antesDelContenido,
    marginBottom: 10,
    color: "rgba(255,255,255,0.78)",
    fontSize: 16,
    lineHeight: 22,
  },
  filtroTitulo: {
    color: AMBAR,
    fontSize: 12,
    lineHeight: 16,
    letterSpacing: 0.4,
    textTransform: "uppercase",
    marginBottom: 8,
  },
  filtroTituloTipo: {
    color: AMBAR,
    fontSize: 12,
    lineHeight: 16,
    letterSpacing: 0.4,
    textTransform: "uppercase",
    marginTop: 14,
    marginBottom: 8,
  },
  ventanas: {
    position: "relative",
  },
  filaVentanas: {
    flexDirection: "row",
    gap: SEPARACION,
  },
  marcoVentana: {
    flex: 1,
    minWidth: 0,
    minHeight: 74,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.28)",
    backgroundColor: "rgba(18,22,26,0.42)",
  },
  encendido: {
    position: "absolute",
    top: 0,
    bottom: 0,
    left: 0,
  },
  halo: {
    position: "absolute",
    top: -4,
    right: -3,
    bottom: -4,
    left: -3,
    borderRadius: 22,
    backgroundColor: "rgba(242,179,93,0.38)",
  },
  encendidoColor: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    borderRadius: 18,
    backgroundColor: AMBAR,
  },
  filaToque: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    flexDirection: "row",
    gap: SEPARACION,
  },
  toque: {
    flex: 1,
    minWidth: 0,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 3,
    paddingVertical: 8,
    gap: 2,
  },
  numero: {
    color: "#FFFFFF",
    fontSize: 22,
    lineHeight: 26,
    textAlign: "center",
    width: "100%",
  },
  nombre: {
    color: "rgba(255,255,255,0.88)",
    fontSize: 11,
    lineHeight: 13,
    textAlign: "center",
    width: "100%",
  },
  textoActivo: {
    color: TINTA_BOTON,
  },
  hueco: {
    flex: 1,
    minHeight: 0,
    justifyContent: "flex-end",
  },
  panel: {
    backgroundColor: "rgba(16,18,20,0.92)",
    borderTopLeftRadius: 32,
    borderTopRightRadius: 32,
    borderTopWidth: 1,
    borderColor: "rgba(255,255,255,0.18)",
  },
  panelCrece: {
    flex: 1,
    minHeight: 0,
    overflow: "hidden",
  },
  panelCorto: {
    flexShrink: 1,
    maxHeight: "100%",
  },
  vacio: {
    paddingHorizontal: composicion.margen,
    paddingTop: 20,
    paddingBottom: 18,
    gap: 16,
  },
  vacioFila: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
  },
  vacioTextos: {
    flex: 1,
    minWidth: 0,
    gap: 4,
  },
  brillo: {
    width: 58,
    height: 58,
    borderRadius: 29,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(242,179,93,0.16)",
  },
  brilloNucleo: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(242,179,93,0.28)",
    shadowColor: AMBAR,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.8,
    shadowRadius: 12,
    elevation: 6,
  },
  vacioTitulo: {
    color: "#FFFFFF",
  },
  vacioTexto: {
    color: "rgba(255,255,255,0.86)",
    fontSize: 14,
    lineHeight: 20,
  },
  boton: {
    minHeight: 52,
    borderRadius: 16,
    backgroundColor: AMBAR,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 16,
  },
  botonTexto: {
    color: TINTA_BOTON,
  },
  botonPresionado: {
    opacity: 0.88,
  },
  filtroVacioCaja: {
    flex: 1,
    justifyContent: "center",
    paddingHorizontal: 24,
    paddingVertical: 28,
  },
  filtroVacio: {
    color: "#FFFFFF",
    fontSize: 16,
    lineHeight: 22,
    textAlign: "center",
  },
  lista: {
    paddingHorizontal: composicion.margen,
    paddingTop: 16,
    paddingBottom: 100,
    gap: 10,
  },
  tarjeta: {
    borderRadius: 24,
    overflow: "hidden",
    backgroundColor: "rgba(255,255,255,0.08)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.28)",
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 12,
    paddingHorizontal: 12,
  },
  hundida: {
    transform: [{ scale: 0.98 }],
  },
  iconoCaja: {
    width: 48,
    height: 48,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(242,179,93,0.16)",
    overflow: "hidden",
  },
  miniFoto: {
    width: 48,
    height: 48,
  },
  cuerpo: {
    flex: 1,
    minWidth: 0,
    gap: 4,
  },
  tarjetaTitulo: {
    color: "#FFFFFF",
    fontSize: 16,
    lineHeight: 20,
  },
  direccion: {
    color: "rgba(255,255,255,0.78)",
    fontSize: 13,
    lineHeight: 18,
  },
  meta: {
    color: "rgba(255,255,255,0.86)",
    fontSize: 13,
    lineHeight: 18,
  },
  progresoFila: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginTop: 2,
  },
  barra: {
    flex: 1,
    height: 5,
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
    fontSize: 12,
    lineHeight: 16,
  },
  flotante: {
    position: "absolute",
    right: 16,
    bottom: 16,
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
    zIndex: 5,
  },
  toastCapa: {
    position: "absolute",
    left: 16,
    right: 16,
    zIndex: 30,
  },
  toast: {
    minHeight: 52,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.28)",
    backgroundColor: "rgba(16,18,20,0.94)",
    paddingHorizontal: 14,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  toastTexto: {
    flex: 1,
    color: "#FFFFFF",
    fontSize: 14,
    lineHeight: 18,
  },
  toastAccion: {
    color: AMBAR,
    fontSize: 14,
  },
});
