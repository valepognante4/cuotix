import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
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
import { useCotizacion } from "../context/CotizacionContext";
import { useDatos } from "../context/DatosContext";
import { useCartera } from "../hooks/useCartera";
import { sumarEnMoneda, textoEstadoCotizacion, totalesVista } from "../domain/cotizacion";
import { formatoFecha, formatoMoneda, redondearMoneda, tituloMes } from "../domain/format";
import {
  ordenarPropiedades,
  proximosVencimientos,
  resumenDelMes,
  saldoTotalRestante,
  type Obligacion,
} from "../domain/estadoCuenta";
import type { ResumenPropiedad } from "../domain/estadoCuenta";
import { SelectorTipoDolarSheet } from "../components/SelectorTipoDolarSheet";
import { Aviso } from "../components/piezas";
import { AvisosAjusteAlquiler } from "../components/AvisosAjusteAlquiler";
import { uriDeFoto } from "../storage/fotos";
import { composicion, tipo } from "../theme/tema";
import { ALTO_MENU, useRecorrido } from "../ui/recorrido";
import { MONEDAS, type EstadoCuenta, type Moneda, type Propiedad } from "../types/models";
import type { RootStackParamList, TabParamList } from "../navigation/types";

function formatoVista(monto: number, moneda: Moneda, aproximado: boolean): string {
  const texto = formatoMoneda(monto, moneda);
  return aproximado ? `≈ ${texto}` : texto;
}

function textoIncluye(convertidos: { monto: number; moneda: Moneda }[]): string | null {
  if (convertidos.length === 0) return null;
  return `Incluye ${convertidos.map((item) => formatoMoneda(item.monto, item.moneda)).join(" · ")} convertidos`;
}

