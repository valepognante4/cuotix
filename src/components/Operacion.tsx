import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { ETIQUETA_ESTADO_CUENTA, ETIQUETA_OPERACION } from "../domain/format";
import { tipo } from "../theme/tema";
import { TIPOS_OPERACION, type EstadoCuenta, type TipoOperacion } from "../types/models";

export const COLOR_OPERACION = { compra: "#F2B35D", venta: "#91DEB9", alquiler: "#D4B5FF" } as const;
export const ICONO_OPERACION = {
  compra: "arrow-up-outline",
  venta: "arrow-down-outline",
  alquiler: "key-outline",
} as const;
const COLOR_ESTADO = { al_dia: "#91DEB9", por_vencer: "#F2B35D", atrasado: "#E5736A" } as const;
const descripciones = {
  compra: "Precio, anticipo y cuotas a pagar",
  venta: "Precio, anticipo y cuotas a cobrar",
  alquiler: "Inquilino y cobros mensuales",
};

export function ElegirOperacion({ onChange }: { onChange: (valor: TipoOperacion) => void }) {
  return (
    <>
      {TIPOS_OPERACION.map((operacion) => (
        <Pressable
          key={operacion}
          accessibilityRole="button"
          onPress={() => onChange(operacion)}
          style={({ pressed }) => [estilos.opcion, pressed && estilos.presionada]}
        >
          <Ionicons name={ICONO_OPERACION[operacion]} size={24} color="#F2B35D" />
          <View style={estilos.contenido}>
            <Text style={[tipo.cartel, estilos.titulo]}>{ETIQUETA_OPERACION[operacion]}</Text>
            <Text style={[tipo.texto, estilos.detalle]}>{descripciones[operacion]}</Text>
          </View>
          <Ionicons name="chevron-forward" color="#F2B35D" size={20} />
        </Pressable>
      ))}
    </>
  );
}

export function EtiquetaOperacion({ operacion }: { operacion: TipoOperacion }) {
  const color = COLOR_OPERACION[operacion];
  return (
    <View style={[estilos.etiqueta, { backgroundColor: `${color}1A` }]}>
      <Ionicons name={ICONO_OPERACION[operacion]} size={13} color={color} />
      <Text style={[tipo.semi, estilos.texto, { color }]}>{ETIQUETA_OPERACION[operacion]}</Text>
    </View>
  );
}

export function EtiquetaEstado({ estado }: { estado: EstadoCuenta }) {
  const color = COLOR_ESTADO[estado];
  return (
    <View style={[estilos.etiqueta, { backgroundColor: `${color}1A` }]}>
      <View style={[estilos.punto, { backgroundColor: color }]} />
      <Text style={[tipo.semi, estilos.texto, { color }]}>{ETIQUETA_ESTADO_CUENTA[estado]}</Text>
    </View>
  );
}

export function FiltroOperacion({ valor, onChange }: {
  valor: TipoOperacion | null;
  onChange: (operacion: TipoOperacion | null) => void;
}) {
  return (
    <ScrollView horizontal style={estilos.filtros} contentContainerStyle={estilos.fila} showsHorizontalScrollIndicator={false}>
      {[null, ...TIPOS_OPERACION].map((operacion) => {
        const activo = operacion === valor;
        return (
          <Pressable key={operacion ?? "todas"} onPress={() => onChange(operacion)}
            accessibilityRole="button" accessibilityState={{ selected: activo }}
            style={[estilos.chip, activo && estilos.activo]}>
            <Text style={[tipo.filtro, estilos.texto, activo && estilos.tinta]}>
              {operacion ? ETIQUETA_OPERACION[operacion] : "Todas"}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

const estilos = StyleSheet.create({
  opcion: {
    flexDirection: "row", alignItems: "center", gap: 14, padding: 20, borderRadius: 24,
    backgroundColor: "rgba(16,18,20,0.62)", borderWidth: 1, borderColor: "rgba(255,255,255,0.22)",
  },
  presionada: { borderColor: "#F2B35D" },
  contenido: { flex: 1, gap: 4 },
  titulo: { color: "#FFFFFF" },
  detalle: { color: "rgba(255,255,255,0.78)", fontSize: 13, lineHeight: 19 },
  filtros: { flexGrow: 0 },
  fila: { gap: 7 },
  chip: {
    borderRadius: 24, backgroundColor: "rgba(255,255,255,0.08)", borderWidth: 1,
    borderColor: "rgba(255,255,255,0.34)", paddingHorizontal: 14, minHeight: 36, justifyContent: "center",
  },
  activo: { backgroundColor: "#F2B35D", borderColor: "#F2B35D" },
  tinta: { color: "#2B211C" },
  etiqueta: { flexDirection: "row", alignSelf: "flex-start", alignItems: "center", gap: 4, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 16 },
  texto: { color: "#FFFFFF", fontSize: 12, lineHeight: 17 },
  punto: { width: 7, height: 7, borderRadius: 4 },
});
