import type { ReactNode } from "react";
import { ScrollView, StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { SafeAreaView, type Edges } from "react-native-safe-area-context";
import { colores, espacio } from "../theme/tema";

type Props = {
  children: ReactNode;
  scroll?: boolean;
  incluirTope?: boolean;
  /** La pantalla está sobre la barra inferior: no suma el inset del sistema y deja aire para el último elemento. */
  sobrePestanas?: boolean;
  pie?: ReactNode;
  fondo?: string;
  contenidoStyle?: StyleProp<ViewStyle>;
};

export function PantallaBase({
  children,
  scroll = true,
  incluirTope = false,
  sobrePestanas = false,
  pie,
  fondo,
  contenidoStyle,
}: Props) {
  const bordes: Edges = incluirTope
    ? ["top", "left", "right", "bottom"]
    : sobrePestanas
      ? ["left", "right"]
      : ["left", "right", "bottom"];
  const fondoEstilo = fondo ? { backgroundColor: fondo } : null;

  return (
    <SafeAreaView style={[estilos.base, fondoEstilo]} edges={bordes}>
      {scroll ? (
        <ScrollView
          style={estilos.flex}
          contentContainerStyle={[estilos.contenido, sobrePestanas && estilos.sobrePestanas, contenidoStyle]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {children}
        </ScrollView>
      ) : (
        <View style={[estilos.flex, estilos.contenido, sobrePestanas && estilos.sobrePestanas, contenidoStyle]}>
          {children}
        </View>
      )}
      {pie ? <View style={[estilos.pie, fondoEstilo]}>{pie}</View> : null}
    </SafeAreaView>
  );
}

const estilos = StyleSheet.create({
  base: {
    flex: 1,
    backgroundColor: colores.fondo,
  },
  flex: {
    flex: 1,
  },
  contenido: {
    paddingHorizontal: 20,
    paddingTop: espacio.md,
    paddingBottom: espacio.xxl,
    gap: espacio.lg,
  },
  sobrePestanas: {
    paddingBottom: 56,
  },
  pie: {
    paddingHorizontal: 20,
    paddingTop: espacio.md,
    paddingBottom: 16,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colores.linea,
    backgroundColor: colores.fondo,
    gap: espacio.sm,
  },
});
