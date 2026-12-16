import { useCallback, useLayoutEffect, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import type { CompositeScreenProps } from "@react-navigation/native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { ordenarPropiedades } from "../domain/estadoCuenta";
import { ETIQUETA_ESTADO_CUENTA } from "../domain/format";
import { useDatos } from "../context/DatosContext";
import { useCartera } from "../hooks/useCartera";
import { PantallaBase } from "../components/PantallaBase";
import { TarjetaPropiedad } from "../components/listas";
import { AccionHeader, Vacio } from "../components/piezas";
import { colores, coloresEstado, espacio, radio, vidrioBorde, vidrioFondo } from "../theme/tema";
import { ESTADOS_CUENTA, type EstadoCuenta } from "../types/models";
import type { PropiedadesStackParamList, RootStackParamList } from "../navigation/types";

type Props = CompositeScreenProps<
  NativeStackScreenProps<PropiedadesStackParamList, "Lista">,
  NativeStackScreenProps<RootStackParamList>
>;
type Filtro = "todas" | EstadoCuenta;

export function PropiedadesScreen({ navigation, route }: Props) {
  const { datos } = useDatos();
  const cartera = useCartera();
  const [filtro, setFiltro] = useState<Filtro>(route.params?.filtro ?? "todas");

  useFocusEffect(
    useCallback(() => {
      setFiltro(route.params?.filtro ?? "todas");
    }, [route.params?.filtro]),
  );

  useLayoutEffect(() => {
    navigation.setOptions({
      headerRight: () => (
        <AccionHeader etiqueta="Agregar" clara onPress={() => navigation.navigate("PropiedadForm", {})} />
      ),
    });
  }, [navigation]);

  function aplicarFiltro(siguiente: Filtro) {
    setFiltro(siguiente);
    navigation.setParams({ filtro: siguiente === "todas" ? undefined : siguiente });
  }

  const ordenadas = ordenarPropiedades(datos.propiedades, cartera.porId).filter((propiedad) => {
    if (filtro === "todas") return true;
    return cartera.porId[propiedad.id]?.estado === filtro;
  });

  return (
    <PantallaBase sobrePestanas conCasa>
      <View style={estilos.filtros}>
        <Chip etiqueta="Todas" activo={filtro === "todas"} onPress={() => aplicarFiltro("todas")} />
        {ESTADOS_CUENTA.map((estado) => (
          <Chip
            key={estado}
            etiqueta={ETIQUETA_ESTADO_CUENTA[estado]}
            activo={filtro === estado}
            color={coloresEstado(estado).texto}
            fondo={coloresEstado(estado).fondo}
            onPress={() => aplicarFiltro(estado)}
          />
        ))}
      </View>
      {datos.propiedades.length === 0 ? (
        <Vacio
          titulo="Sin propiedades"
          detalle="La primera ficha puede ser una compra financiada o una venta."
          accion="Agregar propiedad"
          vidrio
          onAccion={() => navigation.navigate("PropiedadForm", {})}
        />
      ) : ordenadas.length === 0 ? (
        <Vacio vidrio titulo="Nada en este filtro" detalle="Probá con Todas para ver el resto de la cartera." />
      ) : (
        ordenadas.map((propiedad) => (
          <TarjetaPropiedad
            key={propiedad.id}
            propiedad={propiedad}
            resumen={cartera.porId[propiedad.id]}
            onPress={() => navigation.navigate("PropiedadDetalle", { id: propiedad.id })}
          />
        ))
      )}
    </PantallaBase>
  );
}

function Chip({
  etiqueta,
  activo,
  onPress,
  color = colores.blanco,
  fondo = colores.acento,
}: {
  etiqueta: string;
  activo: boolean;
  onPress: () => void;
  color?: string;
  fondo?: string;
}) {
  return (
    <Pressable
      onPress={onPress}
      style={[estilos.chip, activo ? { backgroundColor: fondo, borderColor: fondo } : null]}
    >
      <Text style={[estilos.chipTexto, activo ? { color } : null]}>{etiqueta}</Text>
    </Pressable>
  );
}

const estilos = StyleSheet.create({
  filtros: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: espacio.sm,
  },
  chip: {
    borderRadius: radio.pill,
    borderWidth: 1,
    borderColor: vidrioBorde,
    backgroundColor: vidrioFondo,
    paddingHorizontal: 14,
    paddingVertical: 9,
  },
  chipTexto: {
    color: colores.tinta,
    fontWeight: "700",
    fontSize: 13,
  },
});
