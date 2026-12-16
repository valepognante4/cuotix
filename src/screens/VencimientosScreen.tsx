import { Pressable, StyleSheet, Text, View } from "react-native";
import type { CompositeScreenProps } from "@react-navigation/native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { proximosVencimientos } from "../domain/estadoCuenta";
import { formatoFecha, formatoMoneda, textoPlazo } from "../domain/format";
import { useDatos } from "../context/DatosContext";
import { useCartera } from "../hooks/useCartera";
import { PantallaBase } from "../components/PantallaBase";
import { Vacio } from "../components/piezas";
import { colores, espacio, vidrioBorde, vidrioFondo } from "../theme/tema";
import type { RootStackParamList, VencimientosStackParamList } from "../navigation/types";

type Props = CompositeScreenProps<
  NativeStackScreenProps<VencimientosStackParamList, "Lista">,
  NativeStackScreenProps<RootStackParamList>
>;

export function VencimientosScreen({ navigation }: Props) {
  const { datos } = useDatos();
  const cartera = useCartera();
  const items = proximosVencimientos(datos, cartera.hoy, 200);

  return (
    <PantallaBase sobrePestanas conCasa>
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
              <Text style={estilos.titulo} numberOfLines={1}>
                {item.titulo}
              </Text>
              <Text style={estilos.detalle}>
                Cuota {item.numero} · {item.sentido === "ingreso" ? "A cobrar" : "A pagar"}
              </Text>
              <Text style={estilos.detalle}>
                {formatoFecha(item.fechaVencimiento)} · {textoPlazo(item.fechaVencimiento, cartera.hoy)}
              </Text>
            </View>
            <Text style={estilos.monto}>{formatoMoneda(item.monto, item.moneda)}</Text>
          </Pressable>
        ))
      )}
    </PantallaBase>
  );
}

const estilos = StyleSheet.create({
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
    fontWeight: "700",
  },
  detalle: {
    color: colores.tintaSuave,
    fontSize: 13,
  },
  monto: {
    color: colores.tinta,
    fontSize: 14,
    fontWeight: "700",
  },
});
