import { useState } from "react";
import {
  Alert,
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
import { SafeAreaView } from "react-native-safe-area-context";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { alquilerDe } from "../domain/alquileres";
import { ErrorCobro } from "../domain/contratos";
import { MAXIMO_CUOTAS } from "../domain/cuotas";
import { hoyISO } from "../domain/fechas";
import {
  ETIQUETA_OPERACION,
  fechaCortaAISO,
  fechaISOaCorta,
  formatoFecha,
  formatoMoneda,
  montoAInput,
  parseEnteroPositivo,
  parseMonto,
  conceptoAvisoPago,
  tituloMes,
} from "../domain/format";
import { errorFecha, errorTextoLibre, filtrarTextoLibreVisible, MAX_NOTA_PAGO } from "../domain/validaciones";
import { LIMITE_MONTO, type LimiteEntradaNumerica } from "../domain/entradaNumerica";
import { useDatos } from "../context/DatosContext";
import { useCartera } from "../hooks/useCartera";
import { CampoFechaFicha, CampoFicha, ChipsFicha, TarjetaFicha } from "../components/fichaPropiedad";
import { DialogoPagoRegistrado, type DatosAvisoPago } from "../components/DialogoPagoRegistrado";
import { EtiquetaOperacion } from "../components/Operacion";
import { uriDeFoto } from "../storage/fotos";
import { tipo } from "../theme/tema";
import { MEDIOS_PAGO, TIPOS_PAGO, type TipoPago } from "../types/models";
import type { RootStackParamList } from "../navigation/types";

type Props = NativeStackScreenProps<RootStackParamList, "PagoForm">;

const AMBAR = "#F2B35D";
const TINTA = "#2B211C";
const living = require("../../assets/interior-living.jpg");

const ICONOS_MEDIO: Record<(typeof MEDIOS_PAGO)[number], keyof typeof Ionicons.glyphMap> = {
  Efectivo: "cash-outline",
  Transferencia: "swap-horizontal-outline",
  Débito: "card-outline",
  Crédito: "card",
  Otro: "ellipsis-horizontal-outline",
};

export function PagoFormScreen({ navigation, route }: Props) {
  const { datos, registrarPago } = useDatos();
  const cartera = useCartera();
  const params = route.params;
  const propiedad = datos.propiedades.find((item) => item.id === params.propiedadId);
  const todas = cartera.porId[params.propiedadId]?.cuotas ?? [];
  const [contratoId, setContratoId] = useState(() =>
    params.numeroCuota ? params.contratoId : (todas.find((item) => !item.pagada) ?? todas[0])?.contratoId,
  );
  const cuotas = todas.filter((item) => item.contratoId === contratoId);
  const planes = Array.from(new Map(todas.map((item) => [item.contratoId, item])).values());
  const limite = Math.max(MAXIMO_CUOTAS, cuotas.length);
  const impagos = datos.impuestos.filter((item) => item.propiedadId === params.propiedadId && !item.pagado);
  const cuotaInicial = params.numeroCuota ? cuotas.find((item) => item.numero === params.numeroCuota) : undefined;
  const impuestoInicial = params.impuestoId ? impagos.find((item) => item.id === params.impuestoId) : undefined;
  const proxima = cuotas.find((item) => !item.pagada);
  const alquiler = propiedad ? alquilerDe(datos, propiedad) : undefined;
  const inquilino = alquiler ? datos.personas.find((p) => p.id === alquiler.personaId) : undefined;

  const [tipoPago, setTipoPago] = useState<TipoPago>(params.tipo ?? (cuotas.length ? "cuota" : "impuesto"));
  const [numero, setNumero] = useState(params.numeroCuota ? String(params.numeroCuota) : proxima ? String(proxima.numero) : "");
  const [impuestoId, setImpuestoId] = useState(impuestoInicial?.id ?? impagos[0]?.id ?? "");
  const [monto, setMonto] = useState(() => {
    if (cuotaInicial && !cuotaInicial.pagada) return montoAInput(cuotaInicial.pendiente);
    if (impuestoInicial) return montoAInput(impuestoInicial.monto);
    if (!params.tipo && proxima) return montoAInput(proxima.pendiente);
    if (impagos[0] && !cuotas.length) return montoAInput(impagos[0].monto);
    return "";
  });
  const [fecha, setFecha] = useState(fechaISOaCorta(hoyISO()));
  const [medio, setMedio] = useState<(typeof MEDIOS_PAGO)[number]>("Transferencia");
  const [nota, setNota] = useState("");
  const [errores, setErrores] = useState<{
    numero?: string;
    impuesto?: string;
    monto?: string;
    fecha?: string;
    nota?: string;
  }>({});
  const [guardando, setGuardando] = useState(false);
  const [avisoPago, setAvisoPago] = useState<DatosAvisoPago | null>(null);

  const esAlquiler = cuotas[0]?.tipoOperacion === "alquiler" || propiedad?.tipoOperacion === "alquiler";
  const cobro = tipoPago === "cuota" && cuotas.length > 0 && cuotas[0].tipoOperacion !== "compra";
  const titulo = cobro ? "Registrar cobro" : "Registrar pago";
  const numeroCuota = parseEnteroPositivo(numero, limite);
  const cuota = numeroCuota ? cuotas.find((item) => item.numero === numeroCuota) : undefined;
  const impuesto = impagos.find((item) => item.id === impuestoId) ?? impagos[0];
  const pendienteActual =
    tipoPago === "cuota" ? (cuota && !cuota.pagada ? cuota.pendiente : undefined) : impuesto?.monto;
  const moneda =
    tipoPago === "cuota"
      ? (cuota?.moneda ?? cuotas[0]?.moneda ?? propiedad?.moneda ?? "ARS")
      : (impuesto?.moneda ?? propiedad?.moneda ?? "ARS");
  const foto = uriDeFoto(propiedad?.foto);

  function elegirCuota(valor: number) {
    const elegida = cuotas.find((item) => item.numero === valor);
    setNumero(String(valor));
    if (elegida) setMonto(montoAInput(elegida.pendiente));
    setErrores((actual) => ({ ...actual, numero: undefined }));
  }

  function montoCompleto() {
    if (pendienteActual == null) return;
    setMonto(montoAInput(pendienteActual));
    setErrores((actual) => ({ ...actual, monto: undefined }));
  }

  async function guardar() {
    if (!propiedad || guardando) return;
    const siguientes: { numero?: string; impuesto?: string; monto?: string; fecha?: string; nota?: string } = {};
    const montoNumero = parseMonto(monto);
    const fechaISO = fechaCortaAISO(fecha);
    if (montoNumero == null || montoNumero <= 0) {
      siguientes.monto = "Ingresá un monto mayor a cero, con hasta 12 dígitos y 2 decimales.";
    }
    const errorFechaPago = errorFecha(fecha);
    if (errorFechaPago) siguientes.fecha = errorFechaPago;
    const errorNota = errorTextoLibre(nota, { maximo: MAX_NOTA_PAGO, etiqueta: "la nota", multilinea: true });
    if (errorNota) siguientes.nota = errorNota;

    if (tipoPago === "cuota") {
      if (cuotas.length === 0) {
        siguientes.numero = esAlquiler
          ? "Este alquiler no tiene meses para cobrar."
          : "Esta propiedad no tiene un plan de cuotas.";
      } else if (!cuota) {
        siguientes.numero = esAlquiler ? "Ese mes no existe." : "Ese número de cuota no existe.";
      } else if (cuota.pagada) {
        siguientes.numero = esAlquiler ? "Ese mes ya está cobrado." : "Esa cuota ya está paga.";
      } else if (cuota.tipoOperacion === "alquiler" && montoNumero != null && montoNumero > cuota.pendiente) {
        siguientes.monto = "El cobro no puede superar el saldo del mes.";
      }
    }
    if (tipoPago === "impuesto" && !impuesto) siguientes.impuesto = "Elegí un impuesto impago.";

    if (Object.keys(siguientes).length > 0 || montoNumero == null || !fechaISO) {
      setErrores(siguientes);
      return;
    }
    if (tipoPago === "cuota" && (!cuota || cuota.pagada)) return;
    if (tipoPago === "impuesto" && !impuesto) return;

    setGuardando(true);
    try {
      await registrarPago({
        propiedadId: propiedad.id,
        tipo: tipoPago,
        impuestoId: tipoPago === "impuesto" ? impuesto?.id : undefined,
        cuotaId: tipoPago === "cuota" ? cuota?.cuotaId : undefined,
        numeroCuota: tipoPago === "cuota" ? cuota?.numero : undefined,
        monto: montoNumero,
        fechaPago: fechaISO,
        medioPago: medio,
        nota: nota.trim(),
      });
      setAvisoPago({
        cobro,
        monto: montoNumero,
        moneda,
        concepto: conceptoAvisoPago({
          tipo: tipoPago,
          tipoOperacion: tipoPago === "cuota" ? cuota?.tipoOperacion : undefined,
          numeroCuota: tipoPago === "cuota" ? cuota?.numero : undefined,
          fechaVencimiento: tipoPago === "cuota" ? cuota?.fechaVencimiento : undefined,
          conceptoImpuesto: tipoPago === "impuesto" ? impuesto?.concepto : undefined,
        }),
        propiedad: propiedad.titulo || "Sin título",
      });
    } catch (error) {
      if (!(error instanceof ErrorCobro)) console.warn("[guardado] pago", error);
      Alert.alert("No se pudo guardar", error instanceof ErrorCobro ? error.message : "Revisá los datos e intentá de nuevo.");
    } finally {
      setGuardando(false);
    }
  }

  if (!propiedad) {
    return (
      <View style={estilos.base}>
        <StatusBar style="light" />
        <Fondo foto={null} />
        <SafeAreaView style={estilos.flex} edges={["top", "left", "right", "bottom"]}>
          <View style={estilos.contenido}>
            <Pressable onPress={() => navigation.goBack()} hitSlop={10} accessibilityRole="button" accessibilityLabel="Volver">
              <Ionicons name="chevron-back" size={26} color="#FFFFFF" />
            </Pressable>
            <View style={estilos.tarjeta}>
              <Text style={[tipo.cartel, estilos.blanco]}>No encontramos esa propiedad</Text>
              <Text style={[tipo.texto, estilos.ayuda]}>Volvé al listado e intentá de nuevo.</Text>
            </View>
          </View>
        </SafeAreaView>
      </View>
    );
  }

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
                {titulo}
              </Text>
              <Text style={[tipo.cartel, estilos.propiedad]} numberOfLines={2}>{propiedad.titulo}</Text>
              <View style={estilos.filaMeta}>
                <EtiquetaOperacion operacion={propiedad.tipoOperacion} />
                {alquiler && propiedad.tipoOperacion !== "alquiler" ? <EtiquetaOperacion operacion="alquiler" /> : null}
              </View>
              {inquilino ? (
                <Text style={[tipo.texto, estilos.ayudaClara]}>Inquilino · {inquilino.nombre}</Text>
              ) : null}
              {pendienteActual != null ? (
                <Text style={[tipo.numero, estilos.pendiente]}>{formatoMoneda(pendienteActual, moneda)}</Text>
              ) : null}
              {pendienteActual != null ? (
                <Text style={[tipo.texto, estilos.ayudaClara]}>Monto pendiente</Text>
              ) : null}
            </View>

            <View style={estilos.segmento}>
              {TIPOS_PAGO.map((valor) => {
                const activo = tipoPago === valor;
                return (
                  <Pressable
                    key={valor}
                    accessibilityRole="button"
                    accessibilityState={{ selected: activo }}
                    onPress={() => {
                      setTipoPago(valor);
                      setErrores({});
                      if (valor === "cuota" && proxima) {
                        setNumero(String(proxima.numero));
                        setMonto(montoAInput(proxima.pendiente));
                      }
                      if (valor === "impuesto" && impagos[0]) {
                        setImpuestoId(impagos[0].id);
                        setMonto(montoAInput(impagos[0].monto));
                      }
                    }}
                    style={[estilos.segmentoItem, activo && estilos.segmentoActivo]}
                  >
                    <Text style={[tipo.semi, estilos.segmentoTexto, activo && estilos.segmentoTextoActivo]}>
                      {valor === "cuota" ? (esAlquiler ? "Mes" : "Cuota") : "Impuesto"}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            {tipoPago === "cuota" ? (
              cuotas.length > 0 ? (
                <TarjetaFicha titulo={esAlquiler ? "Mes a cobrar" : "Cuota a pagar"}>
                  {planes.length > 1 ? (
                    <ChipsFicha
                      etiqueta="Operación"
                      valor={contratoId ?? "ficha"}
                      opciones={planes.map((plan) => ({
                        valor: plan.contratoId ?? "ficha",
                        etiqueta: `${ETIQUETA_OPERACION[plan.tipoOperacion]} · ${plan.moneda}`,
                      }))}
                      onChange={(valor) => {
                        const id = valor === "ficha" ? undefined : valor;
                        const pendiente = todas.find((item) => item.contratoId === id && !item.pagada);
                        setContratoId(id);
                        setNumero(pendiente ? String(pendiente.numero) : "");
                        setMonto(pendiente ? montoAInput(pendiente.pendiente) : "");
                        setErrores({});
                      }}
                    />
                  ) : null}
                  {cuota ? (
                    <View style={estilos.resumenCuota}>
                      <Text style={[tipo.cartel, estilos.blanco]}>
                        {esAlquiler ? tituloMes(cuota.fechaVencimiento) : `Cuota ${cuota.numero}`}
                      </Text>
                      <Text style={[tipo.texto, estilos.ayudaClara]}>
                        Vence {formatoFecha(cuota.fechaVencimiento)}
                      </Text>
                      <Text style={[tipo.numero, estilos.pendienteChico]}>
                        {cuota.pagada
                          ? esAlquiler
                            ? "Ya está cobrado"
                            : "Ya está paga"
                          : `Pendiente ${formatoMoneda(cuota.pendiente, cuota.moneda)}`}
                      </Text>
                    </View>
                  ) : (
                    <Text style={[tipo.texto, estilos.ayudaClara]}>
                      {esAlquiler ? "Elegí el mes." : "Elegí el número de cuota."}
                    </Text>
                  )}
                  {proxima ? (
                    <Pressable onPress={() => elegirCuota(proxima.numero)} style={estilos.atajo}>
                      <Text style={[tipo.semi, estilos.atajoTexto]}>
                        {esAlquiler
                          ? `Próximo · ${tituloMes(proxima.fechaVencimiento)} · ${formatoFecha(proxima.fechaVencimiento)}`
                          : `Próxima impaga · cuota ${proxima.numero} · ${formatoFecha(proxima.fechaVencimiento)}`}
                      </Text>
                    </Pressable>
                  ) : (
                    <Text style={[tipo.texto, estilos.ayudaClara]}>
                      {esAlquiler ? "Todos los meses visibles están cobrados." : "Todas las cuotas del plan están pagas."}
                    </Text>
                  )}
                  {esAlquiler ? null : (
                    <CampoFicha
                      etiqueta="Número de cuota"
                      icono="list-outline"
                      valor={numero}
                      onChange={(valor) => {
                        setNumero(valor);
                        const n = parseEnteroPositivo(valor, limite);
                        const elegida = n ? cuotas.find((item) => item.numero === n) : undefined;
                        if (elegida && !elegida.pagada) setMonto(montoAInput(elegida.pendiente));
                        setErrores((actual) => ({ ...actual, numero: undefined }));
                      }}
                      limiteNumero={{
                        maximoEnteros: String(limite).length,
                        maximoDecimales: 0,
                        maximoValor: limite,
                        agruparMiles: false,
                      } satisfies LimiteEntradaNumerica}
                      teclado="number-pad"
                      error={errores.numero}
                    />
                  )}
                  {esAlquiler ? (
                    <View style={{ gap: 8 }}>
                      {cuotas
                        .filter((item) => !item.pagada)
                        .slice(0, 6)
                        .map((item) => {
                          const activo = item.numero === cuota?.numero;
                          return (
                            <Pressable
                              key={item.cuotaId ?? item.numero}
                              onPress={() => elegirCuota(item.numero)}
                              style={[estilos.atajo, activo && { borderColor: "#F2B35D" }]}
                            >
                              <Text style={[tipo.semi, estilos.atajoTexto]}>
                                {tituloMes(item.fechaVencimiento)} · {formatoMoneda(item.pendiente, item.moneda)}
                              </Text>
                            </Pressable>
                          );
                        })}
                      {errores.numero ? <Text style={[tipo.texto, { color: "#F3C2BA" }]}>{errores.numero}</Text> : null}
                    </View>
                  ) : null}
                </TarjetaFicha>
              ) : (
                <View style={estilos.tarjeta}>
                  <Text style={[tipo.texto, estilos.ayudaClara]}>
                    {esAlquiler
                      ? "Este alquiler no tiene meses para cobrar. Podés registrar un impuesto."
                      : "Esta propiedad no tiene un plan de cuotas. Podés registrar un impuesto o editar la financiación."}
                  </Text>
                </View>
              )
            ) : impagos.length === 0 ? (
              <View style={estilos.tarjeta}>
                <Text style={[tipo.texto, estilos.ayudaClara]}>No hay impuestos impagos. Agregá uno desde la propiedad.</Text>
              </View>
            ) : (
              <TarjetaFicha titulo="Impuesto">
                {impagos.map((item) => {
                  const activo = item.id === impuestoId;
                  return (
                    <Pressable
                      key={item.id}
                      onPress={() => {
                        setImpuestoId(item.id);
                        setMonto(montoAInput(item.monto));
                        setErrores((actual) => ({ ...actual, impuesto: undefined }));
                      }}
                      style={[estilos.opcion, activo && estilos.opcionActiva]}
                    >
                      <Text style={[tipo.negrita, estilos.blanco]}>{item.concepto}</Text>
                      <Text style={[tipo.texto, estilos.ayudaClara]}>
                        {formatoFecha(item.fechaVencimiento)} · {formatoMoneda(item.monto, item.moneda)}
                      </Text>
                    </Pressable>
                  );
                })}
                {errores.impuesto ? <Text style={[tipo.texto, estilos.error]}>{errores.impuesto}</Text> : null}
              </TarjetaFicha>
            )}

            <TarjetaFicha titulo="Pago">
              <CampoFicha
                etiqueta={`Monto (${moneda})`}
                icono="cash-outline"
                valor={monto}
                onChange={(valor) => {
                  setMonto(valor);
                  const numeroMonto = parseMonto(valor);
                  setErrores((actual) => ({
                    ...actual,
                    monto:
                      valor.trim() && (numeroMonto == null || numeroMonto <= 0)
                        ? "Ingresá un monto mayor a cero, con hasta 12 dígitos y 2 decimales."
                        : undefined,
                  }));
                }}
                limiteNumero={LIMITE_MONTO}
                teclado="decimal-pad"
                error={errores.monto}
                ayuda={cobro ? "Podés ingresar el total o un cobro parcial." : "Usá coma para los decimales."}
              />
              {pendienteActual != null ? (
                <Pressable accessibilityRole="button" onPress={montoCompleto} style={estilos.atajo}>
                  <Text style={[tipo.semi, estilos.atajoTexto]}>Pagar monto completo</Text>
                </Pressable>
              ) : null}
              <CampoFechaFicha
                etiqueta="Fecha de pago"
                valor={fecha}
                onChange={(valor) => {
                  setFecha(valor);
                  setErrores((actual) => ({ ...actual, fecha: undefined }));
                }}
                error={errores.fecha}
              />
              <Text style={[tipo.semi, estilos.etiquetaMedio]}>Medio de pago</Text>
              <View style={estilos.medios}>
                {MEDIOS_PAGO.map((valor) => {
                  const activo = medio === valor;
                  return (
                    <Pressable
                      key={valor}
                      accessibilityRole="button"
                      accessibilityState={{ selected: activo }}
                      onPress={() => setMedio(valor)}
                      style={[estilos.medio, activo && estilos.medioActivo]}
                    >
                      <Ionicons name={ICONOS_MEDIO[valor]} size={22} color={activo ? TINTA : AMBAR} />
                      <Text style={[tipo.semi, estilos.medioTexto, activo && estilos.medioTextoActivo]}>{valor}</Text>
                    </Pressable>
                  );
                })}
              </View>
              <CampoFicha
                etiqueta="Nota"
                icono="document-text-outline"
                valor={nota}
                onChange={(valor) => {
                  setNota(valor);
                  setErrores((actual) => ({
                    ...actual,
                    nota: errorTextoLibre(valor, { maximo: MAX_NOTA_PAGO, etiqueta: "la nota", multilinea: true }),
                  }));
                }}
                filtrar={(valor) => filtrarTextoLibreVisible(valor, nota, MAX_NOTA_PAGO, true)}
                error={errores.nota}
                maxLength={MAX_NOTA_PAGO}
                placeholder="Opcional"
              />
            </TarjetaFicha>
          </ScrollView>

          <SafeAreaView edges={["bottom"]} style={estilos.pie}>
            <Pressable
              accessibilityRole="button"
              disabled={guardando}
              onPress={() => void guardar()}
              style={({ pressed }) => [estilos.guardar, (pressed || guardando) && estilos.guardarApagado]}
            >
              <Text style={[tipo.boton, estilos.guardarTexto]}>{guardando ? "Guardando…" : titulo}</Text>
            </Pressable>
          </SafeAreaView>
        </KeyboardAvoidingView>
      </SafeAreaView>
      <DialogoPagoRegistrado
        datos={avisoPago}
        onCerrar={() => {
          setAvisoPago(null);
          navigation.goBack();
        }}
      />
    </View>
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

const estilos = StyleSheet.create({
  base: { flex: 1, backgroundColor: "#0C100E" },
  flex: { flex: 1 },
  contenido: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 24, gap: 16 },
  flecha: { marginBottom: 8, alignSelf: "flex-start" },
  titulo: { color: "#FFFFFF", marginBottom: 8 },
  propiedad: { color: "#FFFFFF" },
  filaMeta: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 8 },
  pendiente: { color: AMBAR, fontSize: 28, lineHeight: 34, marginTop: 10 },
  pendienteChico: { color: AMBAR, fontSize: 18, lineHeight: 24, marginTop: 4 },
  blanco: { color: "#FFFFFF" },
  ayuda: { color: "rgba(255,255,255,0.72)", fontSize: 14, lineHeight: 20 },
  ayudaClara: { color: "rgba(255,255,255,0.86)", fontSize: 14, lineHeight: 20 },
  tarjeta: {
    backgroundColor: "rgba(16,18,20,0.62)",
    borderRadius: 24,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.28)",
    padding: 16,
    gap: 10,
  },
  segmento: {
    flexDirection: "row",
    backgroundColor: "rgba(16,18,20,0.62)",
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.22)",
    padding: 4,
    gap: 4,
  },
  segmentoItem: {
    flex: 1,
    minHeight: 42,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  segmentoActivo: { backgroundColor: AMBAR },
  segmentoTexto: { color: "rgba(255,255,255,0.86)", fontSize: 14 },
  segmentoTextoActivo: { color: TINTA },
  resumenCuota: { gap: 2 },
  atajo: {
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "rgba(242,179,93,0.45)",
    backgroundColor: "rgba(242,179,93,0.16)",
    paddingHorizontal: 12,
    paddingVertical: 12,
  },
  atajoTexto: { color: AMBAR, fontSize: 14, lineHeight: 18 },
  opcion: {
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.22)",
    backgroundColor: "rgba(255,255,255,0.08)",
    padding: 12,
    gap: 2,
  },
  opcionActiva: { borderColor: AMBAR, backgroundColor: "rgba(242,179,93,0.16)" },
  error: { color: "#F3C2BA", fontSize: 13 },
  etiquetaMedio: { color: "rgba(255,255,255,0.88)", fontSize: 14, lineHeight: 18 },
  medios: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  medio: {
    width: "31%",
    minWidth: 96,
    flexGrow: 1,
    minHeight: 72,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.22)",
    backgroundColor: "rgba(255,255,255,0.08)",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingHorizontal: 8,
  },
  medioActivo: { backgroundColor: AMBAR, borderColor: AMBAR },
  medioTexto: { color: "#FFFFFF", fontSize: 12, lineHeight: 16, textAlign: "center" },
  medioTextoActivo: { color: TINTA },
  pie: {
    paddingHorizontal: 20,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: "rgba(255,255,255,0.12)",
    backgroundColor: "rgba(8,10,12,0.72)",
  },
  guardar: {
    minHeight: 54,
    borderRadius: 16,
    backgroundColor: AMBAR,
    alignItems: "center",
    justifyContent: "center",
  },
  guardarApagado: { opacity: 0.72 },
  guardarTexto: { color: TINTA },
});
