import type { ReactNode } from "react";
import { ScrollView, StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { useHeaderHeight } from "@react-navigation/elements";
import { SafeAreaView, useSafeAreaInsets, type Edges } from "react-native-safe-area-context";
import { colores, espacio } from "../theme/tema";
import { ALTO_MENU } from "../ui/recorrido";
import { FondoCasa, VeloFoto } from "./FondoCasa";

type Props = {
  children: ReactNode;
  scroll?: boolean;
  incluirTope?: boolean;
  /** La pantalla está sobre la barra inferior: no suma el inset del sistema y deja aire para el último elemento. */
  sobrePestanas?: boolean;
  /** Foto propia, para pantallas fuera del recorrido del menú. */
  conCasa?: boolean;
  /** Velo oscuro sobre la foto compartida del menú. */
  velo?: boolean;
  pie?: ReactNode;
  fondo?: string;
  contenidoStyle?: StyleProp<ViewStyle>;
};

export function PantallaBase({
  children,
  scroll = true,
  incluirTope = false,
  sobrePestanas = false,
  conCasa = false,
  velo = false,
  pie,
  fondo,
  contenidoStyle,
}: Props) {
  const altoEncabezado = useHeaderHeight();
  const insets = useSafeAreaInsets();
  const sobreFoto = conCasa || velo;
  const bordes: Edges = incluirTope
    ? ["top", "left", "right", "bottom"]
    : sobrePestanas
      ? ["left", "right"]
      : ["left", "right", "bottom"];
  const fondoEstilo = fondo ? { backgroundColor: fondo } : null;

  const contenido = [
    estilos.contenido,
    sobrePestanas && { paddingBottom: insets.bottom + ALTO_MENU + 28 },
    sobreFoto && { paddingTop: altoEncabezado + 16 },
    contenidoStyle,
  ];

  return (
    <SafeAreaView style={[estilos.base, fondoEstilo, sobreFoto && estilos.transparente]} edges={bordes}>
      {conCasa ? <FondoCasa /> : null}
      {velo ? <VeloFoto /> : null}
      {scroll ? (
        <ScrollView
          style={estilos.flex}
          contentContainerStyle={contenido}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {children}
        </ScrollView>
      ) : (
        <View style={[estilos.flex, contenido]}>{children}</View>
      )}
      {pie ? <View style={[estilos.pie, fondoEstilo, sobreFoto && estilos.pieCasa]}>{pie}</View> : null}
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
  transparente: {
    backgroundColor: "transparent",
  },
  pieCasa: {
    backgroundColor: "rgba(8,12,10,0.92)",
    borderTopColor: "rgba(255,255,255,0.18)",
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
