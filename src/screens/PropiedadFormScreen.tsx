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
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { StatusBar } from "expo-status-bar";
import * as ImagePicker from "expo-image-picker";
import { SafeAreaView } from "react-native-safe-area-context";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { evaluarCaracteristicas } from "../domain/caracteristicas";
import { MAXIMO_CUOTAS } from "../domain/cuotas";
import { hoyISO } from "../domain/fechas";
import { alquilerDe, ErrorFicha, type EntradaFicha } from "../domain/alquileres";
import { alquilerInicial, FichaAlquiler, validarAlquiler } from "../components/FichaAlquiler";
import { ElegirOperacion } from "../components/Operacion";
import {
  ETIQUETA_ESTADO_PROPIEDAD,
  ETIQUETA_INMUEBLE,
  ETIQUETA_OPERACION,
  formatoMoneda,
  enteroACampo,
  fechaCortaAISO,
  fechaISOaCorta,
  montoACampo,
  montoAInput,
  parseEnteroPositivo,
  parseMonto,
  parseMontoOCero,
} from "../domain/format";
import {
  filtrarNombreVisible,
  filtrarTextoLibreVisible,
  filtrarTituloDireccionVisible,
  MAX_DIRECCION,
  MAX_NOMBRE,
  MAX_NOTAS,
  MAX_TITULO,
} from "../domain/validaciones";
import { erroresFichaPropiedad, type ErroresFichaPropiedad } from "../domain/validacionesFicha";
import { LIMITE_MONTO, LIMITE_SUPERFICIE, type LimiteEntradaNumerica } from "../domain/entradaNumerica";
import { useAuth } from "../context/AuthContext";
import { useDatos } from "../context/DatosContext";
import {
  CampoFechaFicha,
  CampoFicha,
  ChipsFicha,
  FotoFicha,
  InterruptorFicha,
  TarjetaFicha,
} from "../components/fichaPropiedad";
import { DialogoEliminar, ZonaCuidado } from "../components/dialogoEliminar";
import { copiarFoto, borrarFoto, esFotoGuardada, uriDeFoto } from "../storage/fotos";
import { espacio, radio, tipo } from "../theme/tema";
import {
  ESTADOS_FICHA_COMPRA_VENTA,
  MONEDAS,
  TIPOS_INMUEBLE,
  TIPOS_OPERACION,
  esEstadoFichaCompraVenta,
  type Propiedad,
  type TipoInmueble,
} from "../types/models";
import type { RootStackParamList } from "../navigation/types";

type Props = NativeStackScreenProps<RootStackParamList, "PropiedadForm">;

type Formulario = {
  titulo: string;
  direccion: string;
  tipoInmueble?: TipoInmueble;
  tipoOperacion?: Propiedad["tipoOperacion"];
  contraparte: string;
  estadoPropiedad: Propiedad["estadoPropiedad"];
  moneda: Propiedad["moneda"];
  precio: string;
  entrega: string;
  esFinanciado: boolean;
  cantidad: string;
  cuotasYaPagadas: string;
  montoCuota: string;
  fecha: string;
  notas: string;
  dormitorios: string;
  banos: string;
  ambientes: string;
  superficieTotal: string;
  superficieCubierta: string;
  cochera: boolean;
};

type Errores = ErroresFichaPropiedad;

const LIMITE_AMBIENTES: LimiteEntradaNumerica = {
  maximoEnteros: 2,
  maximoDecimales: 0,
  maximoValor: 99,
  agruparMiles: false,
};
const LIMITE_CUOTAS: LimiteEntradaNumerica = {
  maximoEnteros: 3,
  maximoDecimales: 0,
  maximoValor: MAXIMO_CUOTAS,
  agruparMiles: false,
};
const LIMITE_CUOTAS_PAGADAS: LimiteEntradaNumerica = {
  maximoEnteros: 3,
  maximoDecimales: 0,
  agruparMiles: false,
};

const living = require("../../assets/interior-living.jpg");
const AMBAR = "#F2B35D";
const TINTA = "#2B211C";

function useMovimiento() {
  const [reducir, setReducir] = useState(false);
  const [definido, setDefinido] = useState(false);

  useEffect(() => {
    let vigente = true;
    AccessibilityInfo.isReduceMotionEnabled().then((valor) => {
      if (!vigente) return;
      setReducir(valor);
      setDefinido(true);
    });
    const suscripcion = AccessibilityInfo.addEventListener("reduceMotionChanged", setReducir);
    return () => {
      vigente = false;
      suscripcion.remove();
    };
  }, []);

  return { reducir, definido };
}