function SelectorMoneda({
  valor,
  onChange,
  opciones = [...MONEDAS],
}: {
  valor: Moneda;
  onChange: (moneda: Moneda) => void;
  opciones?: Moneda[];
}) {
  return (
    <View style={estilos.selector}>
      {opciones.map((moneda) => {
        const activo = moneda === valor;
        return (
          <Pressable
            key={moneda}
            accessibilityRole="button"
            accessibilityState={{ selected: activo }}
            onPress={() => onChange(moneda)}
            style={[estilos.chip, activo && estilos.chipActivo]}
          >
            <Text style={[tipo.filtro, estilos.chipTexto, activo && estilos.chipTextoActivo]}>{moneda}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

type Props = CompositeScreenProps<
  BottomTabScreenProps<TabParamList, "Inicio">,
  NativeStackScreenProps<RootStackParamList>
>;

const AMBAR = "#F2B35D";
const ROJO = "#E5736A";
const TINTA = "#2B211C";
const TICKS = 28;
const VENTANA_DIAS = 30;

function saludo(ahora = new Date()): string {
  const hora = ahora.getHours();
  if (hora >= 6 && hora < 12) return "Buenos días";
  if (hora >= 12 && hora < 20) return "Buenas tardes";
  return "Buenas noches";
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

function avanceDias(dias: number): number {
  if (dias <= 0) return 1;
  return Math.max(0, Math.min(1, 1 - dias / VENTANA_DIAS));
}

/** Totales atrasados por moneda, sin mezclar ARS con USD ni a pagar con a cobrar. */
function totalesAtrasadosPorMoneda(atrasados: Obligacion[]) {
  const base: Record<"ingreso" | "egreso", Record<Moneda, number>> = {
    ingreso: { ARS: 0, USD: 0 },
    egreso: { ARS: 0, USD: 0 },
  };
  for (const item of atrasados) {
    base[item.sentido][item.moneda] = redondearMoneda(base[item.sentido][item.moneda] + item.monto);
  }
  const filas: { sentido: "ingreso" | "egreso"; moneda: Moneda; monto: number }[] = [];
  for (const sentido of ["egreso", "ingreso"] as const) {
    for (const moneda of MONEDAS) {
      const monto = base[sentido][moneda];
      if (monto > 0) filas.push({ sentido, moneda, monto });
    }
  }
  return filas;
}

export function ResumenScreen({ navigation }: Props) {
  const auth = useAuth();
  const recorrido = useRecorrido();
  const enfocado = useIsFocused();
  const insets = useSafeAreaInsets();
  const aireMenu = insets.bottom + ALTO_MENU;
  const { datos, errorCarga } = useDatos();
  const { cotizacion, ultimoError, prefs, setTipo } = useCotizacion();
  const cartera = useCartera();
  const { general } = cartera;
  const { reducir, definido } = useMovimiento();
  const ordenadas = ordenarPropiedades(datos.propiedades, cartera.porId);
  const mes = resumenDelMes(datos, cartera.hoy, cartera);
  const saldo = useMemo(() => saldoTotalRestante(cartera), [cartera]);
  const proximo = proximosVencimientos(datos, cartera.hoy, 1, cartera)[0];
  const variasAtrasadas = general.atrasadas > 1;
  const totalesAtrasados = useMemo(
    () => totalesAtrasadosPorMoneda(general.atrasados),
    [general.atrasados],
  );
  const hayPropiedades = datos.propiedades.length > 0;
  const preparado = definido && recorrido.asentado;
  const [monedaVista, setMonedaVista] = useState<Moneda>("ARS");
  const [selectorDolarAbierto, setSelectorDolarAbierto] = useState(false);
  const vistaMes = useMemo(() => totalesVista(mes, monedaVista, cotizacion), [mes, monedaVista, cotizacion]);
  const vistaSaldo = useMemo(
    () => totalesVista(saldo.porMoneda, monedaVista, cotizacion),
    [saldo.porMoneda, monedaVista, cotizacion],
  );
  const hayMes = mes.length > 0;
  const haySaldo = saldo.porMoneda.length > 0 || saldo.planIncompleto;
  const vistaVentas = useMemo(
    () =>
      sumarEnMoneda(
        mes.filter((linea) => linea.ventas > 0).map((linea) => ({ monto: linea.ventas, moneda: linea.moneda })),
        monedaVista,
        cotizacion,
      ),
    [mes, monedaVista, cotizacion],
  );
  const vistaAlquileres = useMemo(
    () =>
      sumarEnMoneda(
        mes.filter((linea) => linea.alquileres > 0).map((linea) => ({ monto: linea.alquileres, moneda: linea.moneda })),
        monedaVista,
        cotizacion,
      ),
    [mes, monedaVista, cotizacion],
  );
  const incluyeMes = textoIncluye([
    ...vistaMes.aPagar.convertidos,
    ...vistaVentas.convertidos,
    ...vistaAlquileres.convertidos,
  ]);
  const incluyeSaldo = textoIncluye([...vistaSaldo.aPagar.convertidos, ...vistaSaldo.aCobrar.convertidos]);
  const omitidosMes = [...vistaMes.aPagar.omitidos, ...vistaVentas.omitidos, ...vistaAlquileres.omitidos];
  const omitidosSaldo = [...vistaSaldo.aPagar.omitidos, ...vistaSaldo.aCobrar.omitidos];
  const huboErrorActualizacion = ultimoError != null;
  const estadoCotizacion = textoEstadoCotizacion(cotizacion, huboErrorActualizacion, prefs.tipo);
  const pieEstadoInicio =
    estadoCotizacion ??
    (hayMes || haySaldo
      ? `Sin cotización: montos en moneda original${
          omitidosMes.length > 0 || omitidosSaldo.length > 0
            ? ` · sin convertir ${[...omitidosMes, ...omitidosSaldo]
                .map((item) => formatoMoneda(item.monto, item.moneda))
                .filter((texto, indice, todos) => todos.indexOf(texto) === indice)
                .join(" · ")}`
            : ""
        }.`
      : null);

  function agregar() {
    navigation.navigate("PropiedadForm", {});
  }

  function irAPropiedades(filtro: EstadoCuenta) {
    recorrido.pedir(1, () => navigation.navigate("Propiedades", { screen: "Lista", params: { filtro } }));
  }

  const barra = (
    <BarraInicio paddingSuperior={insets.top + composicion.tituloBajoArea} onBloquear={auth.bloquear} />
  );

  return (
    <View style={estilos.base}>
      {enfocado ? <StatusBar style="light" /> : null}
      <LinearGradient
        pointerEvents="none"
        colors={["rgba(8,10,12,0.78)", "rgba(8,10,12,0.22)", "rgba(8,10,12,0.2)", "rgba(8,10,12,0.88)"]}
        locations={[0, 0.22, 0.58, 1]}
        style={StyleSheet.absoluteFill}
      />

      {hayPropiedades ? (
        <ScrollView
          contentInsetAdjustmentBehavior="never"
          contentContainerStyle={{ paddingBottom: aireMenu + 98 }}
          showsVerticalScrollIndicator={false}
        >
          <Seccion indice={0} preparado={preparado} reducir={reducir}>
            {barra}
          </Seccion>
          <View style={estilos.cuerpo}>
            {errorCarga ? <Aviso tono="alerta" texto={errorCarga} /> : null}
            <AvisosAjusteAlquiler
              datos={datos}
              hoy={cartera.hoy}
              onAbrir={(propiedadId) => navigation.navigate("PropiedadDetalle", { id: propiedadId })}
            />

            <Seccion indice={1} preparado={preparado} reducir={reducir}>
              <View style={estilos.tarjeta}>
                {variasAtrasadas ? (
                  <>
                    <Text style={[tipo.cartel, estilos.tituloTarjeta]}>Atrasadas</Text>
                    <View style={estilos.proximoFila}>
                      <View style={estilos.proximoDatos}>
                        <Text style={[tipo.semi, estilos.proximoPropiedad]}>
                          {general.atrasadas} propiedades atrasadas
                        </Text>
                        {totalesAtrasados.length === 0 ? (
                          <Text style={[tipo.texto, estilos.ayuda]}>Hay vencimientos impagos sin monto.</Text>
                        ) : (
                          totalesAtrasados.map((fila) => (
                            <View key={`${fila.sentido}-${fila.moneda}`} style={estilos.atrasadoFila}>
                              <Text style={[tipo.texto, estilos.ayuda]}>
                                {fila.sentido === "ingreso" ? "A cobrar" : "A pagar"} · {fila.moneda}
                              </Text>
                              <Text
                                style={[
                                  tipo.numero,
                                  estilos.proximoMonto,
                                  fila.sentido === "ingreso" && estilos.cobrar,
                                ]}
                              >
                                {formatoMoneda(fila.monto, fila.moneda)}
                              </Text>
                            </View>
                          ))
                        )}
                      </View>
                      <Aro
                        progreso={1}
                        color={ROJO}
                        etiqueta={String(general.atrasadas)}
                        detalle="atras."
                        reducir={reducir}
                        preparado={preparado}
                      />
                    </View>
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => irAPropiedades("atrasado")}
                      style={({ pressed }) => [estilos.boton, pressed && estilos.presionada]}
                    >
                      <Text style={[tipo.boton, estilos.botonTexto]}>Ver propiedades</Text>
                    </Pressable>
                  </>
                ) : (
                  <>
                    <Text style={[tipo.cartel, estilos.tituloTarjeta]}>Próximo vencimiento</Text>
                    {proximo ? (
                      <View style={estilos.proximoFila}>
                        <Pressable
                          accessibilityRole="button"
                          onPress={() => navigation.navigate("PropiedadDetalle", { id: proximo.propiedadId })}
                          style={estilos.proximoDatos}
                        >
                          <Text style={[tipo.semi, estilos.proximoPropiedad]} numberOfLines={2}>
                            {proximo.titulo}
                          </Text>
                          <Text style={[tipo.numero, estilos.proximoMonto]}>
                            {formatoMoneda(proximo.monto, proximo.moneda)}
                          </Text>
                          <Text style={[tipo.texto, estilos.ayuda]}>
                            {proximo.sentido === "ingreso" ? "A cobrar" : "A pagar"} ·{" "}
                            {formatoFecha(proximo.fechaVencimiento)}
                          </Text>
                        </Pressable>
                        <Aro
                          progreso={avanceDias(proximo.diasHastaVencimiento)}
                          color={proximo.diasHastaVencimiento < 0 ? ROJO : AMBAR}
                          etiqueta={
                            proximo.diasHastaVencimiento === 0
                              ? "Hoy"
                              : String(Math.abs(proximo.diasHastaVencimiento))
                          }
                          detalle={proximo.diasHastaVencimiento === 0 ? undefined : "días"}
                          reducir={reducir}
                          preparado={preparado}
                        />
                      </View>
                    ) : (
                      <Text style={[tipo.texto, estilos.ayuda]}>No hay vencimientos pendientes.</Text>
                    )}
                    <Pressable
                      accessibilityRole="button"
                      onPress={() =>
                        recorrido.pedir(1, () =>
                          navigation.navigate("Propiedades", {
                            screen: "Lista",
                            params: { filtro: undefined },
                          }),
                        )
                      }
                      style={({ pressed }) => [estilos.boton, pressed && estilos.presionada]}
                    >
                      <Text style={[tipo.boton, estilos.botonTexto]}>Ver propiedades</Text>
                    </Pressable>
                  </>
                )}
              </View>
            </Seccion>

            <Seccion indice={2} preparado={preparado} reducir={reducir}>
              <View style={estilos.contadores}>
                <Contador
                  etiqueta="Al día"
                  valor={general.alDia}
                  encendido={general.alDia > 0}
                  reducir={reducir}
                  preparado={preparado}
                  onPress={() => irAPropiedades("al_dia")}
                />
                <Contador
                  etiqueta="Por vencer"
                  valor={general.propiedadesPorVencer}
                  encendido={general.propiedadesPorVencer > 0}
                  reducir={reducir}
                  preparado={preparado}
                  onPress={() => irAPropiedades("por_vencer")}
                />
                <Contador
                  etiqueta="Atrasadas"
                  valor={general.atrasadas}
                  encendido={general.atrasadas > 0}
                  reducir={reducir}
                  preparado={preparado}
                  onPress={() => irAPropiedades("atrasado")}
                />
              </View>
            </Seccion>

            <Seccion indice={3} preparado={preparado} reducir={reducir}>
              <View style={estilos.tarjeta}>
                <View style={estilos.filaTitulo}>
                  <Text style={[tipo.cartel, estilos.tituloTarjeta]}>Resumen del mes</Text>
                  <Text style={[tipo.negrita, estilos.mes]}>{tituloMes(cartera.hoy)}</Text>
                </View>
                {!hayMes ? (
                  <Text style={[tipo.texto, estilos.ayuda]}>
                    Este mes no hay cuotas pendientes de pagar ni de cobrar.
                  </Text>
                ) : (
                  <>
                    <SelectorMoneda valor={monedaVista} onChange={setMonedaVista} />
                    <View style={estilos.par}>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel="Ver lo que hay que pagar"
                        onPress={() => navigation.navigate("ListaInicio", { sentido: "pagar", moneda: monedaVista })}
                        style={estilos.metrica}
                      >
                        <Text style={[tipo.semi, estilos.metricaEtiqueta]}>A pagar</Text>
                        <Text style={[tipo.numero, estilos.metricaValor]}>
                          {formatoVista(vistaMes.aPagar.total, monedaVista, vistaMes.aPagar.huboConversion)}
                        </Text>
                      </Pressable>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel="Ver lo que hay que cobrar por ventas"
                        onPress={() =>
                          navigation.navigate("ListaInicio", {
                            sentido: "cobrar",
                            moneda: monedaVista,
                            tipoCobro: "venta",
                          })
                        }
                        style={estilos.metrica}
                      >
                        <Text style={[tipo.semi, estilos.metricaEtiqueta]}>A cobrar por ventas</Text>
                        <Text style={[tipo.numero, estilos.metricaValor, estilos.cobrar]}>
                          {formatoVista(vistaVentas.total, monedaVista, vistaVentas.huboConversion)}
                        </Text>
                      </Pressable>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel="Ver lo que hay que cobrar por alquileres"
                        onPress={() =>
                          navigation.navigate("ListaInicio", {
                            sentido: "cobrar",
                            moneda: monedaVista,
                            tipoCobro: "alquiler",
                          })
                        }
                        style={estilos.metrica}
                      >
                        <Text style={[tipo.semi, estilos.metricaEtiqueta]}>A cobrar por alquileres</Text>
                        <Text style={[tipo.numero, estilos.metricaValor, estilos.cobrar]}>
                          {formatoVista(vistaAlquileres.total, monedaVista, vistaAlquileres.huboConversion)}
                        </Text>
                      </Pressable>
                    </View>
                    {incluyeMes ? <Text style={[tipo.texto, estilos.desglose]}>{incluyeMes}</Text> : null}
                    {pieEstadoInicio ? (
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel="Cambiar tipo de dólar"
                        onPress={() => setSelectorDolarAbierto(true)}
                      >
                        <Text
                          style={[
                            tipo.texto,
                            huboErrorActualizacion ? estilos.desgloseAviso : estilos.desglose,
                            estilos.desgloseTocable,
                          ]}
                        >
                          {pieEstadoInicio}
                        </Text>
                      </Pressable>
                    ) : null}
                  </>
                )}
              </View>
            </Seccion>

            {haySaldo ? (
              <Seccion indice={4} preparado={preparado} reducir={reducir}>
                <View style={estilos.tarjeta}>
                  <Text style={[tipo.cartel, estilos.tituloTarjeta]}>Saldo total restante</Text>
                  <SelectorMoneda valor={monedaVista} onChange={setMonedaVista} />
                  <View style={estilos.par}>
                    <View style={estilos.metrica}>
                      <Text style={[tipo.semi, estilos.metricaEtiqueta]}>A pagar</Text>
                      <Text style={[tipo.numero, estilos.metricaValor]}>
                        {formatoVista(vistaSaldo.aPagar.total, monedaVista, vistaSaldo.aPagar.huboConversion)}
                      </Text>
                    </View>
                    <View style={estilos.metricaColumna}>
                      <View style={estilos.metrica}>
                        <Text style={[tipo.semi, estilos.metricaEtiqueta]}>A cobrar</Text>
                        <Text style={[tipo.numero, estilos.metricaValor, estilos.cobrar]}>
                          {formatoVista(vistaSaldo.aCobrar.total, monedaVista, vistaSaldo.aCobrar.huboConversion)}
                        </Text>
                      </View>
                      {incluyeSaldo ? <Text style={[tipo.texto, estilos.desglose]}>{incluyeSaldo}</Text> : null}
                    </View>
                  </View>
                  {!hayMes && pieEstadoInicio ? (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Cambiar tipo de dólar"
                      onPress={() => setSelectorDolarAbierto(true)}
                    >
                      <Text
                        style={[
                          tipo.texto,
                          huboErrorActualizacion ? estilos.desgloseAviso : estilos.desglose,
                          estilos.desgloseTocable,
                        ]}
                      >
                        {pieEstadoInicio}
                      </Text>
                    </Pressable>
                  ) : null}
                  <Text style={[tipo.texto, estilos.desglose]}>Compra y venta en cuotas. No incluye alquileres.</Text>
                  {saldo.planIncompleto ? (
                    <Text style={[tipo.texto, estilos.avisoPlan]}>
                      Hay propiedades con plan incompleto, el saldo puede ser mayor.
                    </Text>
                  ) : null}
                </View>
              </Seccion>
            ) : null}

            <Seccion indice={haySaldo ? 5 : 4} preparado={preparado} reducir={reducir}>
              <Text style={[tipo.cartel, estilos.carruselTitulo]}>Tus propiedades</Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={estilos.carrusel}
              >
                {ordenadas.map((propiedad) => (
                  <TarjetaCarrusel
                    key={propiedad.id}
                    propiedad={propiedad}
                    resumen={cartera.porId[propiedad.id]}
                    onPress={() => navigation.navigate("PropiedadDetalle", { id: propiedad.id })}
                  />
                ))}
              </ScrollView>
            </Seccion>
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
            <CartelEntrada visible={recorrido.asentado} reducir={reducir} definido={definido}>
              <View style={estilos.vidrio}>
                {errorCarga ? <Aviso tono="alerta" texto={errorCarga} /> : null}
                <Text style={[tipo.cartel, estilos.vacioTitulo]}>Todavía no hay propiedades</Text>
                <Text style={[tipo.texto, estilos.vacioDetalle]}>
                  Cargá una compra, una venta o un alquiler para seguir los vencimientos.
                </Text>
                <Pressable
                  accessibilityRole="button"
                  onPress={agregar}
                  style={({ pressed }) => [estilos.boton, pressed && estilos.presionada]}
                >
                  <Text style={[tipo.boton, estilos.botonTexto]}>Agregar propiedad</Text>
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
          <Ionicons name="add" size={30} color={TINTA} />
        </Pressable>
      ) : null}

      <SelectorTipoDolarSheet
        visible={selectorDolarAbierto}
        prefs={prefs}
        onClose={() => setSelectorDolarAbierto(false)}
        onElegir={(tipoDolar) => void setTipo(tipoDolar)}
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

function CartelEntrada({
  visible,
  reducir,
  definido,
  children,
}: {
  visible: boolean;
  reducir: boolean;
  definido: boolean;
  children: ReactNode;
}) {
  const opacidad = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!visible || !definido) {
      if (!visible) opacidad.setValue(0);
      return;
    }
    if (reducir) {
      opacidad.setValue(1);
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
  }, [definido, opacidad, reducir, visible]);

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
        <Ionicons name="lock-closed-outline" size={22} color="#FFFFFF" />
      </Pressable>
    </View>
  );
}

function useEnteroAnimado(valor: number, preparado: boolean, reducir: boolean) {
  const [mostrado, setMostrado] = useState(reducir ? valor : 0);

  useEffect(() => {
    if (!preparado) return;
    if (reducir) {
      setMostrado(valor);
      return;
    }
    let cuadro = 0;
    const inicio = Date.now();
    const duracion = 640;
    const tick = () => {
      const t = Math.min(1, (Date.now() - inicio) / duracion);
      const eased = 1 - Math.pow(1 - t, 3);
      setMostrado(Math.round(valor * eased));
      if (t < 1) cuadro = requestAnimationFrame(tick);
    };
    cuadro = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(cuadro);
  }, [preparado, reducir, valor]);

  return mostrado;
}

function Contador({
  etiqueta,
  valor,
  encendido,
  reducir,
  preparado,
  onPress,
}: {
  etiqueta: string;
  valor: number;
  encendido: boolean;
  reducir: boolean;
  preparado: boolean;
  onPress: () => void;
}) {
  const mostrado = useEnteroAnimado(valor, preparado, reducir);
  return (
    <Pressable onPress={onPress} style={[estilos.contador, encendido && estilos.contadorActivo]}>
      <Text
        style={[tipo.numero, estilos.contadorValor, encendido && estilos.contadorTextoActivo]}
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.6}
      >
        {mostrado}
      </Text>
      <Text
        style={[tipo.semi, estilos.contadorEtiqueta, encendido && estilos.contadorTextoActivo]}
        numberOfLines={2}
        adjustsFontSizeToFit
        minimumFontScale={0.7}
      >
        {etiqueta}
      </Text>
    </Pressable>
  );
}

function Aro({
  progreso,
  color,
  etiqueta,
  detalle,
  reducir,
  preparado,
}: {
  progreso: number;
  color: string;
  etiqueta: string;
  detalle?: string;
  reducir: boolean;
  preparado: boolean;
}) {
  const destino = Math.round(Math.max(0, Math.min(1, progreso)) * TICKS);
  const [visibles, setVisibles] = useState(0);

  useEffect(() => {
    if (!preparado) return;
    if (reducir) {
      setVisibles(destino);
      return;
    }
    let cuadro = 0;
    const inicio = Date.now();
    const duracion = 720;
    const tick = () => {
      const t = Math.min(1, (Date.now() - inicio) / duracion);
      const eased = 1 - Math.pow(1 - t, 3);
      setVisibles(Math.round(destino * eased));
      if (t < 1) cuadro = requestAnimationFrame(tick);
    };
    cuadro = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(cuadro);
  }, [destino, preparado, reducir]);

  return (
    <View
      accessibilityRole="progressbar"
      accessibilityValue={{ min: 0, max: TICKS, now: visibles }}
      style={estilos.aro}
    >
      {Array.from({ length: TICKS }, (_, indice) => (
        <View key={indice} style={[estilos.aroRayo, { transform: [{ rotate: `${(indice / TICKS) * 360}deg` }] }]}>
          <View
            style={[
              estilos.aroMarca,
              { backgroundColor: indice < visibles ? color : "rgba(255,255,255,0.2)" },
            ]}
          />
        </View>
      ))}
      <View style={estilos.aroCentro} pointerEvents="none">
        <Text
          style={[tipo.numero, estilos.aroNumero, { color }]}
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.5}
        >
          {etiqueta}
        </Text>
        {detalle ? <Text style={[tipo.semi, estilos.aroDetalle, { color }]}>{detalle}</Text> : null}
      </View>
    </View>
  );
}

function TarjetaCarrusel({
  propiedad,
  resumen,
  onPress,
}: {
  propiedad: Propiedad;
  resumen?: ResumenPropiedad;
  onPress: () => void;
}) {
  const uri = uriDeFoto(propiedad.foto);
  const totales = resumen?.cuotasTotales ?? 0;
  const pagadas = resumen?.cuotasPagadas ?? 0;
  const avance = totales > 0 ? Math.min(100, Math.round((pagadas / totales) * 100)) : 0;
  const esAlquiler = propiedad.tipoOperacion === "alquiler";

  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [estilos.ficha, pressed && estilos.presionada]}>
      {uri ? (
        <Image source={{ uri }} resizeMode="cover" style={estilos.fichaFoto} />
      ) : (
        <View style={estilos.fichaSinFoto}>
          <Ionicons name="home" size={28} color={AMBAR} />
        </View>
      )}
      <View style={estilos.fichaCuerpo}>
        <Text style={[tipo.semi, estilos.fichaTitulo]} numberOfLines={2}>
          {propiedad.titulo}
        </Text>
        {esAlquiler ? (
          <Text style={[tipo.texto, estilos.fichaCuotas]}>Alquiler</Text>
        ) : totales > 0 ? (
          <>
            <View style={estilos.fichaPista}>
              <View style={[estilos.fichaRelleno, { width: `${avance}%` }]} />
            </View>
            <Text style={[tipo.texto, estilos.fichaCuotas]}>
              {pagadas} de {totales}
            </Text>
          </>
        ) : (
          <Text style={[tipo.texto, estilos.fichaCuotas]}>Sin cuotas</Text>
        )}
      </View>
    </Pressable>
  );
}

const estilos = StyleSheet.create({
  base: {
    flex: 1,
    backgroundColor: "transparent",
  },
  flex: { flex: 1 },
  barra: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
    paddingHorizontal: 20,
    paddingBottom: 12,
  },
  saludoBloque: {
    flex: 1,
    minWidth: 0,
  },
  saludo: {
    color: "#FFFFFF",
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
    backgroundColor: "rgba(16,18,20,0.62)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.28)",
  },
  cuerpo: {
    paddingHorizontal: 20,
    gap: 14,
  },
  contadores: {
    flexDirection: "row",
    gap: 6,
  },
  contador: {
    flex: 1,
    minHeight: 74,
    backgroundColor: "rgba(16,18,20,0.62)",
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.28)",
    paddingVertical: 10,
    paddingHorizontal: 4,
    alignItems: "center",
    justifyContent: "center",
    gap: 2,
  },
  contadorActivo: {
    backgroundColor: AMBAR,
    borderColor: AMBAR,
  },
  contadorValor: {
    fontSize: 28,
    lineHeight: 32,
    color: "#FFFFFF",
    width: "100%",
    textAlign: "center",
  },
  contadorTextoActivo: {
    color: TINTA,
  },
  contadorEtiqueta: {
    fontSize: 11,
    lineHeight: 14,
    color: "rgba(255,255,255,0.88)",
    textAlign: "center",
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
  filaTitulo: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 8,
  },
  tituloTarjeta: {
    color: "#FFFFFF",
    flexShrink: 1,
  },
  mes: {
    color: AMBAR,
    fontSize: 13,
    lineHeight: 18,
  },
  ayuda: {
    color: "rgba(255,255,255,0.78)",
    fontSize: 13,
    lineHeight: 18,
  },
  moneda: {
    color: AMBAR,
    fontSize: 13,
    lineHeight: 18,
  },
  selector: {
    flexDirection: "row",
    gap: 8,
  },
  chip: {
    borderRadius: 999,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.28)",
    backgroundColor: "rgba(255,255,255,0.1)",
    paddingHorizontal: 14,
    paddingVertical: 6,
  },
  chipActivo: {
    backgroundColor: AMBAR,
    borderColor: AMBAR,
  },
  chipTexto: {
    color: "#FFFFFF",
    fontSize: 13,
  },
  chipTextoActivo: {
    color: TINTA,
  },
  par: {
    gap: 8,
  },
  metricaColumna: {
    gap: 4,
  },
  metrica: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: "rgba(255,255,255,0.08)",
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 10,
    gap: 4,
  },
  desglose: {
    color: "rgba(255,255,255,0.92)",
    fontSize: 14,
    lineHeight: 20,
    paddingHorizontal: 4,
  },
  desgloseTocable: {
    textDecorationLine: "underline",
    textDecorationColor: "rgba(242,179,93,0.55)",
  },
  desgloseAviso: {
    color: "#F3C2BA",
    fontSize: 14,
    lineHeight: 20,
    paddingHorizontal: 4,
  },
  avisoPlan: {
    color: AMBAR,
    fontSize: 14,
    lineHeight: 20,
    paddingHorizontal: 4,
  },
  metricaEtiqueta: {
    color: "rgba(255,255,255,0.78)",
    fontSize: 12,
    lineHeight: 16,
  },
  metricaValor: {
    color: "#FFFFFF",
    fontSize: 15,
    lineHeight: 20,
  },
  cobrar: {
    color: AMBAR,
  },
  proximoFila: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  proximoDatos: {
    flex: 1,
    minWidth: 0,
    gap: 4,
  },
  proximoPropiedad: {
    color: "#FFFFFF",
    fontSize: 15,
    lineHeight: 20,
  },
  proximoMonto: {
    color: AMBAR,
    fontSize: 22,
    lineHeight: 28,
  },
  atrasadoFila: {
    gap: 2,
    marginTop: 6,
  },
  aro: {
    width: 92,
    height: 92,
    flexShrink: 0,
  },
  aroRayo: {
    position: "absolute",
    top: 0,
    left: 0,
    width: 92,
    height: 92,
  },
  aroMarca: {
    alignSelf: "center",
    width: 4,
    height: 9,
    borderRadius: 2,
  },
  aroCentro: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 10,
  },
  aroNumero: {
    fontSize: 22,
    lineHeight: 26,
    textAlign: "center",
    width: "100%",
  },
  aroDetalle: {
    fontSize: 11,
    lineHeight: 14,
  },
  carruselTitulo: {
    color: "#FFFFFF",
    marginBottom: 10,
  },
  carrusel: {
    gap: 12,
    paddingRight: 4,
  },
  ficha: {
    width: 168,
    borderRadius: 24,
    overflow: "hidden",
    backgroundColor: "rgba(16,18,20,0.62)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.28)",
  },
  fichaFoto: {
    width: "100%",
    height: 110,
    backgroundColor: "rgba(0,0,0,0.22)",
  },
  fichaSinFoto: {
    height: 110,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(0,0,0,0.22)",
  },
  fichaCuerpo: {
    paddingHorizontal: 12,
    paddingVertical: 12,
    gap: 8,
  },
  fichaTitulo: {
    color: "#FFFFFF",
    fontSize: 15,
    lineHeight: 20,
    minHeight: 40,
  },
  fichaPista: {
    height: 6,
    borderRadius: 99,
    backgroundColor: "rgba(255,255,255,0.18)",
    overflow: "hidden",
  },
  fichaRelleno: {
    height: "100%",
    borderRadius: 99,
    backgroundColor: AMBAR,
  },
  fichaCuotas: {
    color: "rgba(255,255,255,0.78)",
    fontSize: 12,
    lineHeight: 16,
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
    backgroundColor: AMBAR,
    alignItems: "center",
    justifyContent: "center",
  },
  botonTexto: {
    color: TINTA,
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
    backgroundColor: AMBAR,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: TINTA,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.28,
    shadowRadius: 12,
    elevation: 6,
  },
});
