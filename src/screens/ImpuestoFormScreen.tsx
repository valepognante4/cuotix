import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  AccessibilityInfo,
  Alert,
  Animated,
  Easing,
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type TextInputInstance,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import DateTimePicker from "@react-native-community/datetimepicker";
import { LinearGradient } from "expo-linear-gradient";
import { StatusBar } from "expo-status-bar";
import { SafeAreaView } from "react-native-safe-area-context";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import {
  ETIQUETA_FRECUENCIA,
  esRecurrente,
  frecuenciaAlAbrirFormulario,
  frecuenciasVisiblesEnFormulario,
  type AlcanceMonto,
} from "../domain/impuestosRecurrentes";
import { fechaCortaAISO, fechaISOaCorta, montoACampo, parseMonto, textoPlazo } from "../domain/format";
import { LIMITE_MONTO } from "../domain/entradaNumerica";
import { CampoNumero } from "../components/CampoNumero";
import { errorFecha, errorTextoLibre, filtrarTextoLibreVisible, MAX_CONCEPTO } from "../domain/validaciones";
import { dateAISO, diaDeFechaISO, hoyISO, isoADate, sumarDias } from "../domain/fechas";
import { useDatos } from "../context/DatosContext";
import { uriDeFoto } from "../storage/fotos";
import { tipo } from "../theme/tema";
import { CONCEPTOS_IMPUESTO, MONEDAS, type FrecuenciaImpuesto, type Moneda } from "../types/models";
import type { RootStackParamList } from "../navigation/types";

type Props = NativeStackScreenProps<RootStackParamList, "ImpuestoForm">;
type ConceptoChip = (typeof CONCEPTOS_IMPUESTO)[number];

const AMBAR = "#F2B35D";
const TINTA = "#2B211C";
const living = require("../../assets/interior-living.jpg");
const CONOCIDOS = CONCEPTOS_IMPUESTO.filter((item) => item !== "Otro");
const MESES = [
  "enero",
  "febrero",
  "marzo",
  "abril",
  "mayo",
  "junio",
  "julio",
  "agosto",
  "septiembre",
  "octubre",
  "noviembre",
  "diciembre",
];

const ICONOS: Record<ConceptoChip, keyof typeof Ionicons.glyphMap> = {
  Municipal: "business-outline",
  "Inmobiliario / Rentas": "document-text-outline",
  Expensas: "people-outline",
  Otro: "create-outline",
};

function chipDe(concepto: string): ConceptoChip {
  return CONOCIDOS.find((item) => item === concepto) ?? "Otro";
}

function fechaEnPalabras(iso: string | null): string {
  if (!iso) return "Elegí una fecha";
  const [anio, mes, dia] = iso.split("-").map(Number);
  return `${dia} de ${MESES[mes - 1]} de ${anio}`;
}