function obligatorios(form: Formulario): { listos: number; total: number } {
  const precio = parseMonto(form.precio);
  const entrega = parseMontoOCero(form.entrega);
  const chequeos = [
    form.titulo.trim().length > 0,
    form.direccion.trim().length > 0,
    precio != null && precio > 0,
    entrega != null && (precio == null || entrega <= precio),
    fechaCortaAISO(form.fecha) != null,
  ];
  if (form.esFinanciado) {
    chequeos.push(parseEnteroPositivo(form.cantidad, MAXIMO_CUOTAS) != null);
    const cuota = parseMonto(form.montoCuota);
    chequeos.push(cuota != null && cuota > 0);
  }
  return { listos: chequeos.filter(Boolean).length, total: chequeos.length };
}

function precioEnVivo(precio: string, moneda: Propiedad["moneda"]): string {
  const monto = parseMonto(precio);
  if (monto != null && monto > 0) return formatoMoneda(monto, moneda);
  const texto = precio.trim();
  return texto ? `${moneda} ${texto}` : "Sin precio";
}

function formularioInicial(propiedad?: Propiedad, contraparte = ""): Formulario {
  if (!propiedad) {
    return {
      titulo: "",
      direccion: "",
      contraparte: "",
      estadoPropiedad: "en_financiacion",
      moneda: "ARS",
      precio: "",
      entrega: "",
      esFinanciado: true,
      cantidad: "",
      cuotasYaPagadas: "",
      montoCuota: "",
      fecha: fechaISOaCorta(hoyISO()),
      notas: "",
      dormitorios: "",
      banos: "",
      ambientes: "",
      superficieTotal: "",
      superficieCubierta: "",
      cochera: false,
    };
  }
  return {
    titulo: propiedad.titulo,
    direccion: propiedad.direccion,
    tipoInmueble: propiedad.tipoInmueble,
    tipoOperacion: propiedad.tipoOperacion,
    contraparte,
    estadoPropiedad: propiedad.estadoPropiedad,
    moneda: propiedad.moneda,
    precio: montoACampo(propiedad.precioTotal),
    entrega: montoACampo(propiedad.entregaInicial),
    esFinanciado: propiedad.esFinanciado,
    cantidad: enteroACampo(propiedad.cantidadCuotas),
    cuotasYaPagadas: enteroACampo(propiedad.cuotasAdelantadas),
    montoCuota: montoACampo(propiedad.montoCuota),
    fecha: fechaISOaCorta(propiedad.fechaInicio),
    notas: propiedad.notas ?? "",
    dormitorios: propiedad.dormitorios != null ? String(propiedad.dormitorios) : "",
    banos: propiedad.banos != null ? String(propiedad.banos) : "",
    ambientes: propiedad.ambientes != null ? String(propiedad.ambientes) : "",
    superficieTotal: propiedad.superficieTotal != null ? montoAInput(propiedad.superficieTotal) : "",
    superficieCubierta: propiedad.superficieCubierta != null ? montoAInput(propiedad.superficieCubierta) : "",
    cochera: propiedad.cochera === true,
  };
}

function erroresDeFicha(
  form: Formulario,
  opciones: { exigirObligatorios: boolean; esAlquiler: boolean },
): Errores {
  return erroresFichaPropiedad(form, opciones);
}

