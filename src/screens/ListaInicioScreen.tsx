import { Pressable, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useCotizacion } from "../context/CotizacionContext";
import { useDatos } from "../context/DatosContext";
import { sumarEnMoneda, textoEstadoCotizacion, totalesVista } from "../domain/cotizacion";
import {
  conceptoListaInicio,
  itemsResumenDelMes,
  resumenDelMes,
} from "../domain/estadoCuenta";
import { formatoFecha, formatoMoneda, tituloMes } from "../domain/format";
import { useCartera } from "../hooks/useCartera";
import { PantallaBase } from "../components/PantallaBase";
import { tipo } from "../theme/tema";
import type { Moneda } from "../types/models";
import type { RootStackParamList } from "../navigation/types";

type Props = NativeStackScreenProps<RootStackParamList, "ListaInicio">;

const AMBAR = "#F2B35D";
const ROJO = "#E5736A";

function formatoVista(monto: number, moneda: Moneda, aproximado: boolean): string {
  const texto = formatoMoneda(monto, moneda);
  return aproximado ? `≈ ${texto}` : texto;
}

export function ListaInicioScreen({ navigation, route }: Props) {
  const insets = useSafeAreaInsets();
  const { datos } = useDatos();
  const { cotizacion, ultimoError, prefs } = useCotizacion();
  const cartera = useCartera();
  const sentido = route.params.sentido;
  const tipoCobro = route.params.tipoCobro;
  const listas = itemsResumenDelMes(datos, cartera.hoy, cartera);
  const items =
    sentido === "pagar"
      ? listas.aPagar
      : listas.aCobrar.filter((item) => (tipoCobro ? item.tipoOperacion === tipoCobro : true));
  const mes = resumenDelMes(datos, cartera.hoy, cartera);
  const monedaVista = route.params.moneda;
  const vista = totalesVista(mes, monedaVista, cotizacion);
  const total =
    sentido === "pagar"
      ? vista.aPagar
      : tipoCobro === "venta"
        ? sumarEnMoneda(
            mes.filter((linea) => linea.ventas > 0).map((linea) => ({ monto: linea.ventas, moneda: linea.moneda })),
            monedaVista,
            cotizacion,
          )
        : tipoCobro === "alquiler"
          ? sumarEnMoneda(
              mes
                .filter((linea) => linea.alquileres > 0)
                .map((linea) => ({ monto: linea.alquileres, moneda: linea.moneda })),
              monedaVista,
              cotizacion,
            )
          : vista.aCobrar;
  const estadoCotizacion = textoEstadoCotizacion(cotizacion, ultimoError != null, prefs.tipo);
  const titulo =
    sentido === "pagar"
      ? "A pagar"
      : tipoCobro === "venta"
        ? "A cobrar por ventas"
        : tipoCobro === "alquiler"
          ? "A cobrar por alquileres"
          : "A cobrar";
  const vacio =
    sentido === "pagar"
      ? "No hay nada para pagar este mes."
      : tipoCobro === "venta"
        ? "No hay cuotas de ventas para cobrar este mes."
        : tipoCobro === "alquiler"
          ? "No hay alquileres para cobrar este mes."
          : "No hay nada para cobrar este mes.";

  return (
    <View style={estilos.base}>
      <PantallaBase conCasa scroll incluirTope contenidoStyle={{ paddingTop: insets.top + 12 }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Volver"
          onPress={() => navigation.goBack()}
          style={estilos.volver}
        >
          <Ionicons name="chevron-back" size={22} color="#FFFFFF" />
          <Text style={[tipo.semi, estilos.volverTexto]}>Inicio</Text>
        </Pressable>
        <Text style={[tipo.tituloPantalla, estilos.titulo]}>{titulo}</Text>
        <Text style={[tipo.texto, estilos.bajada]}>{tituloMes(cartera.hoy)}</Text>

        <View style={estilos.tarjeta}>
          <Text style={[tipo.semi, estilos.etiqueta]}>Total</Text>
          <Text style={[tipo.numero, estilos.total, sentido === "cobrar" && estilos.cobrar]}>
            {formatoVista(total.total, monedaVista, total.huboConversion)}
          </Text>
          {total.huboConversion ? (
            <Text style={[tipo.texto, estilos.aviso]}>
              Incluye {total.convertidos.map((item) => formatoMoneda(item.monto, item.moneda)).join(" · ")} convertidos
            </Text>
          ) : null}
          {total.omitidos.length > 0 ? (
            <Text style={[tipo.texto, estilos.aviso]}>
              Sin convertir {total.omitidos.map((item) => formatoMoneda(item.monto, item.moneda)).join(" · ")}
            </Text>
          ) : null}
          {estadoCotizacion ? <Text style={[tipo.texto, estilos.aviso]}>{estadoCotizacion}</Text> : null}
        </View>

        {items.length === 0 ? (
          <Text style={[tipo.texto, estilos.vacio]}>{vacio}</Text>
        ) : (
          items.map((item) => {
            const atrasado = item.diasHastaVencimiento < 0;
            return (
              <Pressable
                key={`${item.tipo}-${item.cuotaId ?? item.impuestoId ?? item.propiedadId}-${item.fechaVencimiento}`}
                accessibilityRole="button"
                onPress={() => navigation.navigate("PropiedadDetalle", { id: item.propiedadId })}
                style={estilos.item}
              >
                <View style={estilos.itemTexto}>
                  <Text style={[tipo.semi, estilos.propiedad]}>{item.tituloPropiedad}</Text>
                  <Text style={[tipo.texto, estilos.concepto]}>{conceptoListaInicio(item)}</Text>
                  <Text style={[tipo.texto, atrasado ? estilos.atrasado : estilos.concepto]}>
                    {atrasado ? "Atrasado · " : ""}
                    {formatoFecha(item.fechaVencimiento)}
                  </Text>
                </View>
                <View style={estilos.montoBloque}>
                  <Text style={[tipo.numero, estilos.monto]}>{formatoMoneda(item.monto, item.moneda)}</Text>
                  <Text style={[tipo.texto, estilos.moneda]}>{item.moneda}</Text>
                </View>
              </Pressable>
            );
          })
        )}
      </PantallaBase>
    </View>
  );
}

const estilos = StyleSheet.create({
  base: { flex: 1, backgroundColor: "transparent" },
  volver: { flexDirection: "row", alignItems: "center", gap: 4, alignSelf: "flex-start" },
  volverTexto: { color: "#FFFFFF", fontSize: 15 },
  titulo: { color: "#FFFFFF" },
  bajada: { color: "rgba(255,255,255,0.82)", marginTop: -8 },
  tarjeta: {
    backgroundColor: "rgba(16,18,20,0.62)",
    borderRadius: 24,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.28)",
    padding: 16,
    gap: 6,
  },
  etiqueta: { color: "rgba(255,255,255,0.78)", fontSize: 12 },
  total: { color: "#FFFFFF", fontSize: 22, lineHeight: 28 },
  cobrar: { color: AMBAR },
  linea: { color: "rgba(255,255,255,0.9)", fontSize: 14, lineHeight: 20 },
  aviso: { color: "rgba(255,255,255,0.78)", fontSize: 13, lineHeight: 18 },
  vacio: { color: "rgba(255,255,255,0.82)", fontSize: 15, lineHeight: 22 },
  item: {
    flexDirection: "row",
    gap: 12,
    backgroundColor: "rgba(16,18,20,0.62)",
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.28)",
    padding: 14,
  },
  itemTexto: { flex: 1, minWidth: 0, gap: 3 },
  propiedad: { color: "#FFFFFF", fontSize: 15, lineHeight: 20 },
  concepto: { color: "rgba(255,255,255,0.78)", fontSize: 13, lineHeight: 18 },
  atrasado: { color: ROJO, fontSize: 13, lineHeight: 18 },
  montoBloque: { alignItems: "flex-end", gap: 2 },
  monto: { color: AMBAR, fontSize: 15, lineHeight: 20 },
  moneda: { color: "rgba(255,255,255,0.72)", fontSize: 12 },
});
