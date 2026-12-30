import { useEffect, useRef, useState } from "react";
import {
  AccessibilityInfo,
  Alert,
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
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import {
  formatoFecha,
  formatoMoneda,
  montoAInput,
  textoPlazo,
  tituloMes,
  ETIQUETA_ESTADO_CUENTA,
  ETIQUETA_ESTADO_PROPIEDAD,
  ETIQUETA_INMUEBLE,
  ETIQUETA_OPERACION,
} from "../domain/format";
import { claveMes, diasEntre } from "../domain/fechas";
import type { CuotaOperacion } from "../domain/contratos";
import { alquilerDe, estadoAlquilerDe } from "../domain/alquileres";
import { impuestosAPagarEsteMes, textoProximoImpuesto, textosImpuestosAPagarEsteMes } from "../domain/estadoCuenta";
import { ETIQUETA_FRECUENCIA_AJUSTE, ETIQUETA_TIPO_AJUSTE } from "../domain/ajusteAlquiler";
import { ETIQUETA_FRECUENCIA, esRecurrente } from "../domain/impuestosRecurrentes";
import { useDatos } from "../context/DatosContext";
import { useCartera } from "../hooks/useCartera";
import { DialogoEliminar, ZonaCuidado } from "../components/dialogoEliminar";
import { PanelAjusteIcl } from "../components/PanelAjusteIcl";
import { AvisoPago } from "../components/piezas";
import { uriDeFoto } from "../storage/fotos";
import { tipo } from "../theme/tema";
import type { EstadoCuenta, Propiedad } from "../types/models";
import type { RootStackParamList } from "../navigation/types";

type Props = NativeStackScreenProps<RootStackParamList, "PropiedadDetalle">;

const AMBAR = "#F2B35D";
const TINTA = "#2B211C";
const living = require("../../assets/interior-living.jpg");

function useReducir() {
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

export function PropiedadDetalleScreen({ navigation, route }: Props) {
  const { datos, eliminarPropiedad, eliminarPago, setEstadoAlquiler, aplicarAjuste } = useDatos();
  const cartera = useCartera();
  const insets = useSafeAreaInsets();
  const { reducir, definido } = useReducir();
  const [panelIcl, setPanelIcl] = useState(false);
  const propiedad = datos.propiedades.find((item) => item.id === route.params.id);
  const resumen = propiedad ? cartera.porId[propiedad.id] : undefined;
  const [verCuotas, setVerCuotas] = useState(false);
  const [verProximosMeses, setVerProximosMeses] = useState(false);
  const [verPagos, setVerPagos] = useState(false);
  const [verImpuestos, setVerImpuestos] = useState(false);
  const [confirmar, setConfirmar] = useState(false);
  const [borrando, setBorrando] = useState(false);
  const [falloBorrado, setFalloBorrado] = useState(false);
  const pagadasPrevias = useRef<Set<string> | null>(null);
  const [recienPagadas, setRecienPagadas] = useState<string[]>([]);
  const firmaPagadas = resumen?.cuotas
    .filter((cuota) => cuota.pagada)
    .map((cuota) => cuota.cuotaId ?? String(cuota.numero))
    .join(",") ?? "";

  useEffect(() => {
    const actuales = new Set(firmaPagadas ? firmaPagadas.split(",") : []);
    const anteriores = pagadasPrevias.current;
    pagadasPrevias.current = actuales;
    if (!anteriores) return;
    const nuevas = [...actuales].filter((numero) => !anteriores.has(numero));
    setRecienPagadas((prev) => (prev.length === nuevas.length && prev.every((numero, indice) => numero === nuevas[indice]) ? prev : nuevas));
  }, [firmaPagadas]);

  const avisoPago = route.params.aviso ?? null;

  useEffect(() => {
    if (!avisoPago) return;
    const reloj = setTimeout(() => navigation.setParams({ aviso: undefined }), 4000);
    return () => clearTimeout(reloj);
  }, [avisoPago, navigation]);

  if (!propiedad || !resumen) {
    return (
      <View style={estilos.base}>
        <StatusBar style="light" />
        <Fondo foto={null} />
        <View style={[estilos.flex, { paddingTop: insets.top + 12, paddingHorizontal: 20 }]}>
          <Pressable onPress={() => navigation.goBack()} hitSlop={10} accessibilityRole="button" accessibilityLabel="Volver">
            <Ionicons name="chevron-back" size={26} color="#FFFFFF" />
          </Pressable>
          <View style={estilos.tarjeta}>
            <Text style={[tipo.cartel, estilos.blanco]}>No encontramos esa propiedad</Text>
            <Text style={[tipo.texto, estilos.suave]}>Puede haber sido eliminada.</Text>
          </View>
        </View>
      </View>
    );
  }

  const impuestos = datos.impuestos
    .filter((item) => item.propiedadId === propiedad.id)
    .sort((a, b) => Number(a.pagado) - Number(b.pagado) || a.fechaVencimiento.localeCompare(b.fechaVencimiento));
  const pagos = datos.pagos
    .filter((item) => item.propiedadId === propiedad.id)
    .sort((a, b) => b.fechaPago.localeCompare(a.fechaPago));
  const alquiler = alquilerDe(datos, propiedad);
  const inquilino = datos.personas.find((p) => p.id === alquiler?.personaId);
  const persona = datos.personas.find((p) => p.id === propiedad.contraparteId);
  const porCuota = new Map(resumen.cuotas.map((cuota) => [cuota.cuotaId, cuota]));
  const porImpuesto = new Map(impuestos.map((item) => [item.id, item]));
  const cuotasCompraVenta = resumen.cuotas
    .filter((cuota) => cuota.tipoOperacion !== "alquiler")
    .sort((a, b) => a.fechaVencimiento.localeCompare(b.fechaVencimiento));
  const cobrosAlquiler = resumen.cuotas
    .filter((cuota) => cuota.tipoOperacion === "alquiler")
    .sort((a, b) => a.fechaVencimiento.localeCompare(b.fechaVencimiento));
  const impagasCompraVenta = cuotasCompraVenta.filter((cuota) => !cuota.pagada);
  const cuotasVisibles = verCuotas ? cuotasCompraVenta : impagasCompraVenta.slice(0, 6);
  const mesHoy = cartera.hoy.slice(0, 7);
  const cobrosActuales = cobrosAlquiler.filter((c) => claveMes(c.fechaVencimiento) <= mesHoy);
  const cobrosFuturos = cobrosAlquiler.filter((c) => claveMes(c.fechaVencimiento) > mesHoy && !c.pagada);
  const futurosVisibles = verProximosMeses ? cobrosFuturos : cobrosFuturos.slice(0, 2);
  const cobrosVisibles = [...cobrosActuales, ...futurosVisibles];
  const pagosVisibles = verPagos ? pagos : pagos.slice(0, 3);
  const impuestosAtrasados = impuestos
    .filter((item) => !item.pagado && diasEntre(cartera.hoy, item.fechaVencimiento) < 0)
    .sort((a, b) => a.fechaVencimiento.localeCompare(b.fechaVencimiento));
  const impuestosImpagosCercanos = impuestos
    .filter((item) => !item.pagado && diasEntre(cartera.hoy, item.fechaVencimiento) >= 0)
    .sort((a, b) => a.fechaVencimiento.localeCompare(b.fechaVencimiento));
  const impuestosCortos =
    impuestos.length <= 3
      ? impuestos
      : impuestosAtrasados.length > 3
        ? impuestosAtrasados
        : [...impuestosAtrasados, ...impuestosImpagosCercanos].slice(0, 3);
  const impuestosVisibles = verImpuestos ? impuestos : impuestosCortos;
  const mostrarTodosImpuestos = impuestos.length > 3;
  const mostrarTodosPagos = pagos.length > 3;
  const fotoUri = uriDeFoto(propiedad.foto);
  const impuestosMes = impuestosAPagarEsteMes(datos.impuestos, propiedad, cartera.hoy);
  const lineasImpuestosMes = textosImpuestosAPagarEsteMes(
    impuestosMes,
    propiedad.moneda,
    formatoMoneda,
    formatoFecha,
  );
  const direccion = propiedad.direccion.trim();
  const avance = resumen.cuotasTotales > 0 ? Math.min(100, Math.round((resumen.cuotasPagadas / resumen.cuotasTotales) * 100)) : 0;
  const idPropiedad = propiedad.id;

  async function confirmarEliminar() {
    setBorrando(true);
    setFalloBorrado(false);
    try {
      await eliminarPropiedad(idPropiedad);
      navigation.navigate("Principal", {
        screen: "Propiedades",
        params: { screen: "Lista", params: { aviso: "Propiedad eliminada" } },
      });
    } catch {
      setFalloBorrado(true);
      setBorrando(false);
    }
  }

  return (
    <View style={estilos.base}>
      <StatusBar style="light" />
      <Fondo foto={fotoUri} />
      <ScrollView
        contentInsetAdjustmentBehavior="never"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[
          estilos.contenido,
          { paddingTop: insets.top + 12, paddingBottom: insets.bottom + (avisoPago ? 168 : 108) },
        ]}
      >
        <View style={estilos.barra}>
          <Pressable onPress={() => navigation.goBack()} hitSlop={10} accessibilityRole="button" accessibilityLabel="Volver">
            <Ionicons name="chevron-back" size={26} color="#FFFFFF" />
          </Pressable>
          <Pressable
            accessibilityRole="button"
            onPress={() => navigation.navigate("PropiedadForm", { id: propiedad.id })}
            style={estilos.editar}
          >
            <Text style={[tipo.boton, estilos.editarTexto]}>Editar</Text>
          </Pressable>
        </View>
        <Text style={[tipo.titulo, estilos.titulo]}>{propiedad.titulo}</Text>
        <Text style={[tipo.texto, estilos.direccion]}>{direccion || "Sin dirección"}</Text>

        <View style={estilos.tarjeta}>
          {resumen.cuotasTotales > 0 && !(alquiler && !alquiler.fechaFin) ? (
            <View style={estilos.progreso}>
              <Text style={[tipo.semi, estilos.progresoTexto]}>
                {resumen.cuotasPagadas} de {resumen.cuotasTotales}
              </Text>
              <View style={estilos.pista}>
                <View style={[estilos.relleno, { width: `${avance}%` }]} />
              </View>
            </View>
          ) : null}
          <View style={estilos.pildoras}>
            {propiedad.tipoInmueble ? <Pildora texto={ETIQUETA_INMUEBLE[propiedad.tipoInmueble]} /> : null}
            <Pildora texto={ETIQUETA_OPERACION[propiedad.tipoOperacion]} />
            {alquiler && propiedad.tipoOperacion !== "alquiler" ? <Pildora texto="Alquiler" /> : null}
            <Pildora texto={propiedad.moneda} />
            <Pildora texto={ETIQUETA_ESTADO_PROPIEDAD[propiedad.estadoPropiedad]} />
            <Pildora texto={ETIQUETA_ESTADO_CUENTA[resumen.estado]} cuenta={resumen.estado} />
          </View>
          <Rasgos propiedad={propiedad} />
        </View>

        {resumen.planIncompleto ? (
          <AvisoAmbar texto="Falta el plan de cuotas: cantidad, monto o próximo vencimiento." />
        ) : null}
        {Math.abs(resumen.diferenciaPlan) > 1 ? (
          <AvisoAmbar
            texto={`El plan de cuotas (${formatoMoneda(resumen.totalEsperadoCuotas, propiedad.moneda)}) no coincide con precio menos entrega (${formatoMoneda(resumen.montoFinanciado, propiedad.moneda)}). El saldo usa el plan de cuotas.`}
          />
        ) : null}

        {alquiler ? (
          <View style={estilos.tarjeta}>
            <Text style={[tipo.semi, estilos.seccion]}>Alquiler</Text>
            <Linea etiqueta="Inquilino" valor={inquilino?.nombre ?? "—"} />
            <Linea etiqueta="Monto mensual" valor={formatoMoneda(alquiler.montoMensual, alquiler.moneda)} />
            <Linea etiqueta="Vencimiento" valor={`Día ${alquiler.diaVencimiento}`} />
            <Linea etiqueta="Inicio" valor={formatoFecha(alquiler.fechaInicio)} />
            <Linea etiqueta="Fin" valor={alquiler.fechaFin ? formatoFecha(alquiler.fechaFin) : "Sin fecha de fin"} />
            {alquiler.depositoGarantia != null ? (
              <Linea etiqueta="Depósito" valor={formatoMoneda(alquiler.depositoGarantia, alquiler.moneda)} />
            ) : null}
            <Linea
              etiqueta="Ajuste"
              valor={ETIQUETA_FRECUENCIA_AJUSTE[alquiler.frecuenciaAjuste ?? 0]}
            />
            {(alquiler.frecuenciaAjuste ?? 0) > 0 ? (
              <Linea
                etiqueta="Tipo de ajuste"
                valor={
                  alquiler.tipoAjuste === "porcentaje"
                    ? `${ETIQUETA_TIPO_AJUSTE.porcentaje}${
                        alquiler.porcentajeAjuste != null ? ` (${alquiler.porcentajeAjuste}%)` : ""
                      }`
                    : alquiler.tipoAjuste === "manual"
                      ? ETIQUETA_TIPO_AJUSTE.manual
                      : ETIQUETA_TIPO_AJUSTE.icl
                }
              />
            ) : null}
            {(alquiler.frecuenciaAjuste ?? 0) > 0 && alquiler.fechaProximoAjuste ? (
              <Linea etiqueta="Próximo ajuste" valor={formatoFecha(alquiler.fechaProximoAjuste)} />
            ) : null}
            <Linea
              etiqueta="Estado del contrato"
              valor={
                estadoAlquilerDe(alquiler) === "pausado"
                  ? "Pausado"
                  : estadoAlquilerDe(alquiler) === "terminado"
                    ? "Terminado"
                    : "Activo"
              }
              ultima
            />
            {(alquiler.frecuenciaAjuste ?? 0) > 0 &&
            (alquiler.tipoAjuste === "icl" || alquiler.tipoAjuste == null) &&
            estadoAlquilerDe(alquiler) === "activo" ? (
              panelIcl ? (
                <PanelAjusteIcl
                  contrato={alquiler}
                  onCerrar={() => setPanelIcl(false)}
                  onAplicar={async ({ nuevoMonto, fechaAjuste }) => {
                    await aplicarAjuste({
                      contratoId: alquiler.id,
                      nuevoMonto,
                      fechaAjuste,
                      frecuenciaAjuste: alquiler.frecuenciaAjuste,
                    });
                    Alert.alert(
                      "Ajuste aplicado",
                      "Se actualizó el monto de las cuotas pendientes. Las cobradas y las vencidas no se tocaron.",
                    );
                  }}
                />
              ) : (
                <Pressable onPress={() => setPanelIcl(true)} style={estilos.accionesAlquiler}>
                  <Text style={[tipo.negrita, estilos.link]}>Calcular ajuste ICL</Text>
                </Pressable>
              )
            ) : null}
            {estadoAlquilerDe(alquiler) === "activo" ? (
              <View style={estilos.accionesAlquiler}>
                <Pressable
                  onPress={() =>
                    Alert.alert(
                      "Pausar alquiler",
                      "No se van a generar meses nuevos. Los pendientes siguen hasta que los cobres o los borres.",
                      [
                        { text: "Cancelar", style: "cancel" },
                        {
                          text: "Pausar",
                          onPress: () => void setEstadoAlquiler(alquiler.id, "pausado"),
                        },
                      ],
                    )
                  }
                >
                  <Text style={[tipo.negrita, estilos.link]}>Pausar</Text>
                </Pressable>
                <Pressable
                  onPress={() =>
                    Alert.alert(
                      "Terminar alquiler",
                      "Se deja de generar meses nuevos. El historial de cobros se conserva.",
                      [
                        { text: "Cancelar", style: "cancel" },
                        {
                          text: "Terminar",
                          style: "destructive",
                          onPress: () => void setEstadoAlquiler(alquiler.id, "terminado"),
                        },
                      ],
                    )
                  }
                >
                  <Text style={[tipo.negrita, estilos.peligro]}>Terminar</Text>
                </Pressable>
              </View>
            ) : (
              <Pressable
                onPress={() => void setEstadoAlquiler(alquiler.id, "activo")}
                style={estilos.accionesAlquiler}
              >
                <Text style={[tipo.negrita, estilos.link]}>Reactivar alquiler</Text>
              </Pressable>
            )}
          </View>
        ) : null}
        <View style={estilos.tarjeta}>
          {propiedad.tipoOperacion !== "alquiler" ? <>
            {persona ? <Linea etiqueta={propiedad.tipoOperacion === "compra" ? "Vendedor" : "Comprador"} valor={persona.nombre} /> : null}
            <Linea etiqueta="Precio" valor={formatoMoneda(propiedad.precioTotal, propiedad.moneda)} />
            <Linea etiqueta="Entrega inicial" valor={formatoMoneda(propiedad.entregaInicial, propiedad.moneda)} />
          </> : null}
          {propiedad.esFinanciado && resumen.cuotasTotales > 0 ? (
            <Linea etiqueta="Saldo de cuotas" valor={formatoMoneda(resumen.saldoCuotas, propiedad.moneda)} />
          ) : null}
          <View style={estilos.impuestosMesBloque}>
            {lineasImpuestosMes.map((linea, indice, todas) => (
              <Linea
                key={linea.etiqueta}
                etiqueta={linea.etiqueta}
                valor={linea.valor}
                ultima={indice === todas.length - 1 && !impuestosMes.proximo}
              />
            ))}
            {impuestosMes.proximo ? (
              <Text style={[tipo.texto, estilos.proximoImpuesto]}>
                {textoProximoImpuesto(impuestosMes.proximo, formatoMoneda, formatoFecha)}
              </Text>
            ) : null}
          </View>
        </View>

        {propiedad.notas.trim() ? (
          <View style={estilos.tarjeta}>
            <Text style={[tipo.semi, estilos.seccion]}>Notas</Text>
            <Text style={[tipo.texto, estilos.blanco]}>{propiedad.notas}</Text>
          </View>
        ) : null}

        {cuotasCompraVenta.length > 0 || (propiedad.esFinanciado && !alquiler) ? (
          <View style={estilos.tarjeta}>
            <Text style={[tipo.semi, estilos.seccion]}>Cuotas</Text>
            {cuotasCompraVenta.length === 0 ? (
              <Text style={[tipo.texto, estilos.suave]}>Editá la propiedad para definir cantidad, monto y próximo vencimiento de cuota.</Text>
            ) : cuotasVisibles.length === 0 ? (
              <Text style={[tipo.texto, estilos.suave]}>Todas las cuotas están pagas.</Text>
            ) : (
              cuotasVisibles.map((cuota) => (
                <FilaCuota
                  key={cuota.cuotaId ?? cuota.numero}
                  cuota={cuota}
                  hoy={cartera.hoy}
                  animar={definido && !reducir && recienPagadas.includes(cuota.cuotaId ?? String(cuota.numero))}
                  onPagar={() =>
                    navigation.navigate("PagoForm", {
                      propiedadId: propiedad.id,
                      tipo: "cuota",
                      contratoId: cuota.contratoId,
                      numeroCuota: cuota.numero,
                    })
                  }
                />
              ))
            )}
            {cuotasCompraVenta.length > 0 && (impagasCompraVenta.length > 6 || cuotasCompraVenta.some((c) => c.pagada)) ? (
              <Pressable onPress={() => setVerCuotas((valor) => !valor)}>
                <Text style={[tipo.negrita, estilos.link]}>{verCuotas ? "Ver solo pendientes" : "Ver cronograma completo"}</Text>
              </Pressable>
            ) : null}
          </View>
        ) : null}

        {cobrosAlquiler.length > 0 ? (
          <View style={estilos.tarjeta}>
            <Text style={[tipo.semi, estilos.seccion]}>Cobros por mes</Text>
            {cobrosVisibles.length === 0 ? (
              <Text style={[tipo.texto, estilos.suave]}>No hay meses para mostrar.</Text>
            ) : (
              cobrosVisibles.map((cuota) => {
                const futuro = claveMes(cuota.fechaVencimiento) > mesHoy;
                return (
                  <FilaCuota
                    key={cuota.cuotaId ?? cuota.numero}
                    cuota={cuota}
                    hoy={cartera.hoy}
                    modoAlquiler
                    proximo={futuro && !cuota.pagada}
                    animar={definido && !reducir && recienPagadas.includes(cuota.cuotaId ?? String(cuota.numero))}
                    onPagar={() =>
                      navigation.navigate("PagoForm", {
                        propiedadId: propiedad.id,
                        tipo: "cuota",
                        contratoId: cuota.contratoId,
                        numeroCuota: cuota.numero,
                      })
                    }
                    onCobrarAnticipado={
                      futuro && !cuota.pagada
                        ? () => {
                            Alert.alert(
                              "Cobrar anticipado",
                              `¿Registramos el cobro de ${tituloMes(cuota.fechaVencimiento)} antes de tiempo?`,
                              [
                                { text: "Cancelar", style: "cancel" },
                                {
                                  text: "Cobrar",
                                  onPress: () =>
                                    navigation.navigate("PagoForm", {
                                      propiedadId: propiedad.id,
                                      tipo: "cuota",
                                      contratoId: cuota.contratoId,
                                      numeroCuota: cuota.numero,
                                    }),
                                },
                              ],
                            );
                          }
                        : undefined
                    }
                  />
                );
              })
            )}
            {cobrosFuturos.length > 2 ? (
              <Pressable onPress={() => setVerProximosMeses((valor) => !valor)}>
                <Text style={[tipo.negrita, estilos.link]}>
                  {verProximosMeses ? "Ver menos meses" : "Ver próximos meses"}
                </Text>
              </Pressable>
            ) : null}
          </View>
        ) : null}

        <View style={estilos.tarjeta}>
          <Text style={[tipo.semi, estilos.seccion]}>Impuestos</Text>
          {impuestos.length === 0 ? (
            <Text style={[tipo.texto, estilos.suave]}>Todavía no hay impuestos cargados.</Text>
          ) : impuestosVisibles.length === 0 ? (
            <Text style={[tipo.texto, estilos.suave]}>No hay impuestos impagos para mostrar.</Text>
          ) : (
            impuestosVisibles.map((impuesto) => (
              <Pressable
                key={impuesto.id}
                onPress={() => navigation.navigate("ImpuestoForm", { propiedadId: propiedad.id, impuestoId: impuesto.id })}
                style={estilos.item}
              >
                <View style={estilos.flex}>
                  <View style={estilos.impuestoTituloFila}>
                    <Text style={[tipo.negrita, estilos.itemTitulo]}>{impuesto.concepto}</Text>
                    {esRecurrente(impuesto) ? (
                      <Text style={[tipo.semi, estilos.pildoraFrecuencia]}>
                        {ETIQUETA_FRECUENCIA[impuesto.frecuencia]}
                      </Text>
                    ) : null}
                  </View>
                  <Text style={[tipo.texto, estilos.suave]}>
                    {impuesto.pagado ? "Pago" : textoPlazo(impuesto.fechaVencimiento, cartera.hoy)} ·{" "}
                    {formatoFecha(impuesto.fechaVencimiento)}
                  </Text>
                </View>
                <Text style={[tipo.numero, estilos.itemMonto]}>{formatoMoneda(impuesto.monto, impuesto.moneda)}</Text>
              </Pressable>
            ))
          )}
          {mostrarTodosImpuestos ? (
            <Pressable onPress={() => setVerImpuestos((valor) => !valor)}>
              <Text style={[tipo.negrita, estilos.link]}>
                {verImpuestos ? "Ver menos impuestos" : "Ver todos los impuestos"}
              </Text>
            </Pressable>
          ) : null}
        </View>

        <View style={estilos.tarjeta}>
          <Text style={[tipo.semi, estilos.seccion]}>Pagos</Text>
          {pagos.length === 0 ? (
            <Text style={[tipo.texto, estilos.suave]}>Cuando registres un pago, queda en este historial.</Text>
          ) : (
            pagosVisibles.map((pago) => (
              <View key={pago.id} style={estilos.item}>
                <View style={estilos.flex}>
                  <Text style={[tipo.negrita, estilos.itemTitulo]}>
                    {pago.tipo === "cuota"
                      ? (() => {
                          const cuotaPago = porCuota.get(pago.cuotaId);
                          const tipoOp = cuotaPago?.tipoOperacion ?? propiedad.tipoOperacion;
                          if (tipoOp === "alquiler") {
                            return `${tituloMes(cuotaPago?.fechaVencimiento ?? pago.fechaPago)} · ${pago.medioPago}`;
                          }
                          return `${ETIQUETA_OPERACION[tipoOp]} · Cuota ${pago.numeroCuota ?? "—"} · ${pago.medioPago}`;
                        })()
                      : `Impuesto · ${pago.medioPago}`}
                  </Text>
                  <Text style={[tipo.texto, estilos.suave]}>
                    {formatoFecha(pago.fechaPago)}
                    {pago.nota ? ` · ${pago.nota}` : ""}
                  </Text>
                </View>
                <View style={estilos.lado}>
                  <Text style={[tipo.numero, estilos.itemMonto]}>
                    {formatoMoneda(
                      pago.monto,
                      pago.cuotaId
                        ? porCuota.get(pago.cuotaId)?.moneda ?? propiedad.moneda
                        : pago.impuestoId
                          ? porImpuesto.get(pago.impuestoId)?.moneda ?? propiedad.moneda
                          : propiedad.moneda,
                    )}
                  </Text>
                  <Pressable
                    onPress={() =>
                      Alert.alert("Eliminar pago", "Si era un impuesto, vuelve a figurar como impago.", [
                        { text: "Cancelar", style: "cancel" },
                        { text: "Eliminar", style: "destructive", onPress: () => void eliminarPago(pago.id) },
                      ])
                    }
                  >
                    <Text style={[tipo.negrita, estilos.peligro]}>Eliminar</Text>
                  </Pressable>
                </View>
              </View>
            ))
          )}
          {mostrarTodosPagos ? (
            <Pressable onPress={() => setVerPagos((valor) => !valor)}>
              <Text style={[tipo.negrita, estilos.link]}>{verPagos ? "Ver menos pagos" : "Ver todos los pagos"}</Text>
            </Pressable>
          ) : null}
        </View>

        <ZonaCuidado
          onPress={() => {
            setFalloBorrado(false);
            setConfirmar(true);
          }}
        />
      </ScrollView>

      <View style={[estilos.pie, { paddingBottom: Math.max(insets.bottom, 12) }]}>
        {avisoPago ? <AvisoPago texto={avisoPago} /> : null}
        <View style={estilos.pieBotones}>
          <Pressable
            accessibilityRole="button"
            onPress={() => navigation.navigate("ImpuestoForm", { propiedadId: propiedad.id })}
            style={estilos.botonImpuesto}
          >
            <Text style={[tipo.boton, estilos.botonImpuestoTexto]}>Impuesto</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            onPress={() => navigation.navigate("PagoForm", { propiedadId: propiedad.id })}
            style={estilos.botonPago}
          >
            <Text style={[tipo.boton, estilos.botonPagoTexto]}>
              {propiedad.tipoOperacion === "compra" ? (alquiler ? "Pago o cobro" : "Registrar pago") : "Registrar cobro"}
            </Text>
          </Pressable>
        </View>
      </View>

      <DialogoEliminar
        visible={confirmar}
        titulo={propiedad.titulo}
        ocupado={borrando}
        fallo={falloBorrado}
        onCancelar={() => {
          if (!borrando) setConfirmar(false);
        }}
        onConfirmar={() => void confirmarEliminar()}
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

function Pildora({ texto, cuenta }: { texto: string; cuenta?: EstadoCuenta }) {
  const atrasada = cuenta === "atrasado";
  const porVencer = cuenta === "por_vencer";
  return (
    <View style={[estilos.pildora, atrasada && estilos.pildoraAtrasada, porVencer && estilos.pildoraPorVencer]}>
      <Text style={[tipo.semi, estilos.pildoraTexto, atrasada && estilos.pildoraTextoAtrasada]}>{texto}</Text>
    </View>
  );
}

function Rasgos({ propiedad }: { propiedad: Propiedad }) {
  const rasgos: { icono: keyof typeof Ionicons.glyphMap; texto: string }[] = [];
  if (propiedad.dormitorios != null) rasgos.push({ icono: "bed-outline", texto: `${propiedad.dormitorios} dorm.` });
  if (propiedad.banos != null) rasgos.push({ icono: "water-outline", texto: `${propiedad.banos} baños` });
  if (propiedad.ambientes != null) rasgos.push({ icono: "grid-outline", texto: `${propiedad.ambientes} amb.` });
  if (propiedad.superficieTotal != null) {
    rasgos.push({ icono: "expand-outline", texto: `${montoAInput(propiedad.superficieTotal)} m²` });
  }
  if (propiedad.superficieCubierta != null) {
    rasgos.push({ icono: "square-outline", texto: `${montoAInput(propiedad.superficieCubierta)} m² cub.` });
  }
  if (rasgos.length === 0) return null;
  return (
    <View style={estilos.rasgos}>
      {rasgos.map((rasgo) => (
        <View key={rasgo.texto} style={estilos.rasgo}>
          <Ionicons name={rasgo.icono} size={16} color={AMBAR} />
          <Text style={[tipo.texto, estilos.rasgoTexto]}>{rasgo.texto}</Text>
        </View>
      ))}
    </View>
  );
}

function AvisoAmbar({ texto }: { texto: string }) {
  return (
    <View style={estilos.aviso}>
      <Ionicons name="alert-circle-outline" size={20} color={TINTA} />
      <Text style={[tipo.texto, estilos.avisoTexto]}>{texto}</Text>
    </View>
  );
}

function Linea({ etiqueta, valor, ultima = false }: { etiqueta: string; valor: string; ultima?: boolean }) {
  return (
    <View style={[estilos.linea, !ultima && estilos.lineaSeparador]}>
      <Text style={[tipo.texto, estilos.lineaEtiqueta]}>{etiqueta}</Text>
      <Text style={[tipo.numero, estilos.lineaValor]}>{valor}</Text>
    </View>
  );
}

function FilaCuota({
  cuota,
  hoy,
  animar,
  onPagar,
  modoAlquiler = false,
  proximo = false,
  onCobrarAnticipado,
}: {
  cuota: CuotaOperacion;
  hoy: string;
  animar: boolean;
  onPagar: () => void;
  modoAlquiler?: boolean;
  proximo?: boolean;
  onCobrarAnticipado?: () => void;
}) {
  const opacidad = useRef(new Animated.Value(1)).current;
  const subida = useRef(new Animated.Value(0)).current;
  const { moneda } = cuota;
  const atraso = !cuota.pagada && diasEntre(hoy, cuota.fechaVencimiento) < 0;
  const estado = cuota.pagada
    ? "Cobrado"
    : proximo
      ? "Próximo"
      : atraso
        ? "Atrasado"
        : "Por cobrar";
  const estadoCompraVenta = cuota.pagada ? "Paga" : atraso ? "Atrasada" : "Por vencer";

  useEffect(() => {
    if (!animar) return;
    opacidad.setValue(0.35);
    subida.setValue(8);
    const entrada = Animated.parallel([
      Animated.timing(opacidad, { toValue: 1, duration: 320, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
      Animated.timing(subida, { toValue: 0, duration: 320, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
    ]);
    entrada.start();
    return () => entrada.stop();
  }, [animar, opacidad, subida]);

  return (
    <Animated.View
      style={[
        estilos.item,
        proximo && estilos.itemProximo,
        { opacity: opacidad, transform: [{ translateY: subida }] },
      ]}
    >
      <View style={estilos.flex}>
        <Text style={[tipo.negrita, estilos.itemTitulo, proximo && estilos.textoProximo]}>
          {modoAlquiler || cuota.tipoOperacion === "alquiler"
            ? tituloMes(cuota.fechaVencimiento)
            : `${ETIQUETA_OPERACION[cuota.tipoOperacion]} · Cuota ${cuota.numero}`}
        </Text>
        <Text
          style={[
            tipo.semi,
            estilos.estadoCuota,
            atraso && !proximo && estilos.estadoAtrasada,
            cuota.pagada && estilos.estadoPaga,
            proximo && estilos.textoProximo,
          ]}
        >
          {modoAlquiler ? estado : estadoCompraVenta}
        </Text>
        <Text style={[tipo.texto, estilos.suave, proximo && estilos.textoProximo]}>
          {formatoFecha(cuota.fechaVencimiento)}
        </Text>
        {!cuota.pagada && cuota.montoPagado > 0 ? (
          <Text style={[tipo.semi, estilos.parcial]}>Pago parcial {formatoMoneda(cuota.montoPagado, moneda)}</Text>
        ) : null}
      </View>
      <View style={estilos.lado}>
        <Text style={[tipo.numero, estilos.itemMonto, proximo && estilos.textoProximo]}>
          {formatoMoneda(cuota.pagada ? cuota.monto : cuota.pendiente, moneda)}
        </Text>
        {!cuota.pagada && !proximo ? (
          <Pressable onPress={onPagar}>
            <Text style={[tipo.negrita, estilos.link]}>{cuota.tipoOperacion === "compra" ? "Pagar" : "Cobrar"}</Text>
          </Pressable>
        ) : null}
        {proximo && onCobrarAnticipado ? (
          <Pressable
            onPress={onCobrarAnticipado}
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel="Más opciones"
          >
            <Ionicons name="ellipsis-horizontal" size={20} color="rgba(255,255,255,0.45)" />
          </Pressable>
        ) : null}
      </View>
    </Animated.View>
  );
}

const estilos = StyleSheet.create({
  base: { flex: 1, backgroundColor: "#101214" },
  flex: { flex: 1, gap: 16 },
  contenido: { paddingHorizontal: 20, gap: 14 },
  barra: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", minHeight: 40 },
  editar: {
    minHeight: 36,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: AMBAR,
    paddingHorizontal: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  editarTexto: { color: AMBAR, fontSize: 14 },
  titulo: { color: "#FFFFFF", fontSize: 28, lineHeight: 34, width: "100%" },
  direccion: { color: "rgba(255,255,255,0.9)", fontSize: 16, lineHeight: 22, width: "100%" },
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
  seccion: { color: "rgba(255,255,255,0.72)", fontSize: 13 },
  progreso: { gap: 8 },
  progresoTexto: { color: "#FFFFFF", fontSize: 15, lineHeight: 20 },
  pista: { height: 6, borderRadius: 99, backgroundColor: "rgba(255,255,255,0.18)", overflow: "hidden" },
  relleno: { height: "100%", borderRadius: 99, backgroundColor: AMBAR },
  pildoras: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  pildora: {
    borderRadius: 999,
    backgroundColor: "rgba(255,255,255,0.14)",
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  pildoraPorVencer: { backgroundColor: "rgba(242,179,93,0.28)" },
  pildoraAtrasada: { backgroundColor: "rgba(229,115,106,0.28)" },
  pildoraTexto: { color: "#FFFFFF", fontSize: 13, lineHeight: 18 },
  pildoraTextoAtrasada: { color: "#F6D2CD" },
  rasgos: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  rasgo: { flexDirection: "row", alignItems: "center", gap: 6 },
  rasgoTexto: { color: "#FFFFFF", fontSize: 14, lineHeight: 18 },
  aviso: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
    borderRadius: 16,
    backgroundColor: "rgba(242,179,93,0.88)",
    padding: 14,
  },
  avisoTexto: { flex: 1, color: TINTA, fontSize: 14, lineHeight: 20 },
  impuestosMesBloque: { gap: 4 },
  proximoImpuesto: {
    color: "rgba(255,255,255,0.78)",
    fontSize: 14,
    lineHeight: 20,
    textAlign: "left",
    paddingBottom: 2,
  },
  linea: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12, paddingVertical: 10 },
  lineaSeparador: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: "rgba(255,255,255,0.28)" },
  lineaEtiqueta: { color: "rgba(255,255,255,0.78)", fontSize: 15, lineHeight: 20, flexShrink: 1 },
  lineaValor: { color: "#FFFFFF", fontSize: 15, lineHeight: 20, textAlign: "right" },
  accionesAlquiler: { flexDirection: "row", gap: 20, paddingTop: 4 },
  item: {
    flexDirection: "row",
    gap: 12,
    backgroundColor: "rgba(255,255,255,0.08)",
    borderRadius: 16,
    padding: 12,
  },
  itemProximo: { backgroundColor: "rgba(255,255,255,0.04)" },
  textoProximo: { color: "rgba(255,255,255,0.45)" },
  itemTitulo: { color: "#FFFFFF", fontSize: 15, lineHeight: 20 },
  impuestoTituloFila: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 },
  pildoraFrecuencia: {
    color: TINTA,
    backgroundColor: AMBAR,
    overflow: "hidden",
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 2,
    fontSize: 11,
    lineHeight: 14,
  },
  itemMonto: { color: "#FFFFFF", fontSize: 14, lineHeight: 18, textAlign: "right" },
  lado: { alignItems: "flex-end", gap: 4 },
  link: { color: AMBAR, fontSize: 14, lineHeight: 18 },
  peligro: { color: "#E5736A", fontSize: 13, lineHeight: 18 },
  parcial: { color: AMBAR, fontSize: 12, lineHeight: 16 },
  estadoCuota: { color: AMBAR, fontSize: 13, lineHeight: 18 },
  estadoPaga: { color: "rgba(255,255,255,0.78)" },
  estadoAtrasada: { color: "#F6D2CD" },
  pie: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    gap: 10,
    paddingHorizontal: 20,
    paddingTop: 12,
    backgroundColor: "rgba(16,18,20,0.92)",
  },
  pieBotones: {
    flexDirection: "row",
    gap: 10,
  },
  botonImpuesto: {
    flex: 1,
    minHeight: 52,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: AMBAR,
    backgroundColor: "rgba(16,18,20,0.62)",
    alignItems: "center",
    justifyContent: "center",
  },
  botonImpuestoTexto: { color: "#FFFFFF" },
  botonPago: {
    flex: 1,
    minHeight: 52,
    borderRadius: 16,
    backgroundColor: AMBAR,
    alignItems: "center",
    justifyContent: "center",
  },
  botonPagoTexto: { color: TINTA },
});