export function PropiedadFormScreen({ navigation, route }: Props) {
  const { datos, guardarPropiedad, eliminarPropiedad } = useDatos();
  const auth = useAuth();
  const id = route.params?.id;
  const existente = id ? datos.propiedades.find((item) => item.id === id) : undefined;
  const [form, setForm] = useState<Formulario>(() =>
    formularioInicial(existente, datos.personas.find((p) => p.id === existente?.contraparteId)?.nombre));
  const [alquiler, setAlquiler] = useState(() => alquilerInicial(datos, existente));
  const compraConAlquiler = existente?.tipoOperacion === "compra" && Boolean(alquilerDe(datos, existente));
  const [conservarCompra, setConservarCompra] = useState(compraConAlquiler);
  const [validar, setValidar] = useState(Boolean(id));
  const esAlquiler = form.tipoOperacion === "alquiler";
  const [fotoGuardada, setFotoGuardada] = useState<string | undefined>(
    esFotoGuardada(existente?.foto) ? existente.foto : undefined,
  );
  const [fotoNuevaUri, setFotoNuevaUri] = useState<string | null>(null);
  const [fotoQuitada, setFotoQuitada] = useState(false);
  const [errores, setErrores] = useState<Errores>(() =>
    existente
      ? erroresDeFicha(
          formularioInicial(existente, datos.personas.find((p) => p.id === existente.contraparteId)?.nombre),
          { exigirObligatorios: false, esAlquiler: existente.tipoOperacion === "alquiler" },
        )
      : {},
  );
  const [guardando, setGuardando] = useState(false);
  const [confirmarBorrado, setConfirmarBorrado] = useState(false);
  const [borrando, setBorrando] = useState(false);
  const [falloBorrado, setFalloBorrado] = useState(false);
  const { reducir, definido } = useMovimiento();
  const editando = Boolean(id);
  const avance = obligatorios(form);
  const esTerreno = form.tipoInmueble === "terreno";
  const vistaFoto = fotoNuevaUri ?? (fotoQuitada ? null : uriDeFoto(fotoGuardada));

  function setCampo<K extends keyof Formulario>(clave: K, valor: Formulario[K]) {
    setForm((actual) => {
      const siguiente = { ...actual, [clave]: valor };
      setErrores(
        erroresDeFicha(siguiente, {
          exigirObligatorios: validar,
          esAlquiler: siguiente.tipoOperacion === "alquiler",
        }),
      );
      return siguiente;
    });
  }

  async function elegirFoto(origen: "camara" | "galeria") {
    auth.iniciarSelectorExterno();
    try {
      const permiso =
        origen === "camara"
          ? await ImagePicker.requestCameraPermissionsAsync()
          : await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permiso.granted) {
        Alert.alert(
          "Permiso necesario",
          origen === "camara"
            ? "Para sacar una foto, habilitá la cámara. Lo que ya cargaste sigue en el formulario."
            : "Para elegir una foto, habilitá el acceso a las imágenes. Lo que ya cargaste sigue en el formulario.",
        );
        return;
      }
      const resultado =
        origen === "camara"
          ? await ImagePicker.launchCameraAsync({ mediaTypes: ["images"], quality: 0.8 })
          : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.8 });
      if (resultado.canceled || !resultado.assets[0]) return;
      setFotoNuevaUri(resultado.assets[0].uri);
      setFotoQuitada(false);
    } catch (error) {
      console.warn("[foto] selector", error);
      Alert.alert(
        "Foto",
        "No se pudo abrir la cámara o la galería. Lo que ya cargaste sigue en el formulario.",
      );
    } finally {
      auth.terminarSelectorExterno();
    }
  }

  async function guardar() {
    if (!form.tipoOperacion || guardando) return;
    setValidar(true);
    const siguientes = erroresDeFicha(form, { exigirObligatorios: true, esAlquiler });
    if (esAlquiler) {
      const { resultado } = validarAlquiler(alquiler);
      if (!resultado || Object.keys(siguientes).length) {
        setErrores(siguientes);
        Alert.alert("Revisá el alquiler", "Completá los campos marcados antes de guardar.");
        return;
      }
      await persistir({
        id,
        conservarCompra,
        persona: resultado.persona,
        alquiler: resultado.alquiler,
        propiedad: {
          ...existente,
          titulo: form.titulo.trim(),
          direccion: form.direccion.trim(),
          tipoInmueble: form.tipoInmueble,
          tipoOperacion: "alquiler",
          estadoPropiedad: "alquilada",
          moneda: alquiler.moneda,
          precioTotal: existente?.precioTotal ?? 0,
          entregaInicial: existente?.entregaInicial ?? 0,
          esFinanciado: false,
          fechaInicio: resultado.fechaInicio,
          notas: form.notas.trim(),
          contraparteId: undefined,
        },
      });
      return;
    }
    const precio = parseMonto(form.precio);
    const entrega = parseMontoOCero(form.entrega);
    const fecha = fechaCortaAISO(form.fecha);
    const cantidad = form.esFinanciado ? parseEnteroPositivo(form.cantidad, MAXIMO_CUOTAS) ?? undefined : undefined;
    const montoCuota = form.esFinanciado ? parseMonto(form.montoCuota) ?? undefined : undefined;
    const pagadas = form.esFinanciado && form.cuotasYaPagadas.trim() ? Number(form.cuotasYaPagadas) : 0;
    const caracteristicas = evaluarCaracteristicas({
      tipoInmueble: form.tipoInmueble,
      dormitorios: form.dormitorios,
      banos: form.banos,
      ambientes: form.ambientes,
      superficieTotal: form.superficieTotal,
      superficieCubierta: form.superficieCubierta,
      cochera: form.cochera,
    });
    if (
      Object.keys(siguientes).length > 0 ||
      precio == null ||
      entrega == null ||
      !fecha ||
      (form.esFinanciado && (cantidad == null || montoCuota == null || !(montoCuota > 0)))
    ) {
      setErrores(siguientes);
      return;
    }

    await persistir({
      id,
      persona: form.contraparte.trim() ? { nombre: form.contraparte.trim() } : undefined,
      propiedad: {
        titulo: form.titulo.trim(),
        direccion: form.direccion.trim(),
        tipoOperacion: form.tipoOperacion,
        estadoPropiedad: form.estadoPropiedad,
        moneda: form.moneda,
        precioTotal: precio,
        entregaInicial: entrega,
        esFinanciado: form.esFinanciado,
        cantidadCuotas: form.esFinanciado ? cantidad : undefined,
        montoCuota: form.esFinanciado ? montoCuota : undefined,
        ...(form.esFinanciado && pagadas > 0 ? { cuotasAdelantadas: pagadas } : {}),
        fechaInicio: fecha,
        notas: form.notas.trim(),
        ...caracteristicas.datos,
      },
    });
  }

  async function persistir(entrada: EntradaFicha) {
    setGuardando(true);
    let fotoCreada: string | undefined;
    try {
      let foto = fotoQuitada ? undefined : fotoGuardada;
      if (fotoNuevaUri) {
        fotoCreada = await copiarFoto(fotoNuevaUri);
        foto = fotoCreada;
      }
      await guardarPropiedad({ ...entrada, propiedad: { ...entrada.propiedad, foto } });
      if (fotoGuardada && fotoGuardada !== foto) borrarFoto(fotoGuardada);
      setFotoGuardada(foto);
      setFotoNuevaUri(null);
      setFotoQuitada(false);
      navigation.goBack();
    } catch (error) {
      if (fotoCreada) borrarFoto(fotoCreada);
      if (!(error instanceof ErrorFicha)) console.warn("[guardado] propiedad", error);
      Alert.alert(
        "No se pudo guardar",
        error instanceof ErrorFicha ? error.message : "La propiedad quedó como estaba. Si cambiaste la foto, la anterior sigue asociada.",
      );
    } finally {
      setGuardando(false);
    }
  }

  if (id && !existente) {
    return (
      <View style={estilos.base}>
        <StatusBar style="light" />
        <FondoFormulario />
        <SafeAreaView style={estilos.flex} edges={["top", "bottom", "left", "right"]}>
          <View style={estilos.contenido}>
            <Encabezado
              titulo="Editar propiedad"
              bajada="No encontramos esa ficha."
              onVolver={() => navigation.goBack()}
            />
            <View style={estilos.perdida}>
              <Text style={[tipo.cartel, estilos.perdidaTitulo]}>No encontramos esa propiedad</Text>
              <Text style={[tipo.texto, estilos.perdidaDetalle]}>Volvé al listado e intentá de nuevo.</Text>
            </View>
          </View>
        </SafeAreaView>
      </View>
    );
  }

  const tituloVivo = form.titulo.trim();
  const direccionViva = form.direccion.trim();

  return (
    <View style={estilos.base}>
      <StatusBar style="light" />
      <FondoFormulario />
      <SafeAreaView style={estilos.flex} edges={["top", "left", "right"]}>
      <KeyboardAvoidingView
        style={estilos.flex}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView
          style={estilos.flex}
          contentContainerStyle={estilos.contenido}
          keyboardShouldPersistTaps="handled"
          contentInsetAdjustmentBehavior="never"
          showsVerticalScrollIndicator={false}
        >
          <Encabezado
            titulo={editando ? "Editar propiedad" : "Agregar propiedad"}
            bajada={!form.tipoOperacion ? "Elegí el tipo de operación" : editando ? "Actualizá los datos del inmueble" : "Completá los datos del inmueble"}
            onVolver={() => navigation.goBack()}
          />
          {form.tipoOperacion ? <>
          <ChipsFicha
            etiqueta="Operación"
            valor={form.tipoOperacion}
            opciones={TIPOS_OPERACION.map((valor) => ({ valor, etiqueta: ETIQUETA_OPERACION[valor] }))}
            onChange={(valor) => {
              setCampo("tipoOperacion", valor);
              setErrores({});
              setValidar(false);
            }}
          />
          {esAlquiler && existente?.tipoOperacion === "compra" && !compraConAlquiler ? (
            <TarjetaFicha titulo="Compra existente">
              <InterruptorFicha
                etiqueta="Conservar compra en paralelo"
                valor={conservarCompra}
                onChange={setConservarCompra}
                detalle={conservarCompra
                  ? "La compra sigue a pagar. El alquiler se cobra aparte, con su propia moneda."
                  : "Se corrige la compra a alquiler. Los pagos pasan al alquiler por número de cuota."}
              />
            </TarjetaFicha>
          ) : null}
          {esAlquiler ? (
            existente?.tipoOperacion === "venta" || compraConAlquiler ? (
              <Text style={[tipo.texto, estilos.bajada]}>
                {compraConAlquiler ? "Estás editando el alquiler. La compra se conserva."
                  : "El alquiler reemplaza la venta. Los pagos se conservan por número de cuota."}
              </Text>
            ) : null
          ) : <BarraObligatorios listos={avance.listos} total={avance.total} />}

          <Seccion indice={0} preparado={definido} reducir={reducir}>
          <TarjetaFicha titulo="Foto">
            <FotoFicha
              uri={vistaFoto}
              detalle={
                <View style={estilos.vista}>
                  <Text style={[tipo.cartel, estilos.vistaTitulo, !tituloVivo && estilos.vistaVacia]} numberOfLines={2}>
                    {tituloVivo || "Sin título"}
                  </Text>
                  <Text style={[tipo.texto, estilos.vistaDireccion, !direccionViva && estilos.vistaVacia]} numberOfLines={2}>
                    {direccionViva || "Sin dirección"}
                  </Text>
                  <Text style={[tipo.semi, estilos.vistaMeta]} numberOfLines={2}>
                    {form.tipoInmueble ? ETIQUETA_INMUEBLE[form.tipoInmueble] : "Sin tipo"} · {esAlquiler
                      ? `${precioEnVivo(alquiler.mensual, alquiler.moneda)} / mes`
                      : precioEnVivo(form.precio, form.moneda)}
                  </Text>
                </View>
              }
              onCamara={() => void elegirFoto("camara")}
              onGaleria={() => void elegirFoto("galeria")}
              onQuitar={() => {
                setFotoNuevaUri(null);
                setFotoQuitada(true);
              }}
            />
          </TarjetaFicha>
          </Seccion>

          <Seccion indice={1} preparado={definido} reducir={reducir}>
          <TarjetaFicha titulo="Datos">
            <CampoFicha
              etiqueta="Título"
              icono="home-outline"
              valor={form.titulo}
              onChange={(valor) => setCampo("titulo", valor)}
              filtrar={(valor) => filtrarTituloDireccionVisible(valor, form.titulo, MAX_TITULO)}
              error={errores.titulo}
              placeholder="Casa Munro"
              maxLength={MAX_TITULO}
            />
            <CampoFicha
              etiqueta="Dirección"
              icono="location-outline"
              valor={form.direccion}
              onChange={(valor) => setCampo("direccion", valor)}
              filtrar={(valor) => filtrarTituloDireccionVisible(valor, form.direccion, MAX_DIRECCION)}
              error={errores.direccion}
              placeholder="Calle, número, localidad"
              maxLength={MAX_DIRECCION}
            />
            <ChipsFicha
              etiqueta="Tipo"
              valor={form.tipoInmueble}
              opciones={TIPOS_INMUEBLE.map((valor) => ({ valor, etiqueta: ETIQUETA_INMUEBLE[valor] }))}
              onChange={(valor) => setCampo("tipoInmueble", valor)}
            />
            {!esAlquiler ? <>
            <CampoFicha
              etiqueta={form.tipoOperacion === "compra" ? "Vendedor" : "Comprador"}
              icono="person-outline"
              valor={form.contraparte}
              onChange={(valor) => setCampo("contraparte", valor)}
              filtrar={(valor) => filtrarNombreVisible(valor, form.contraparte)}
              error={errores.contraparte}
              placeholder="Nombre y apellido"
              maxLength={MAX_NOMBRE}
            />
            <ChipsFicha
              etiqueta="Estado"
              valor={esEstadoFichaCompraVenta(form.estadoPropiedad) ? form.estadoPropiedad : undefined}
              opciones={ESTADOS_FICHA_COMPRA_VENTA.map((valor) => ({ valor, etiqueta: ETIQUETA_ESTADO_PROPIEDAD[valor] }))}
              onChange={(valor) => setCampo("estadoPropiedad", valor)}
              error={errores.estadoPropiedad}
              ayuda={
                !esEstadoFichaCompraVenta(form.estadoPropiedad)
                  ? `Esta propiedad tiene el estado ${ETIQUETA_ESTADO_PROPIEDAD[form.estadoPropiedad]}. Elegí otro para guardarla.`
                  : undefined
              }
            />
            </> : null}
            <CampoFicha
              etiqueta={esAlquiler ? "Observaciones" : "Notas"}
              icono="document-text-outline"
              valor={form.notas}
              onChange={(valor) => setCampo("notas", valor)}
              filtrar={(valor) => filtrarTextoLibreVisible(valor, form.notas, MAX_NOTAS, true)}
              error={errores.notas}
              multilinea
              placeholder="Escribano, inmobiliaria, observaciones"
              maxLength={MAX_NOTAS}
            />
          </TarjetaFicha>
          </Seccion>

          {esAlquiler ? (
            <FichaAlquiler campos={alquiler} onChange={setAlquiler} validar={validar} />
          ) : <>
          <Seccion indice={2} preparado={definido} reducir={reducir}>
          <TarjetaFicha titulo="Características">
            <Text style={[tipo.texto, estilos.opcional]}>Todas opcionales.</Text>
            {esTerreno ? null : (
              <>
                <CampoFicha
                  etiqueta="Dormitorios"
                  icono="bed-outline"
                  valor={form.dormitorios}
                  onChange={(valor) => setCampo("dormitorios", valor)}
                  limiteNumero={LIMITE_AMBIENTES}
                  error={errores.dormitorios}
                  teclado="number-pad"
                  placeholder="0"
                />
                <CampoFicha
                  etiqueta="Baños"
                  icono="water-outline"
                  valor={form.banos}
                  onChange={(valor) => setCampo("banos", valor)}
                  limiteNumero={LIMITE_AMBIENTES}
                  error={errores.banos}
                  teclado="number-pad"
                  placeholder="0"
                />
                <CampoFicha
                  etiqueta="Ambientes"
                  icono="grid-outline"
                  valor={form.ambientes}
                  onChange={(valor) => setCampo("ambientes", valor)}
                  limiteNumero={LIMITE_AMBIENTES}
                  error={errores.ambientes}
                  teclado="number-pad"
                  placeholder="0"
                />
              </>
            )}
            <CampoFicha
              etiqueta="Superficie total"
              icono="expand-outline"
              valor={form.superficieTotal}
              onChange={(valor) => setCampo("superficieTotal", valor)}
              limiteNumero={LIMITE_SUPERFICIE}
              error={errores.superficieTotal}
              teclado="decimal-pad"
              placeholder="120"
              ayuda="En m². La coma separa los decimales."
            />
            <CampoFicha
              etiqueta="Superficie cubierta"
              icono="square-outline"
              valor={form.superficieCubierta}
              onChange={(valor) => setCampo("superficieCubierta", valor)}
              limiteNumero={LIMITE_SUPERFICIE}
              error={errores.superficieCubierta}
              teclado="decimal-pad"
              placeholder="90"
              ayuda="En m²."
            />
            <InterruptorFicha
              etiqueta="Cochera"
              detalle="Marcala solo si el inmueble tiene una."
              valor={form.cochera}
              onChange={(valor) => setCampo("cochera", valor)}
            />
          </TarjetaFicha>
          </Seccion>

          <Seccion indice={3} preparado={definido} reducir={reducir}>
          <TarjetaFicha titulo="Pago">
            <ChipsFicha
              etiqueta="Moneda"
              valor={form.moneda}
              opciones={MONEDAS.map((valor) => ({ valor, etiqueta: valor }))}
              onChange={(valor) => setCampo("moneda", valor)}
            />
            <CampoFicha
              etiqueta="Precio total"
              icono="cash-outline"
              valor={form.precio}
              onChange={(valor) => setCampo("precio", valor)}
              limiteNumero={LIMITE_MONTO}
              error={errores.precio}
              teclado="decimal-pad"
              placeholder="0"
              selectTextOnFocus
              ayuda="Punto para los miles y coma para los centavos."
            />
            <CampoFicha
              etiqueta="Entrega inicial"
              icono="wallet-outline"
              valor={form.entrega}
              onChange={(valor) => setCampo("entrega", valor)}
              limiteNumero={LIMITE_MONTO}
              error={errores.entrega}
              teclado="decimal-pad"
              placeholder="0"
              selectTextOnFocus
            />
            <InterruptorFicha
              etiqueta="Financiado en cuotas"
              detalle="Las cuotas pendientes vencen cada mes a partir de la fecha que indiques."
              valor={form.esFinanciado}
              onChange={(valor) => setCampo("esFinanciado", valor)}
            />
            {form.esFinanciado ? (
              <>
                <CampoFicha
                  etiqueta="Cantidad de cuotas"
                  icono="list-outline"
                  valor={form.cantidad}
                  onChange={(valor) => setCampo("cantidad", valor)}
                  limiteNumero={LIMITE_CUOTAS}
                  error={errores.cantidad}
                  teclado="number-pad"
                  placeholder="0"
                  selectTextOnFocus
                />
                <CampoFicha
                  etiqueta="Cuotas ya pagadas"
                  icono="checkmark-circle-outline"
                  valor={form.cuotasYaPagadas}
                  onChange={(valor) => setCampo("cuotasYaPagadas", valor)}
                  limiteNumero={LIMITE_CUOTAS_PAGADAS}
                  error={errores.cuotasYaPagadas}
                  teclado="number-pad"
                  placeholder="0"
                  selectTextOnFocus
                  ayuda="Opcional. Si cargás 4 de 12, las primeras 4 quedan pagas y la fecha de abajo es el vencimiento de la cuota 5."
                />
                <CampoFicha
                  etiqueta="Monto de la cuota"
                  icono="pricetag-outline"
                  valor={form.montoCuota}
                  onChange={(valor) => setCampo("montoCuota", valor)}
                  limiteNumero={LIMITE_MONTO}
                  error={errores.montoCuota}
                  teclado="decimal-pad"
                  placeholder="0"
                  selectTextOnFocus
                />
              </>
            ) : null}
            <CampoFechaFicha
              etiqueta={form.esFinanciado ? "Próximo vencimiento de cuota" : "Fecha de la operación"}
              valor={form.fecha}
              onChange={(valor) => setCampo("fecha", valor)}
              error={errores.fecha}
              ayuda={
                form.esFinanciado
                  ? "Es la fecha de la próxima cuota pendiente a vencer. Las siguientes suman un mes."
                  : undefined
              }
            />
          </TarjetaFicha>
          </Seccion>
          </>}
          </> : <ElegirOperacion onChange={(valor) => setCampo("tipoOperacion", valor)} />}
          {existente ? (
            <ZonaCuidado
              onPress={() => {
                setFalloBorrado(false);
                setConfirmarBorrado(true);
              }}
            />
          ) : null}
        </ScrollView>

        {form.tipoOperacion ? <SafeAreaView edges={["bottom"]} style={estilos.pie}>
          <Pressable
            accessibilityRole="button"
            disabled={guardando}
            onPress={() => void guardar()}
            style={({ pressed }) => [estilos.guardar, (pressed || guardando) && estilos.guardarApagado]}
          >
            <Text style={[tipo.boton, estilos.guardarTexto]}>{guardando ? "Guardando…" : esAlquiler ? "Guardar alquiler" : "Guardar propiedad"}</Text>
          </Pressable>
        </SafeAreaView> : null}
      </KeyboardAvoidingView>
      </SafeAreaView>
      {existente ? (
        <DialogoEliminar
          visible={confirmarBorrado}
          titulo={existente.titulo}
          ocupado={borrando}
          fallo={falloBorrado}
          onCancelar={() => {
            if (!borrando) setConfirmarBorrado(false);
          }}
          onConfirmar={() => {
            setBorrando(true);
            setFalloBorrado(false);
            void eliminarPropiedad(existente.id)
              .then(() =>
                navigation.navigate("Principal", {
                  screen: "Propiedades",
                  params: { screen: "Lista", params: { aviso: "Propiedad eliminada" } },
                }),
              )
              .catch(() => {
                setFalloBorrado(true);
                setBorrando(false);
              });
          }}
        />
      ) : null}
    </View>
  );
}

