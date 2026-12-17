import { Pressable, StyleSheet, Text, View } from "react-native";
import type { CompositeScreenProps } from "@react-navigation/native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { proximosVencimientos } from "../domain/estadoCuenta";
import { formatoFecha, formatoMoneda, textoPlazo } from "../domain/format";
import { useDatos } from "../context/DatosContext";
import { useCartera } from "../hooks/useCartera";
import { PantallaBase } from "../components/PantallaBase";
import { Vacio } from "../components/piezas";
import { colores, composicion, espacio, tipo, vidrioBorde, vidrioFondo } from "../theme/tema";
import type { RootStackParamList, VencimientosStackParamList } from "../navigation/types";

type Props = CompositeScreenProps<
  NativeStackScreenProps<VencimientosStackParamList, "Lista">,
  NativeStackScreenProps<RootStackParamList>
>;

export function VencimientosScreen({ navigation }: Props) {
  const insets = useSafeAreaInsets();
  const { datos } = useDatos();
  const cartera = useCartera();
  const items = proximosVencimientos(datos, cartera.hoy, 200);
  const cantidad = items.length === 1 ? "1 vencimiento" : `${items.length} vencimientos`;

  return (
    <PantallaBase
      sobrePestanas
      velo
      contenidoStyle={[estilos.lienzo, { paddingTop: insets.top + composicion.tituloBajoArea }]}
    >
      <Text style={[tipo.tituloPantalla, estilos.tituloPantalla]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.35}>
        Vencimientos
      </Text>
      <Text style={[tipo.semi, estilos.cantidad]}>{cantidad}</Text>
      <View style={estilos.lista}>
        {items.length === 0 ? (
          <Vacio
            vidrio
            titulo="Sin vencimientos"
            detalle="Cuando haya cuotas pendientes, van a aparecer acá ordenadas por fecha."
          />
        ) : (
          items.map((item) => (
            <Pressable
              key={`${item.propiedadId}-${item.numero}`}
              onPress={() => navigation.navigate("PropiedadDetalle", { id: item.propiedadId })}
              style={({ pressed }) => [estilos.fila, pressed && estilos.presionada]}
            >
              <View style={estilos.flex}>
                <Text style={[tipo.negrita, estilos.titulo]}>{item.titulo}</Text>
                <Text style={[tipo.texto, estilos.detalle]}>
                  Cuota {item.numero} · {item.sentido === "ingreso" ? "A cobrar" : "A pagar"}
                </Text>
                <Text style={[tipo.texto, estilos.detalle]}>
                  {formatoFecha(item.fechaVencimiento)} · {textoPlazo(item.fechaVencimiento, cartera.hoy)}
                </Text>
              </View>
              <Text style={[tipo.numero, estilos.monto]}>{formatoMoneda(item.monto, item.moneda)}</Text>
            </Pressable>
          ))
        )}
      </View>
    </PantallaBase>
  );
}

const estilos = StyleSheet.create({
  lienzo: {
    paddingTop: 0,
    paddingHorizontal: composicion.margen,
    gap: 0,
  },
  tituloPantalla: {
    color: "#FFFFFF",
    width: "100%",
  },
  cantidad: {
    marginTop: composicion.antesDelContenido,
    color: "rgba(255,255,255,0.78)",
    fontSize: 16,
    lineHeight: 22,
  },
  lista: {
    marginTop: composicion.entreCantidadYFiltros,
    gap: espacio.lg,
  },
  fila: {
    flexDirection: "row",
    alignItems: "center",
    gap: espacio.md,
    backgroundColor: vidrioFondo,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: vidrioBorde,
    padding: 16,
  },
  presionada: {
    opacity: 0.82,
  },
  flex: {
    flex: 1,
    gap: 2,
  },
  titulo: {
    color: colores.tinta,
    fontSize: 16,
    lineHeight: 22,
  },
  detalle: {
    color: colores.tintaSuave,
    fontSize: 13,
    lineHeight: 18,
  },
  monto: {
    color: colores.tinta,
    fontSize: 14,
    lineHeight: 18,
    flexShrink: 1,
    textAlign: "right",
  },
});
