import { useEffect, useMemo, useRef, useState } from "react";
import {
  AccessibilityInfo,
  Alert,
  Animated,
  Easing,
  PanResponder,
  Pressable,
  ScrollView,
  SectionList,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import type { CompositeScreenProps } from "@react-navigation/native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ErrorCobro } from "../domain/contratos";
import {
  textoEstadoCotizacion,
  totalesVista,
  type CotizacionActiva,
} from "../domain/cotizacion";
import {
  propiedadesDeOperacion,
  resumenDelMes,
  saldoTotalRestante,
  type Obligacion,
} from "../domain/estadoCuenta";
import { mismoMes } from "../domain/fechas";
import {
  formatoMoneda,
  mesVencimientosAlDia,
  textoAvisoPago,
  textoPlazo,
  textoSinPropiedadesVencimientos,
  tituloMes,
} from "../domain/format";
import { useCotizacion } from "../context/CotizacionContext";
import { useDatos } from "../context/DatosContext";
import { useCartera } from "../hooks/useCartera";
import { PantallaBase } from "../components/PantallaBase";
import { AvisoPago } from "../components/piezas";
import { SelectorTipoDolarSheet } from "../components/SelectorTipoDolarSheet";
import { EtiquetaOperacion, FiltroOperacion } from "../components/Operacion";
import { ALTO_MENU } from "../ui/recorrido";
import { composicion, tipo } from "../theme/tema";
import { MONEDAS, type Moneda, type TipoOperacion } from "../types/models";
import type { RootStackParamList, VencimientosStackParamList } from "../navigation/types";

type Props = CompositeScreenProps<
  NativeStackScreenProps<VencimientosStackParamList, "Lista">,
  NativeStackScreenProps<RootStackParamList>
>;

type Filtro = "mes" | "atrasados" | "proximos" | "todos";

const AMBAR = "#F2B35D";
const ROJO = "#E5736A";
const TINTA = "#2B211C";
const BLANCO = "rgba(255,255,255,0.45)";
const ANCHO_PAGO = 132;
const VENTANAS: { id: Filtro; etiqueta: string }[] = [
  { id: "mes", etiqueta: "Este mes" },
  { id: "atrasados", etiqueta: "Atrasados" },
  { id: "proximos", etiqueta: "Próximos" },
  { id: "todos", etiqueta: "Todos" },
];

type ItemVence = Obligacion & {
  clave: string;
};

type TotalMes = { moneda: Moneda; aPagar: number; aCobrar: number };

type Grupo = {
  clave: string;
  titulo: string;
  totales: TotalMes[];
  acento?: string;
  plegable: boolean;
  data: ItemVence[];
};

function claveDe(item: Obligacion): string {
  if (item.tipo === "impuesto") return `i-${item.impuestoId ?? item.propiedadId}`;
  return `c-${item.cuotaId ?? `${item.propiedadId}-${item.numeroCuota ?? 0}`}`;
}

function tonoDe(dias: number): string {
  if (dias < 0) return ROJO;
  if (dias <= 7) return AMBAR;
  return BLANCO;
}

function fraseCantidad(filtro: Filtro, cantidad: number): string {
  if (filtro === "mes") {
    return cantidad === 1 ? "1 vencimiento este mes" : `${cantidad} vencimientos este mes`;
  }
  if (filtro === "atrasados") return cantidad === 1 ? "1 atrasado" : `${cantidad} atrasados`;
  if (filtro === "proximos") return cantidad === 1 ? "1 próximo" : `${cantidad} próximos`;
  return cantidad === 1 ? "1 vencimiento" : `${cantidad} vencimientos`;
}

function aPagarPorMoneda(items: ItemVence[]): { moneda: Moneda; aPagar: number; aCobrar: number }[] {
  return MONEDAS.map((moneda) => {
    const delTipo = items.filter((item) => item.moneda === moneda);
    return {
      moneda,
      aPagar: delTipo.filter((item) => item.sentido === "egreso").reduce((suma, item) => suma + item.monto, 0),
      aCobrar: delTipo.filter((item) => item.sentido === "ingreso").reduce((suma, item) => suma + item.monto, 0),
    };
  }).filter((item) => item.aPagar > 0 || item.aCobrar > 0);
}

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
}: {
  valor: Moneda;
  onChange: (moneda: Moneda) => void;
}) {
  return (
    <View style={estilos.selectorMoneda}>
      {MONEDAS.map((moneda) => {
        const activo = moneda === valor;
        return (
          <Pressable
            key={moneda}
            accessibilityRole="button"
            accessibilityState={{ selected: activo }}
            onPress={() => onChange(moneda)}
            style={[estilos.chipMoneda, activo && estilos.chipMonedaActivo]}
          >
            <Text style={[tipo.filtro, estilos.chipMonedaTexto, activo && estilos.chipMonedaTextoActivo]}>
              {moneda}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

function TarjetaMontos({
  titulo,
  lineas,
  monedaVista,
  onMonedaVista,
  cotizacion,
  estadoCotizacion,
  mostrarEstado,
  onCambiarTipoDolar,
  aclaracion,
  aviso,
}: {
  titulo: string;
  lineas: { moneda: Moneda; aPagar: number; aCobrar: number }[];
  monedaVista: Moneda;
  onMonedaVista: (moneda: Moneda) => void;
  cotizacion: CotizacionActiva | null;
  estadoCotizacion: string | null;
  mostrarEstado: boolean;
  onCambiarTipoDolar?: () => void;
  aclaracion?: string;
  aviso?: string;
}) {
  const vista = useMemo(() => totalesVista(lineas, monedaVista, cotizacion), [lineas, monedaVista, cotizacion]);
  const incluye = textoIncluye([...vista.aPagar.convertidos, ...vista.aCobrar.convertidos]);
  const omitidos = [...vista.aPagar.omitidos, ...vista.aCobrar.omitidos];

  if (lineas.length === 0 && !aviso) return null;

  return (
    <View style={estilos.resumen}>
      <Text style={[tipo.semi, estilos.resumenTitulo]}>{titulo}</Text>
      {lineas.length === 0 ? (
        <Text style={[tipo.numero, estilos.resumenValor]}>$ 0</Text>
      ) : (
        <>
          <SelectorMoneda valor={monedaVista} onChange={onMonedaVista} />
          <View style={estilos.resumenFila}>
            <Text style={[tipo.semi, estilos.resumenEtiqueta]}>A pagar</Text>
            <Text style={[tipo.numero, estilos.resumenValor]}>
              {formatoVista(vista.aPagar.total, monedaVista, vista.aPagar.huboConversion)}
            </Text>
          </View>
          <View style={estilos.resumenBloque}>
            <View style={estilos.resumenFila}>
              <Text style={[tipo.semi, estilos.resumenEtiqueta]}>A cobrar</Text>
              <Text style={[tipo.numero, estilos.resumenCobrar]}>
                {formatoVista(vista.aCobrar.total, monedaVista, vista.aCobrar.huboConversion)}
              </Text>
            </View>
            {incluye ? <Text style={[tipo.texto, estilos.resumenAclaracion]}>{incluye}</Text> : null}
          </View>
          {mostrarEstado ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Cambiar tipo de dólar"
              onPress={onCambiarTipoDolar}
              disabled={!onCambiarTipoDolar}
            >
              <Text style={[tipo.texto, estilos.resumenAclaracion, onCambiarTipoDolar && estilos.resumenTocable]}>
                {estadoCotizacion ??
                  `Sin cotización: montos en moneda original${
                    omitidos.length > 0
                      ? ` · sin convertir ${omitidos.map((item) => formatoMoneda(item.monto, item.moneda)).join(" · ")}`
                      : ""
                  }.`}
              </Text>
            </Pressable>
          ) : null}
        </>
      )}
      {aclaracion ? <Text style={[tipo.texto, estilos.resumenAclaracion]}>{aclaracion}</Text> : null}
      {aviso ? <Text style={[tipo.texto, estilos.resumenAviso]}>{aviso}</Text> : null}
    </View>
  );
}

export function VencimientosScreen({ navigation, route }: Props) {
  const insets = useSafeAreaInsets();
  const { datos, registrarPago } = useDatos();
  const { cotizacion, ultimoError, prefs, setTipo } = useCotizacion();
  const cartera = useCartera();
  const [filtro, setFiltro] = useState<Filtro>("mes");
  const [operacion, setOperacion] = useState<TipoOperacion | null>(null);
  const [propiedadId, setPropiedadId] = useState<string | null>(null);
  const [avisoPago, setAvisoPago] = useState<string | null>(null);
  const avisoPagoTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const avisoVisible = avisoPago ?? route.params?.aviso ?? null;
  const [monedaVista, setMonedaVista] = useState<Moneda>("ARS");
  const [selectorDolarAbierto, setSelectorDolarAbierto] = useState(false);
  const [reducir, setReducir] = useState(false);
  const [definido, setDefinido] = useState(false);
  const [enEntrada, setEnEntrada] = useState(true);
  const [abierta, setAbierta] = useState<string | null>(null);
  const [abiertos, setAbiertos] = useState<string[]>([]);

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

  useEffect(() => {
    if (!definido) return;
    if (reducir) {
      setEnEntrada(false);
      return;
    }
    const reloj = setTimeout(() => setEnEntrada(false), 1100);
    return () => clearTimeout(reloj);
  }, [definido, reducir]);

  useEffect(() => {
    return () => {
      if (avisoPagoTimer.current) clearTimeout(avisoPagoTimer.current);
    };
  }, []);

  function mostrarAvisoPago(texto: string) {
    if (avisoPagoTimer.current) clearTimeout(avisoPagoTimer.current);
    setAvisoPago(texto);
    avisoPagoTimer.current = setTimeout(() => setAvisoPago(null), 4000);
  }

  useEffect(() => {
    if (!route.params?.aviso) return;
    const reloj = setTimeout(() => navigation.setParams({ aviso: undefined }), 4000);
    return () => clearTimeout(reloj);
  }, [navigation, route.params?.aviso]);

  const todos = useMemo(() => {
    const crudas = [...cartera.general.atrasados, ...cartera.general.porVencer, ...cartera.general.masAdelante];
    return crudas
      .filter((item) => !operacion || item.tipoOperacion === operacion)
      .map((item) => ({
        ...item,
        clave: claveDe(item),
      }))
      .sort((a, b) => {
        if (a.fechaVencimiento === b.fechaVencimiento) {
          return a.tituloPropiedad.localeCompare(b.tituloPropiedad, "es");
        }
        return a.fechaVencimiento < b.fechaVencimiento ? -1 : 1;
      });
  }, [cartera.general, operacion]);

  const porPropiedad = useMemo(
    () => (propiedadId ? todos.filter((item) => item.propiedadId === propiedadId) : todos),
    [propiedadId, todos],
  );

  const mesActual = cartera.hoy.slice(0, 7);
  const atrasadosPrevios = useMemo(
    () => porPropiedad.filter((item) => item.diasHastaVencimiento < 0 && !mismoMes(item.fechaVencimiento, cartera.hoy)),
    [cartera.hoy, porPropiedad],
  );
  const delMes = useMemo(
    () => porPropiedad.filter((item) => mismoMes(item.fechaVencimiento, cartera.hoy)),
    [cartera.hoy, porPropiedad],
  );
  const atrasadosTodos = useMemo(
    () => porPropiedad.filter((item) => item.diasHastaVencimiento < 0),
    [porPropiedad],
  );
  const proximos = useMemo(
    () => porPropiedad.filter((item) => item.fechaVencimiento.slice(0, 7) > mesActual),
    [mesActual, porPropiedad],
  );

  const visibles = useMemo(() => {
    if (filtro === "mes") return [...atrasadosPrevios, ...delMes];
    if (filtro === "atrasados") return atrasadosTodos;
    if (filtro === "proximos") return proximos;
    return porPropiedad;
  }, [atrasadosPrevios, atrasadosTodos, delMes, filtro, porPropiedad, proximos]);

  const conteos = {
    mes: atrasadosPrevios.length + delMes.length,
    atrasados: atrasadosTodos.length,
    proximos: proximos.length,
    todos: porPropiedad.length,
  };

  const propiedadesFiltro = useMemo(
    () => propiedadesDeOperacion(datos, operacion),
    [datos, operacion],
  );
  const hayPropiedadesFiltro = propiedadId
    ? propiedadesFiltro.some((propiedad) => propiedad.id === propiedadId)
    : propiedadesFiltro.length > 0;
  const sinPropiedadesFiltro = !hayPropiedadesFiltro;
  const mesAlDia = mesVencimientosAlDia(hayPropiedadesFiltro, delMes.length, atrasadosPrevios.length);
  const filtroCartera = useMemo(
    () => ({ propiedadId, tipoOperacion: operacion }),
    [operacion, propiedadId],
  );
  const resumenMes = useMemo(
    () => resumenDelMes(datos, cartera.hoy, cartera, filtroCartera),
    [cartera, datos, filtroCartera],
  );
  const saldoTotal = useMemo(
    () => saldoTotalRestante(cartera, filtroCartera),
    [cartera, filtroCartera],
  );
  const estadoCotizacion = textoEstadoCotizacion(cotizacion, ultimoError != null, prefs.tipo);
  const mostrarSaldo = operacion !== "alquiler";
  const abrirSelectorDolar = () => setSelectorDolarAbierto(true);

  const secciones = useMemo(() => {
    const grupos: Grupo[] = [];
    const sinTotales: TotalMes[] = [];
    function mesGrupo(clave: string, items: ItemVence[], plegable: boolean, conTotales: boolean): Grupo {
      return {
        clave,
        titulo: tituloMes(items[0]?.fechaVencimiento ?? `${clave}-01`),
        totales: conTotales ? aPagarPorMoneda(items) : sinTotales,
        plegable,
        data: plegable && !abiertos.includes(clave) ? [] : items,
      };
    }
    function porMeses(items: ItemVence[], plegableFuturos: boolean, conTotales: boolean) {
      const orden: string[] = [];
      const mapa = new Map<string, ItemVence[]>();
      for (const item of items) {
        const clave = item.fechaVencimiento.slice(0, 7);
        const lista = mapa.get(clave);
        if (lista) lista.push(item);
        else {
          mapa.set(clave, [item]);
          orden.push(clave);
        }
      }
      for (const clave of orden) {
        const data = mapa.get(clave) ?? [];
        grupos.push(mesGrupo(clave, data, plegableFuturos && clave > mesActual, conTotales));
      }
    }

    if (filtro === "mes") {
      // Sin totales en encabezados: la tarjeta "Pendientes este mes" ya los resume.
      if (atrasadosPrevios.length > 0) {
        grupos.push({
          clave: "atrasados",
          titulo: "Atrasados",
          totales: sinTotales,
          acento: ROJO,
          plegable: false,
          data: atrasadosPrevios,
        });
      }
      if (delMes.length > 0) porMeses(delMes, false, false);
    } else if (filtro === "atrasados") {
      if (atrasadosTodos.length > 0) {
        grupos.push({
          clave: "atrasados",
          titulo: "Atrasados",
          totales: aPagarPorMoneda(atrasadosTodos),
          acento: ROJO,
          plegable: false,
          data: atrasadosTodos,
        });
      }
    } else if (filtro === "proximos") {
      porMeses(proximos, true, true);
    } else {
      if (atrasadosTodos.length > 0) {
        grupos.push({
          clave: "atrasados",
          titulo: "Atrasados",
          totales: aPagarPorMoneda(atrasadosTodos),
          acento: ROJO,
          plegable: false,
          data: atrasadosTodos,
        });
      }
      porMeses(
        porPropiedad.filter((item) => item.diasHastaVencimiento >= 0),
        true,
        true,
      );
    }
    return grupos;
  }, [abiertos, atrasadosPrevios, atrasadosTodos, delMes, filtro, mesActual, porPropiedad, proximos]);

  const indiceDe = useMemo(() => {
    const mapa = new Map<string, number>();
    let indice = 0;
    for (const grupo of secciones) {
      for (const item of grupo.data) {
        mapa.set(item.clave, indice);
        indice += 1;
      }
    }
    return mapa;
  }, [secciones]);

  const variasPropiedades = datos.propiedades.length > 1;

  function pedirPago(item: ItemVence) {
    const lado = item.sentido === "ingreso" ? "cobro" : "pago";
    Alert.alert(
      item.sentido === "ingreso" ? "Registrar cobro" : "Registrar pago",
      `¿Registramos el ${lado} de ${formatoMoneda(item.monto, item.moneda)} de ${item.tituloPropiedad}?`,
      [
        { text: "Cancelar", style: "cancel", onPress: () => setAbierta(null) },
        ...(item.tipo === "cuota" ? [{
          text: "Otro monto",
          onPress: () => {
            setAbierta(null);
            const cuota = cartera.porId[item.propiedadId].cuotas.find((c) =>
              c.cuotaId === item.cuotaId && c.numero === item.numeroCuota);
            navigation.navigate("PagoForm", {
              propiedadId: item.propiedadId, tipo: "cuota", numeroCuota: item.numeroCuota, contratoId: cuota?.contratoId,
            });
          },
        }] : []),
        {
          text: "Registrar",
          onPress: () => {
            void registrarPago({
              propiedadId: item.propiedadId,
              tipo: item.tipo,
              cuotaId: item.cuotaId,
              impuestoId: item.tipo === "impuesto" ? item.impuestoId : undefined,
              numeroCuota: item.tipo === "cuota" ? item.numeroCuota : undefined,
              monto: item.monto,
              fechaPago: cartera.hoy,
              medioPago: "Transferencia",
              nota: "",
            }).then(() => {
              mostrarAvisoPago(textoAvisoPago(item.sentido === "ingreso"));
            }).catch((error) => {
              Alert.alert("No se pudo guardar", error instanceof ErrorCobro ? error.message : "Volvé a intentarlo.");
            }).finally(() => setAbierta(null));
          },
        },
      ],
    );
  }

  return (
    <PantallaBase sobrePestanas velo scroll={false} contenidoStyle={[estilos.lienzo, { paddingBottom: 0 }]}>
      <View style={[estilos.cabeza, { paddingTop: insets.top + composicion.tituloBajoArea }]}>
        <View style={estilos.filaTitulo}>
          <Text
            style={[tipo.tituloPantalla, estilos.tituloPantalla]}
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.35}
          >
            Vencimientos
          </Text>
          <Reloj animar={definido && !reducir} />
        </View>
        <Text style={[tipo.semi, estilos.cantidad]}>{fraseCantidad(filtro, visibles.length)}</Text>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={estilos.ventanas}
        >
          {VENTANAS.map((ventana) => {
            const activo = ventana.id === filtro;
            return (
              <Pressable
                key={ventana.id}
                accessibilityRole="button"
                accessibilityState={{ selected: activo }}
                accessibilityLabel={`${ventana.etiqueta}, ${conteos[ventana.id]}`}
                onPress={() => setFiltro(ventana.id)}
                style={[estilos.ventana, activo && estilos.ventanaActiva]}
              >
                <Text style={[tipo.numero, estilos.ventanaNumero, activo && estilos.ventanaTextoActivo]}>
                  {conteos[ventana.id]}
                </Text>
                <Text
                  style={[tipo.filtro, estilos.ventanaNombre, activo && estilos.ventanaTextoActivo]}
                  numberOfLines={1}
                >
                  {ventana.etiqueta}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
        <View style={estilos.bloqueFiltro}>
          <Text style={[tipo.semi, estilos.filtroTitulo]}>Tipo</Text>
          <FiltroOperacion valor={operacion} onChange={(valor) => {
            setOperacion(valor);
            setPropiedadId(null);
            setAbierta(null);
          }} />
        </View>
        {variasPropiedades ? (
          <View style={estilos.bloqueFiltro}>
            <Text style={[tipo.semi, estilos.filtroTitulo]}>Propiedad</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={estilos.propiedades}>
              <Pressable
                accessibilityRole="button"
                onPress={() => setPropiedadId(null)}
                style={[estilos.chip, propiedadId == null && estilos.chipActivo]}
              >
                <Text style={[tipo.filtro, estilos.chipTexto, propiedadId == null && estilos.chipTextoActivo]}>Todas</Text>
              </Pressable>
              {datos.propiedades.map((propiedad) => {
                const activo = propiedadId === propiedad.id;
                return (
                  <Pressable
                    key={propiedad.id}
                    accessibilityRole="button"
                    onPress={() => setPropiedadId(propiedad.id)}
                    style={[estilos.chip, activo && estilos.chipActivo]}
                  >
                    <Text style={[tipo.filtro, estilos.chipTexto, activo && estilos.chipTextoActivo]} numberOfLines={1}>
                      {propiedad.titulo || "Sin título"}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>
        ) : null}
      </View>

      <SectionList
        sections={secciones}
        keyExtractor={(item) => item.clave}
        stickySectionHeadersEnabled
        showsVerticalScrollIndicator={false}
        style={estilos.flex}
        contentContainerStyle={[estilos.lista, { paddingBottom: insets.bottom + ALTO_MENU + 40 }]}
        ListHeaderComponent={
          filtro === "mes" ? (
            <View style={estilos.encabezadoLista}>
              <TarjetaMontos
                titulo="Pendientes este mes"
                lineas={resumenMes}
                monedaVista={monedaVista}
                onMonedaVista={setMonedaVista}
                cotizacion={cotizacion}
                estadoCotizacion={estadoCotizacion}
                mostrarEstado
                onCambiarTipoDolar={abrirSelectorDolar}
              />
              {mostrarSaldo ? (
                <TarjetaMontos
                  titulo="Saldo total restante"
                  lineas={saldoTotal.porMoneda}
                  monedaVista={monedaVista}
                  onMonedaVista={setMonedaVista}
                  cotizacion={cotizacion}
                  estadoCotizacion={estadoCotizacion}
                  mostrarEstado={resumenMes.length === 0}
                  onCambiarTipoDolar={abrirSelectorDolar}
                  aclaracion="Compra y venta en cuotas. No incluye alquileres."
                  aviso={
                    saldoTotal.planIncompleto
                      ? "Hay propiedades con plan incompleto, el saldo puede ser mayor."
                      : undefined
                  }
                />
              ) : null}
              {mesAlDia ? (
                <View style={estilos.alDia}>
                  <View style={estilos.alDiaFila}>
                    <Ionicons name="checkmark-circle" size={22} color={AMBAR} />
                    <Text style={[tipo.cartel, estilos.alDiaTitulo]}>Este mes estás al día</Text>
                  </View>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => setFiltro("proximos")}
                    style={({ pressed }) => [estilos.boton, pressed && estilos.presionada]}
                  >
                    <Text style={[tipo.boton, estilos.botonTexto]}>Ver próximos</Text>
                  </Pressable>
                </View>
              ) : null}
            </View>
          ) : undefined
        }
        ListEmptyComponent={
          filtro === "mes" && mesAlDia ? undefined : (
            <View style={estilos.vacio}>
              <Text style={[tipo.cartel, estilos.vacioTitulo]}>
                {sinPropiedadesFiltro
                  ? textoSinPropiedadesVencimientos(operacion)
                  : "No hay vencimientos en este filtro"}
              </Text>
            </View>
          )
        }
        renderSectionHeader={({ section }) => (
          <Pressable
            onPress={
              section.plegable
                ? () =>
                    setAbiertos((actual) =>
                      actual.includes(section.clave)
                        ? actual.filter((clave) => clave !== section.clave)
                        : [...actual, section.clave],
                    )
                : undefined
            }
            style={[estilos.mes, section.acento ? estilos.mesAtrasados : null]}
          >
            <View style={estilos.mesIzq}>
              {section.plegable ? (
                <Ionicons
                  name={abiertos.includes(section.clave) ? "chevron-down" : "chevron-forward"}
                  size={16}
                  color={section.acento ?? "#FFFFFF"}
                />
              ) : null}
              <Text style={[tipo.semi, estilos.mesTitulo, section.acento ? { color: section.acento } : null]}>
                {section.titulo}
              </Text>
            </View>
            {section.totales.length > 0 ? (
              <View style={estilos.mesTotales}>
                {section.totales.map((linea) => {
                  const trozos: string[] = [];
                  if (linea.aCobrar > 0) trozos.push(`A cobrar ${formatoMoneda(linea.aCobrar, linea.moneda)}`);
                  if (linea.aPagar > 0) trozos.push(`A pagar ${formatoMoneda(linea.aPagar, linea.moneda)}`);
                  return (
                    <Text
                      key={linea.moneda}
                      style={[tipo.numero, estilos.mesTotal, section.acento ? { color: section.acento } : null]}
                      numberOfLines={1}
                      adjustsFontSizeToFit
                      minimumFontScale={0.65}
                    >
                      {trozos.join(" · ")}
                    </Text>
                  );
                })}
              </View>
            ) : null}
          </Pressable>
        )}
        renderItem={({ item, index, section }) => {
          const global = indiceDe.get(item.clave) ?? index;
          const pagada =
            item.tipo === "cuota"
              ? cartera.porId[item.propiedadId]?.cuotas.find((cuota) =>
                cuota.cuotaId === item.cuotaId && cuota.numero === item.numeroCuota)?.pagada === true
              : false;
          return (
            <Fila
              item={item}
              hoy={cartera.hoy}
              primera={index === 0}
              ultima={index === section.data.length - 1}
              pagada={pagada}
              abierta={abierta === item.clave}
              animar={enEntrada && !reducir && definido && global < 6}
              indice={global}
              onAbrir={() => setAbierta(item.clave)}
              onCerrar={() => setAbierta((actual) => (actual === item.clave ? null : actual))}
              onPagar={() => pedirPago(item)}
              onPress={() => {
                setAbierta(null);
                navigation.navigate("PropiedadDetalle", { id: item.propiedadId });
              }}
            />
          );
        }}
      />
      <SelectorTipoDolarSheet
        visible={selectorDolarAbierto}
        prefs={prefs}
        onClose={() => setSelectorDolarAbierto(false)}
        onElegir={(tipoDolar) => void setTipo(tipoDolar)}
      />
      {avisoVisible ? (
        <View pointerEvents="none" style={[estilos.avisoPagoCapa, { bottom: insets.bottom + ALTO_MENU + 16 }]}>
          <AvisoPago texto={avisoVisible} />
        </View>
      ) : null}
    </PantallaBase>
  );
}

function Reloj({ animar }: { animar: boolean }) {
  const giro = useRef(new Animated.Value(0)).current;
  const rotacion = useMemo(
    () => giro.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "180deg"] }),
    [giro],
  );

  useEffect(() => {
    if (!animar) {
      giro.setValue(0);
      return;
    }
    giro.setValue(0);
    const vuelta = Animated.timing(giro, {
      toValue: 1,
      duration: 900,
      easing: Easing.inOut(Easing.cubic),
      useNativeDriver: true,
    });
    vuelta.start();
    return () => vuelta.stop();
  }, [animar, giro]);

  return (
    <Animated.View style={{ transform: [{ rotate: rotacion }] }}>
      <View style={estilos.reloj}>
        <Ionicons name="hourglass-outline" size={26} color={AMBAR} />
      </View>
    </Animated.View>
  );
}

function Fila({
  item,
  hoy,
  primera,
  ultima,
  pagada,
  abierta,
  animar,
  indice,
  onAbrir,
  onCerrar,
  onPagar,
  onPress,
}: {
  item: ItemVence;
  hoy: string;
  primera: boolean;
  ultima: boolean;
  pagada: boolean;
  abierta: boolean;
  animar: boolean;
  indice: number;
  onAbrir: () => void;
  onCerrar: () => void;
  onPagar: () => void;
  onPress: () => void;
}) {
  const tono = tonoDe(item.diasHastaVencimiento);
  const x = useRef(new Animated.Value(0)).current;
  const opacidad = useRef(new Animated.Value(animar ? 0 : 1)).current;
  const subida = useRef(new Animated.Value(animar ? 16 : 0)).current;
  const arrastre = useRef(0);
  const [arrastrando, setArrastrando] = useState(false);
  const abrirRef = useRef(onAbrir);
  const cerrarRef = useRef(onCerrar);
  const pagadaRef = useRef(pagada);
  abrirRef.current = onAbrir;
  cerrarRef.current = onCerrar;
  pagadaRef.current = pagada;
  const mostrarPago = !pagada && (abierta || arrastrando);

  useEffect(() => {
    if (!animar) {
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
  }, [animar, indice, opacidad, subida]);

  useEffect(() => {
    Animated.spring(x, {
      toValue: abierta ? -ANCHO_PAGO : 0,
      useNativeDriver: true,
      bounciness: 0,
      speed: 18,
    }).start();
  }, [abierta, x]);

  const pan = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, gesto) =>
        !pagadaRef.current && Math.abs(gesto.dx) > 10 && Math.abs(gesto.dx) > Math.abs(gesto.dy) * 1.2,
      onPanResponderGrant: () => {
        setArrastrando(true);
        x.stopAnimation((valor) => {
          arrastre.current = valor;
        });
      },
      onPanResponderMove: (_, gesto) => {
        const siguiente = Math.min(0, Math.max(-ANCHO_PAGO, arrastre.current + gesto.dx));
        x.setValue(siguiente);
      },
      onPanResponderRelease: (_, gesto) => {
        setArrastrando(false);
        const actual = arrastre.current + gesto.dx;
        if (actual < -ANCHO_PAGO * 0.45 || gesto.vx < -0.4) abrirRef.current();
        else cerrarRef.current();
      },
      onPanResponderTerminate: () => {
        setArrastrando(false);
        cerrarRef.current();
      },
    }),
  ).current;

  return (
    <Animated.View style={{ opacity: opacidad, transform: [{ translateY: subida }] }}>
      <View style={estilos.fila}>
        <View style={estilos.lineaTiempo}>
          <View style={[estilos.tramo, primera && estilos.tramoOculto, { backgroundColor: tono }]} />
          <View style={[estilos.punto, { backgroundColor: tono }]} />
          <View style={[estilos.tramo, ultima && estilos.tramoOculto, { backgroundColor: tono }]} />
        </View>
        <View style={estilos.desliza}>
          {mostrarPago ? (
            <Pressable accessibilityRole="button" onPress={onPagar} style={estilos.accionPago}>
              <Text style={[tipo.boton, estilos.accionPagoTexto]}>{item.sentido === "ingreso" ? "Registrar cobro" : "Registrar pago"}</Text>
            </Pressable>
          ) : null}
          <Animated.View
            style={[estilos.tarjetaCapa, { transform: [{ translateX: x }] }]}
            {...(pagada ? {} : pan.panHandlers)}
          >
            <Pressable
              accessibilityRole="button"
              onPress={abierta ? onCerrar : onPress}
              style={[estilos.tarjeta, pagada && estilos.tarjetaPaga]}
            >
              <View style={[estilos.barraLado, { backgroundColor: tono }]} />
              <View style={estilos.tarjetaCuerpo}>
                <View style={estilos.tarjetaFila}>
                  <View style={estilos.flex}>
                    <View style={estilos.tituloFila}>
                      {pagada ? <Ionicons name="checkmark-circle" size={18} color={AMBAR} /> : null}
                      <Text style={[tipo.semi, estilos.tarjetaTitulo]} numberOfLines={2}>
                        {item.tituloPropiedad}
                      </Text>
                    </View>
                    <Text style={[tipo.texto, estilos.detalle]}>
                      {item.etiqueta} · {item.sentido === "ingreso" ? "A cobrar" : "A pagar"}
                    </Text>
                  </View>
                  <Text style={[tipo.numero, estilos.monto]}>{formatoMoneda(item.monto, item.moneda)}</Text>
                </View>
                <View style={estilos.etiquetas}>
                  <EtiquetaOperacion operacion={item.tipoOperacion} />
                  <View style={estilos.pildora}>
                    <Text style={[tipo.semi, estilos.pildoraTexto]}>{textoPlazo(item.fechaVencimiento, hoy)}</Text>
                  </View>
                </View>
              </View>
            </Pressable>
          </Animated.View>
        </View>
      </View>
    </Animated.View>
  );
}

const estilos = StyleSheet.create({
  etiquetas: { flexDirection: "row", gap: 6, flexWrap: "wrap", alignItems: "center" },
  lienzo: {
    paddingTop: 0,
    paddingHorizontal: 0,
    gap: 0,
    flex: 1,
  },
  flex: {
    flex: 1,
  },
  cabeza: {
    paddingHorizontal: composicion.margen,
    paddingBottom: 12,
    flexShrink: 0,
  },
  filaTitulo: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  tituloPantalla: {
    color: "#FFFFFF",
    flex: 1,
    minWidth: 0,
  },
  reloj: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(16,18,20,0.62)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.28)",
  },
  cantidad: {
    marginTop: composicion.antesDelContenido,
    marginBottom: 14,
    color: "rgba(255,255,255,0.78)",
    fontSize: 16,
    lineHeight: 22,
  },
  bloqueFiltro: {
    marginTop: 14,
    gap: 8,
  },
  filtroTitulo: {
    color: AMBAR,
    fontSize: 12,
    lineHeight: 16,
    letterSpacing: 0.4,
    textTransform: "uppercase",
  },
  ventanas: {
    gap: 8,
    paddingRight: 4,
  },
  ventana: {
    minWidth: 118,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.28)",
    backgroundColor: "rgba(16,18,20,0.62)",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 2,
  },
  ventanaActiva: {
    backgroundColor: AMBAR,
    borderColor: AMBAR,
  },
  ventanaNumero: {
    color: "#FFFFFF",
    fontSize: 20,
    lineHeight: 24,
  },
  ventanaNombre: {
    color: "rgba(255,255,255,0.88)",
    fontSize: 13,
    lineHeight: 16,
  },
  ventanaTextoActivo: {
    color: TINTA,
  },
  propiedades: {
    gap: 8,
    paddingRight: 4,
  },
  chip: {
    borderRadius: 999,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.28)",
    backgroundColor: "rgba(255,255,255,0.1)",
    paddingHorizontal: 14,
    paddingVertical: 8,
    maxWidth: 220,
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
  lista: {
    paddingHorizontal: composicion.margen,
    paddingTop: 14,
    gap: 10,
  },
  encabezadoLista: {
    gap: 12,
    marginBottom: 8,
  },
  resumen: {
    borderRadius: 20,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.28)",
    backgroundColor: "rgba(16,18,20,0.62)",
    padding: 14,
    gap: 8,
  },
  resumenTitulo: {
    color: "rgba(255,255,255,0.78)",
    fontSize: 13,
  },
  resumenFila: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 12,
  },
  resumenBloque: {
    gap: 4,
  },
  resumenEtiqueta: {
    color: "rgba(255,255,255,0.78)",
    fontSize: 13,
    lineHeight: 18,
  },
  resumenValor: {
    color: "#FFFFFF",
    fontSize: 16,
    lineHeight: 22,
  },
  resumenCobrar: {
    color: AMBAR,
    fontSize: 16,
    lineHeight: 22,
  },
  resumenAclaracion: {
    color: "rgba(255,255,255,0.9)",
    fontSize: 13,
    lineHeight: 18,
    marginTop: 2,
  },
  resumenTocable: {
    textDecorationLine: "underline",
    textDecorationColor: "rgba(242,179,93,0.55)",
  },
  resumenAviso: {
    color: AMBAR,
    fontSize: 13,
    lineHeight: 18,
  },
  selectorMoneda: {
    flexDirection: "row",
    gap: 8,
  },
  chipMoneda: {
    borderRadius: 999,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.28)",
    backgroundColor: "rgba(255,255,255,0.1)",
    paddingHorizontal: 14,
    paddingVertical: 6,
  },
  chipMonedaActivo: {
    backgroundColor: AMBAR,
    borderColor: AMBAR,
  },
  chipMonedaTexto: {
    color: "#FFFFFF",
    fontSize: 13,
  },
  chipMonedaTextoActivo: {
    color: TINTA,
  },
  alDia: {
    borderRadius: 20,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.28)",
    backgroundColor: "rgba(16,18,20,0.62)",
    padding: 16,
    gap: 14,
  },
  alDiaFila: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  alDiaTitulo: {
    color: "#FFFFFF",
    flex: 1,
  },
  boton: {
    minHeight: 48,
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
  vacio: {
    borderRadius: 24,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.28)",
    backgroundColor: "rgba(16,18,20,0.62)",
    paddingHorizontal: 20,
    paddingVertical: 26,
  },
  vacioTitulo: {
    color: "#FFFFFF",
    textAlign: "center",
  },
  avisoPagoCapa: {
    position: "absolute",
    left: composicion.margen,
    right: composicion.margen,
  },
  mes: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 12,
    paddingTop: 12,
    paddingBottom: 8,
    backgroundColor: "rgba(8,10,12,0.92)",
  },
  mesAtrasados: {
    backgroundColor: "rgba(229,115,106,0.12)",
  },
  mesIzq: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    flexShrink: 1,
    paddingTop: 2,
  },
  mesTitulo: {
    color: "#FFFFFF",
    fontSize: 15,
    lineHeight: 20,
    flexShrink: 1,
  },
  mesTotales: {
    alignItems: "flex-end",
    gap: 2,
    flexShrink: 1,
    maxWidth: "62%",
  },
  mesTotal: {
    color: AMBAR,
    fontSize: 12,
    lineHeight: 16,
    textAlign: "right",
  },
  fila: {
    flexDirection: "row",
    alignItems: "stretch",
    gap: 10,
  },
  lineaTiempo: {
    width: 14,
    alignItems: "center",
  },
  tramo: {
    flex: 1,
    width: 2,
    backgroundColor: BLANCO,
  },
  tramoOculto: {
    opacity: 0,
  },
  punto: {
    width: 10,
    height: 10,
    borderRadius: 5,
    marginVertical: 2,
  },
  desliza: {
    flex: 1,
    minWidth: 0,
    justifyContent: "center",
    overflow: "hidden",
  },
  accionPago: {
    position: "absolute",
    right: 0,
    top: 8,
    bottom: 8,
    width: ANCHO_PAGO - 8,
    borderRadius: 16,
    backgroundColor: AMBAR,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 8,
  },
  accionPagoTexto: {
    color: TINTA,
    textAlign: "center",
  },
  tarjetaCapa: {
    width: "100%",
  },
  tarjeta: {
    flexDirection: "row",
    borderRadius: 20,
    overflow: "hidden",
    backgroundColor: "rgba(16,18,20,0.88)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.28)",
  },
  tarjetaPaga: {
    opacity: 0.55,
  },
  barraLado: {
    width: 4,
  },
  tarjetaCuerpo: {
    flex: 1,
    minWidth: 0,
    paddingHorizontal: 14,
    paddingVertical: 14,
    gap: 8,
  },
  tarjetaFila: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
  },
  tituloFila: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 6,
  },
  tarjetaTitulo: {
    color: "#FFFFFF",
    flex: 1,
    minWidth: 0,
    fontSize: 16,
    lineHeight: 22,
  },
  detalle: {
    color: "rgba(255,255,255,0.78)",
    fontSize: 13,
    lineHeight: 18,
  },
  monto: {
    color: "#FFFFFF",
    fontSize: 16,
    lineHeight: 22,
    textAlign: "right",
    flexShrink: 0,
    maxWidth: "42%",
  },
  pildora: {
    alignSelf: "flex-start",
    borderRadius: 999,
    backgroundColor: "rgba(255,255,255,0.14)",
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  pildoraTexto: {
    color: "#FFFFFF",
    fontSize: 12,
    lineHeight: 16,
  },
});