function FondoFormulario() {
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <Image source={living} style={StyleSheet.absoluteFill} resizeMode="cover" accessible={false} />
      <LinearGradient
        colors={["rgba(8,10,12,0.78)", "rgba(8,10,12,0.7)", "rgba(8,10,12,0.86)"]}
        locations={[0, 0.35, 1]}
        style={StyleSheet.absoluteFill}
      />
    </View>
  );
}

function Encabezado({ titulo, bajada, onVolver }: { titulo: string; bajada: string; onVolver: () => void }) {
  return (
    <View style={estilos.encabezado}>
      <View style={estilos.flecha}>
        <Pressable onPress={onVolver} hitSlop={10} accessibilityRole="button" accessibilityLabel="Volver">
          <Ionicons name="chevron-back" size={26} color="#FFFFFF" />
        </Pressable>
      </View>
      <Text style={[tipo.titulo, estilos.titulo]} numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.7}>
        {titulo}
      </Text>
      <Text style={[tipo.texto, estilos.bajada]}>{bajada}</Text>
    </View>
  );
}

function BarraObligatorios({ listos, total }: { listos: number; total: number }) {
  const avance = total === 0 ? 0 : listos / total;
  return (
    <View
      accessibilityRole="progressbar"
      accessibilityLabel={`${listos} de ${total} datos obligatorios`}
      accessibilityValue={{ min: 0, max: total, now: listos }}
    >
      <Text style={[tipo.semi, estilos.barraCuenta]}>
        {listos} de {total}
      </Text>
      <View style={estilos.barraPista}>
        <View style={[estilos.barraRelleno, { width: `${Math.round(avance * 100)}%` }]} />
      </View>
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
  base: {
    flex: 1,
    backgroundColor: "#101214",
  },
  flex: {
    flex: 1,
  },
  contenido: {
    paddingHorizontal: 20,
    paddingBottom: espacio.xl,
    gap: espacio.lg,
  },
  encabezado: {},
  flecha: {
    height: 40,
    justifyContent: "center",
  },
  titulo: {
    color: "#FFFFFF",
    width: "100%",
  },
  bajada: {
    marginTop: 4,
    fontSize: 15,
    color: "rgba(255,255,255,0.78)",
    lineHeight: 21,
  },
  barraCuenta: {
    color: "rgba(255,255,255,0.78)",
    fontSize: 13,
    lineHeight: 18,
    marginBottom: 8,
  },
  barraPista: {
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
  vista: {
    gap: 4,
  },
  vistaTitulo: {
    color: "#FFFFFF",
  },
  vistaDireccion: {
    color: "rgba(255,255,255,0.86)",
    fontSize: 15,
    lineHeight: 21,
  },
  vistaMeta: {
    color: AMBAR,
    fontSize: 15,
    lineHeight: 21,
  },
  vistaVacia: {
    color: "rgba(255,255,255,0.55)",
  },
  perdida: {
    borderRadius: 24,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.28)",
    backgroundColor: "rgba(16,18,20,0.62)",
    padding: espacio.lg,
    gap: 8,
  },
  perdidaTitulo: {
    color: "#FFFFFF",
  },
  perdidaDetalle: {
    color: "rgba(255,255,255,0.78)",
    fontSize: 15,
    lineHeight: 21,
  },
  opcional: {
    color: "rgba(255,255,255,0.72)",
    fontSize: 13,
    marginTop: -8,
  },
  pie: {
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 12,
    backgroundColor: "rgba(16,18,20,0.92)",
  },
  guardar: {
    minHeight: 54,
    borderRadius: radio.md,
    backgroundColor: AMBAR,
    alignItems: "center",
    justifyContent: "center",
  },
  guardarApagado: {
    opacity: 0.6,
  },
  guardarTexto: {
    color: TINTA,
    fontSize: 17,
    lineHeight: 22,
  },
});