function finDeMes(hoy: string): string {
  const [anio, mes] = hoy.split("-").map(Number);
  return dateAISO(new Date(anio, mes, 0));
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

export function ImpuestoFormScreen({ navigation, route }: Props) {
  const { datos, agregarImpuesto, actualizarImpuesto, eliminarImpuesto } = useDatos();
  const { propiedadId, impuestoId } = route.params;
  const propiedad = datos.propiedades.find((item) => item.id === propiedadId);
  const existente = impuestoId ? datos.impuestos.find((item) => item.id === impuestoId) : undefined;
  const [concepto, setConcepto] = useState(existente?.concepto ?? "Municipal");
  const [moneda, setMoneda] = useState<Moneda>(existente?.moneda ?? "ARS");
  const [monto, setMonto] = useState(existente ? montoACampo(existente.monto) : "");
  const [frecuencia, setFrecuencia] = useState<FrecuenciaImpuesto>(frecuenciaAlAbrirFormulario(existente));
  const [fecha, setFecha] = useState(existente ? fechaISOaCorta(existente.fechaVencimiento) : fechaISOaCorta(hoyISO()));
  const [errores, setErrores] = useState<{ concepto?: string; monto?: string; fecha?: string }>({});
  const [guardando, setGuardando] = useState(false);
  const [calendario, setCalendario] = useState(false);
  const conceptoRef = useRef<TextInputInstance>(null);
  const [avisoMonto, setAvisoMonto] = useState<string>();
  const [, setRevision] = useState(0);
  const { reducir, definido } = useMovimiento();
  const chip = chipDe(concepto);
  const iso = fechaCortaAISO(fecha);
  const foto = uriDeFoto(propiedad?.foto);
  const simboloMoneda = moneda === "USD" ? "US$" : "$";
  const recurrente = esRecurrente({ frecuencia });
  const frecuenciasUi = frecuenciasVisiblesEnFormulario(frecuencia);

  useEffect(() => {
    if (!existente) return;
    const siguientes: { concepto?: string; monto?: string; fecha?: string } = {};
    const errorConcepto = errorTextoLibre(existente.concepto, {
      obligatorio: true,
      maximo: MAX_CONCEPTO,
      etiqueta: "el concepto",
    });
    if (errorConcepto) siguientes.concepto = errorConcepto;
    if (!(existente.monto > 0)) siguientes.monto = "Ingresá un monto mayor a 0, con hasta 12 dígitos y 2 decimales.";
    if (Object.keys(siguientes).length) setErrores(siguientes);
  }, [existente]);

  async function persistir(alcanceMonto: AlcanceMonto = "solo") {
    const siguientes: { concepto?: string; monto?: string; fecha?: string } = {};
    const errorConcepto = errorTextoLibre(concepto, {
      obligatorio: true,
      maximo: MAX_CONCEPTO,
      etiqueta: "el concepto",
    });
    if (errorConcepto) siguientes.concepto = errorConcepto;
    const montoNumero = parseMonto(monto);
    if (montoNumero == null || montoNumero <= 0) {
      siguientes.monto = "Ingresá un monto mayor a 0, con hasta 12 dígitos y 2 decimales.";
    }
    const fechaISO = fechaCortaAISO(fecha);
    const errorFechaImpuesto = errorFecha(fecha);
    if (errorFechaImpuesto) siguientes.fecha = errorFechaImpuesto;
    if (Object.keys(siguientes).length > 0 || montoNumero == null || !fechaISO) {
      setErrores(siguientes);
      return;
    }
    setGuardando(true);
    try {
      const hoy = hoyISO();
      const entradaBase = {
        propiedadId,
        concepto: concepto.trim(),
        monto: montoNumero,
        moneda,
        fechaVencimiento: fechaISO,
        frecuencia,
        montoActualizadoEn: hoy,
      };
      if (existente) {
        const serieId = recurrente
          ? existente.serieId ?? existente.id
          : undefined;
        await actualizarImpuesto(
          {
            ...entradaBase,
            id: existente.id,
            ...(recurrente
              ? {
                  serieId,
                  diaVencimiento: existente.diaVencimiento ?? diaDeFechaISO(fechaISO),
                  estadoSerie: existente.estadoSerie ?? "activa",
                }
              : {}),
          },
          alcanceMonto,
        );
      } else {
        await agregarImpuesto({
          ...entradaBase,
          ...(recurrente
            ? {
                diaVencimiento: diaDeFechaISO(fechaISO),
                estadoSerie: "activa" as const,
              }
            : {}),
        });
      }
      navigation.goBack();
    } catch (error) {
      console.warn("[guardado] impuesto", error);
      Alert.alert("No se pudo guardar", "El impuesto quedó como estaba. Volvé a intentarlo.");
    } finally {
      setGuardando(false);
    }
  }

  function guardar() {
    const montoNumero = parseMonto(monto);
    const fechaISO = fechaCortaAISO(fecha);
    if (
      errorTextoLibre(concepto, { obligatorio: true, maximo: MAX_CONCEPTO, etiqueta: "el concepto" }) ||
      montoNumero == null ||
      montoNumero <= 0 ||
      !fechaISO
    ) {
      void persistir("solo");
      return;
    }
    if (
      existente &&
      esRecurrente(existente) &&
      (existente.monto !== montoNumero || existente.moneda !== moneda)
    ) {
      Alert.alert("Aplicar el monto", "¿A qué vencimientos querés aplicar este monto?", [
        { text: "Cancelar", style: "cancel" },
        { text: "Solo a este", onPress: () => void persistir("solo") },
        {
          text: "Este y los próximos",
          style: "default",
          onPress: () => void persistir("proximos"),
        },
      ]);
      return;
    }
    void persistir("solo");
  }

  function confirmarEliminar() {
    if (!existente) return;
    Alert.alert("Eliminar impuesto", "Si tenía un pago registrado, ese pago también se elimina.", [
      { text: "Cancelar", style: "cancel" },
      {
        text: "Eliminar",
        style: "destructive",
        onPress: () => {
          void eliminarImpuesto(existente.id).then(() => navigation.goBack());
        },
      },
    ]);
  }

  function elegirChip(valor: ConceptoChip) {
    setConcepto(valor === "Otro" ? "" : valor);
    setErrores((actual) => ({ ...actual, concepto: undefined }));
  }

  function elegirFechaISO(isoElegida: string) {
    setFecha(fechaISOaCorta(isoElegida));
    setErrores((actual) => ({ ...actual, fecha: undefined }));
  }

  if (!propiedad || (impuestoId && !existente)) {
    return (
      <View style={estilos.base}>
        <StatusBar style="light" />
        <Fondo foto={null} />
        <SafeAreaView style={estilos.flex} edges={["top", "left", "right"]}>
          <View style={estilos.contenido}>
            <Pressable onPress={() => navigation.goBack()} hitSlop={10} accessibilityRole="button" accessibilityLabel="Volver">
              <Ionicons name="chevron-back" size={26} color="#FFFFFF" />
            </Pressable>
            <View style={estilos.tarjeta}>
              <Text style={[tipo.cartel, estilos.blanco]}>No encontramos ese impuesto</Text>
              <Text style={[tipo.texto, estilos.suave]}>Volvé a la propiedad e intentá de nuevo.</Text>
            </View>
          </View>
        </SafeAreaView>
      </View>
    );
  }

  const hoy = hoyISO();

  return (
    <View style={estilos.base}>
      <StatusBar style="light" />
      <Fondo foto={foto} />
      <SafeAreaView style={estilos.flex} edges={["top", "left", "right"]}>
        <KeyboardAvoidingView style={estilos.flex} behavior={Platform.OS === "ios" ? "padding" : undefined}>
          <ScrollView
            style={estilos.flex}
            contentContainerStyle={estilos.contenido}
            keyboardShouldPersistTaps="handled"
            contentInsetAdjustmentBehavior="never"
            showsVerticalScrollIndicator={false}
          >
            <View>
              <View style={estilos.flecha}>
                <Pressable onPress={() => navigation.goBack()} hitSlop={10} accessibilityRole="button" accessibilityLabel="Volver">
                  <Ionicons name="chevron-back" size={26} color="#FFFFFF" />
                </Pressable>
              </View>
              <Text style={[tipo.titulo, estilos.titulo]} numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.7}>
                {existente ? "Editar impuesto" : "Nuevo impuesto"}
              </Text>
            </View>

            {existente?.pagado ? (
              <View style={estilos.aviso}>
                <Text style={[tipo.texto, estilos.avisoTexto]}>
                  Este impuesto ya está pago. Si fue un error, eliminá el pago desde el detalle de la propiedad.
                </Text>
              </View>
            ) : null}

            <Seccion indice={0} preparado={definido} reducir={reducir}>
              <View style={estilos.tarjeta}>
                <Text style={[tipo.semi, estilos.etiqueta]}>Concepto</Text>
                <View style={estilos.pildoras}>
                  {CONCEPTOS_IMPUESTO.map((valor) => {
                    const activo = chip === valor;
                    return (
                      <Pressable
                        key={valor}
                        accessibilityRole="button"
                        accessibilityState={{ selected: activo }}
                        onPress={() => elegirChip(valor)}
                        style={[estilos.pildora, activo && estilos.pildoraActiva]}
                      >
                        <Ionicons name={ICONOS[valor]} size={16} color={activo ? TINTA : AMBAR} />
                        <Text style={[tipo.semi, estilos.pildoraTexto, activo && estilos.pildoraTextoActivo]}>{valor}</Text>
                      </Pressable>
                    );
                  })}
                </View>
                {chip === "Otro" ? (
                  <TextInput
                    ref={conceptoRef}
                    value={concepto}
                    onChangeText={(valor) => {
                      const siguiente = filtrarTextoLibreVisible(valor, concepto, MAX_CONCEPTO);
                      if (siguiente !== valor) {
                        conceptoRef.current?.setNativeProps({ text: siguiente });
                        setRevision((actual) => actual + 1);
                      }
                      setConcepto(siguiente);
                      setErrores((actual) => ({
                        ...actual,
                        concepto: errorTextoLibre(siguiente, {
                          obligatorio: false,
                          maximo: MAX_CONCEPTO,
                          etiqueta: "el concepto",
                        }),
                      }));
                    }}
                    placeholder="Nombre del impuesto"
                    placeholderTextColor="rgba(255,255,255,0.45)"
                    cursorColor={AMBAR}
                    selectionColor={AMBAR}
                    autoCorrect={false}
                    maxLength={concepto.length <= MAX_CONCEPTO ? MAX_CONCEPTO : undefined}
                    style={[tipo.texto, estilos.input]}
                  />
                ) : null}
                {errores.concepto ? <Text style={[tipo.texto, estilos.error]}>{errores.concepto}</Text> : null}
              </View>
            </Seccion>

            <Seccion indice={1} preparado={definido} reducir={reducir}>
              <View style={estilos.tarjeta}>
                <Text style={[tipo.semi, estilos.etiqueta]}>Frecuencia</Text>
                <View style={estilos.pildoras}>
                  {frecuenciasUi.map((valor) => {
                    const activo = frecuencia === valor;
                    return (
                      <Pressable
                        key={valor}
                        accessibilityRole="button"
                        accessibilityState={{ selected: activo }}
                        onPress={() => setFrecuencia(valor)}
                        style={[estilos.pildora, activo && estilos.pildoraActiva]}
                      >
                        <Text style={[tipo.semi, estilos.pildoraTexto, activo && estilos.pildoraTextoActivo]}>
                          {ETIQUETA_FRECUENCIA[valor]}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
                <Text style={[tipo.texto, estilos.suave]}>
                  {frecuencia === "anual"
                    ? "Se repite una vez al año, el mismo día. Solo entra en el mes en que vence."
                    : frecuencia === "bimestral"
                      ? "Se repite cada dos meses. El día se conserva y, si el mes es más corto, usa el último día."
                      : recurrente
                        ? "Son los vencimientos mensuales de este impuesto. Se generan los próximos 12 meses; el día se repite y, si el mes es más corto, usa el último día."
                        : "Gasto único: no se repite todos los meses."}
                </Text>

                <Text style={[tipo.semi, estilos.etiqueta]}>Moneda</Text>
                <View style={estilos.pildoras}>
                  {MONEDAS.map((valor) => {
                    const activo = moneda === valor;
                    return (
                      <Pressable
                        key={valor}
                        accessibilityRole="button"
                        accessibilityState={{ selected: activo }}
                        onPress={() => setMoneda(valor)}
                        style={[estilos.pildora, activo && estilos.pildoraActiva]}
                      >
                        <Text style={[tipo.semi, estilos.pildoraTexto, activo && estilos.pildoraTextoActivo]}>{valor}</Text>
                      </Pressable>
                    );
                  })}
                </View>
                <Text style={[tipo.semi, estilos.etiqueta]}>Monto</Text>
                <View style={estilos.montoFila}>
                  <Text style={[tipo.semi, estilos.moneda]}>{simboloMoneda}</Text>
                  <CampoNumero
                    valor={monto}
                    onChange={(siguiente) => {
                      setMonto(siguiente);
                      const numero = parseMonto(siguiente);
                      setErrores((actual) => ({
                        ...actual,
                        monto:
                          siguiente.trim() && (numero == null || numero <= 0)
                            ? "Ingresá un monto mayor a 0, con hasta 12 dígitos y 2 decimales."
                            : undefined,
                      }));
                    }}
                    limite={LIMITE_MONTO}
                    onAviso={setAvisoMonto}
                    placeholder="0"
                    placeholderTextColor="rgba(255,255,255,0.35)"
                    selectTextOnFocus
                    cursorColor={AMBAR}
                    selectionColor={AMBAR}
                    style={[tipo.numero, estilos.montoInput]}
                  />
                </View>
                {avisoMonto ? <Text style={[tipo.texto, estilos.error]}>{avisoMonto}</Text> : null}
                {!avisoMonto && errores.monto ? <Text style={[tipo.texto, estilos.error]}>{errores.monto}</Text> : null}
              </View>
            </Seccion>

            <Seccion indice={2} preparado={definido} reducir={reducir}>
              <View style={estilos.tarjeta}>
                <Text style={[tipo.semi, estilos.etiqueta]}>
                  {recurrente ? "Primer vencimiento / día del mes" : "Vencimiento"}
                </Text>
                <View style={estilos.fechaCaja}>
                  <Text style={[tipo.cartel, estilos.fechaPalabras]}>{fechaEnPalabras(iso)}</Text>
                  {iso ? <Text style={[tipo.texto, estilos.suave]}>{textoPlazo(iso, hoy)}</Text> : null}
                </View>
                <View style={estilos.atajos}>
                  <Atajo titulo="Hoy" onPress={() => elegirFechaISO(hoy)} />
                  <Atajo titulo="En 7 días" onPress={() => elegirFechaISO(sumarDias(hoy, 7))} />
                  <Atajo titulo="Fin de mes" onPress={() => elegirFechaISO(finDeMes(hoy))} />
                  <Atajo titulo="Calendario" onPress={() => setCalendario(true)} />
                </View>
                {errores.fecha ? <Text style={[tipo.texto, estilos.error]}>{errores.fecha}</Text> : null}
                {calendario ? (
                  <DateTimePicker
                    value={iso ? isoADate(iso) : new Date()}
                    mode="date"
                    themeVariant="dark"
                    display={Platform.OS === "ios" ? "spinner" : "default"}
                    onChange={(evento, elegida) => {
                      if (evento.type === "dismissed" || !elegida) {
                        setCalendario(false);
                        return;
                      }
                      elegirFechaISO(dateAISO(elegida));
                      if (Platform.OS !== "ios") setCalendario(false);
                    }}
                  />
                ) : null}
                {calendario && Platform.OS === "ios" ? (
                  <Pressable onPress={() => setCalendario(false)}>
                    <Text style={[tipo.semi, estilos.link]}>Listo</Text>
                  </Pressable>
                ) : null}
              </View>
            </Seccion>

            {existente ? (
              <Pressable accessibilityRole="button" onPress={confirmarEliminar} style={estilos.eliminar}>
                <Text style={[tipo.boton, estilos.eliminarTexto]}>Eliminar impuesto</Text>
              </Pressable>
            ) : null}
          </ScrollView>

          {existente?.pagado ? null : (
            <SafeAreaView edges={["bottom"]} style={estilos.pie}>
              <Pressable
                accessibilityRole="button"
                disabled={guardando}
                onPress={guardar}
                style={({ pressed }) => [estilos.guardar, (pressed || guardando) && estilos.apagado]}
              >
                <Text style={[tipo.boton, estilos.guardarTexto]}>
                  {guardando ? "Guardando…" : existente ? "Guardar impuesto" : "Agregar impuesto"}
                </Text>
              </Pressable>
            </SafeAreaView>
          )}
        </KeyboardAvoidingView>
      </SafeAreaView>
    </View>
  );
}

function Atajo({ titulo, onPress }: { titulo: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={estilos.atajo}>
      <Text style={[tipo.semi, estilos.atajoTexto]}>{titulo}</Text>
    </Pressable>
  );
}

function Fondo({ foto }: { foto: string | null }) {
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <Image source={foto ? { uri: foto } : living} style={StyleSheet.absoluteFill} resizeMode="cover" accessible={false} />
      <LinearGradient
        colors={["rgba(8,10,12,0.78)", "rgba(8,10,12,0.72)", "rgba(8,10,12,0.88)"]}
        locations={[0, 0.4, 1]}
        style={StyleSheet.absoluteFill}
      />
    </View>
  );
}

function Seccion({
  indice,
  preparado,
  reducir,
  children,
}: {
  indice: number;
  preparado: boolean;
  reducir: boolean;
  children: ReactNode;
}) {
  const opacidad = useRef(new Animated.Value(0)).current;
  const subida = useRef(new Animated.Value(16)).current;
  const reducirRef = useRef(reducir);
  reducirRef.current = reducir;

  useEffect(() => {
    if (!preparado) return;
    if (reducirRef.current) {
      opacidad.setValue(1);
      subida.setValue(0);
      return;
    }
    const entrada = Animated.parallel([
      Animated.timing(opacidad, {
        toValue: 1,
        duration: 320,
        delay: indice * 80,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(subida, {
        toValue: 0,
        duration: 320,
        delay: indice * 80,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
    ]);
    entrada.start();
    return () => entrada.stop();
  }, [indice, opacidad, preparado, subida]);

  return <Animated.View style={{ opacity: opacidad, transform: [{ translateY: subida }] }}>{children}</Animated.View>;
}

const estilos = StyleSheet.create({
  base: { flex: 1, backgroundColor: "#101214" },
  flex: { flex: 1 },
  contenido: {
    paddingHorizontal: 20,
    paddingBottom: 24,
    gap: 14,
  },
  flecha: {
    height: 72,
    justifyContent: "flex-start",
  },
  titulo: {
    color: "#FFFFFF",
    width: "100%",
  },
  tarjeta: {
    backgroundColor: "rgba(16,18,20,0.62)",
    borderRadius: 24,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.28)",
    padding: 16,
    gap: 12,
  },
  blanco: { color: "#FFFFFF" },
  suave: { color: "rgba(255,255,255,0.78)", fontSize: 14, lineHeight: 20 },
  etiqueta: { color: "rgba(255,255,255,0.78)", fontSize: 13 },
  pildoras: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  pildora: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.28)",
    backgroundColor: "rgba(255,255,255,0.1)",
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  pildoraActiva: {
    backgroundColor: AMBAR,
    borderColor: AMBAR,
  },
  pildoraTexto: { color: "#FFFFFF", fontSize: 13, lineHeight: 18 },
  pildoraTextoActivo: { color: TINTA },
  input: {
    minHeight: 48,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.22)",
    backgroundColor: "rgba(255,255,255,0.1)",
    color: "#FFFFFF",
    paddingHorizontal: 14,
    fontSize: 16,
  },
  montoFila: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
  },
  moneda: {
    color: AMBAR,
    fontSize: 18,
  },
  montoInput: {
    minWidth: 140,
    flexGrow: 0,
    color: "#FFFFFF",
    fontSize: 36,
    lineHeight: 42,
    textAlign: "center",
    paddingVertical: 8,
  },
  fechaCaja: {
    borderRadius: 16,
    backgroundColor: "rgba(255,255,255,0.08)",
    padding: 14,
    gap: 4,
  },
  fechaPalabras: { color: "#FFFFFF" },
  atajos: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  atajo: {
    borderRadius: 999,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.28)",
    backgroundColor: "rgba(255,255,255,0.1)",
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  atajoTexto: { color: "#FFFFFF", fontSize: 13 },
  link: { color: AMBAR, fontSize: 14 },
  error: { color: "#F3C2BA", fontSize: 13 },
  aviso: {
    borderRadius: 16,
    backgroundColor: "rgba(242,179,93,0.88)",
    padding: 14,
  },
  avisoTexto: { color: TINTA, fontSize: 14, lineHeight: 20 },
  eliminar: {
    minHeight: 48,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#E5736A",
    alignItems: "center",
    justifyContent: "center",
  },
  eliminarTexto: { color: "#E5736A" },
  pie: {
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 12,
    backgroundColor: "rgba(16,18,20,0.92)",
  },
  guardar: {
    minHeight: 54,
    borderRadius: 16,
    backgroundColor: AMBAR,
    alignItems: "center",
    justifyContent: "center",
  },
  apagado: { opacity: 0.6 },
  guardarTexto: { color: TINTA, fontSize: 17, lineHeight: 22 },
});
