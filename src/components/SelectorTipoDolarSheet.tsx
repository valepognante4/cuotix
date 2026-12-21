import { Modal, Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  ETIQUETA_CHIP_DOLAR,
  ETIQUETA_DOLAR,
  TIPOS_DOLAR_VISIBLE,
  cacheDeTipo,
  textoFechaCotizacion,
  type PreferenciasCotizacion,
  type TipoDolar,
} from "../domain/cotizacion";
import { redondearMoneda } from "../domain/format";
import { tipo } from "../theme/tema";

const AMBAR = "#F2B35D";
const TINTA = "#2B211C";

type Props = {
  visible: boolean;
  prefs: PreferenciasCotizacion;
  onClose: () => void;
  onElegir: (tipo: TipoDolar) => void;
};

export function SelectorTipoDolarSheet({ visible, prefs, onClose, onElegir }: Props) {
  const insets = useSafeAreaInsets();

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={estilos.velo} onPress={onClose} accessibilityRole="button" accessibilityLabel="Cerrar" />
      <View style={[estilos.hoja, { paddingBottom: Math.max(insets.bottom, 16) }]}>
        <View style={estilos.asa} />
        <Text style={[tipo.cartel, estilos.titulo]}>Tipo de dólar</Text>
        <Text style={[tipo.texto, estilos.ayuda]}>Se usa el precio venta para convertir los totales.</Text>
        {prefs.manualActiva ? (
          <Text style={[tipo.texto, estilos.avisoManual]}>Cotización manual activa</Text>
        ) : null}
        <View style={estilos.lista}>
          {TIPOS_DOLAR_VISIBLE.map((tipoDolar) => {
            const activo = prefs.tipo === tipoDolar;
            const cache = cacheDeTipo(prefs, tipoDolar);
            const valor = cache
              ? `$${redondearMoneda(cache.venta).toLocaleString("es-AR", {
                  minimumFractionDigits: 0,
                  maximumFractionDigits: 2,
                })} · ${textoFechaCotizacion(cache.fechaActualizacion)}`
              : "Sin valor guardado";
            return (
              <Pressable
                key={tipoDolar}
                accessibilityRole="button"
                accessibilityState={{ selected: activo }}
                onPress={() => {
                  onElegir(tipoDolar);
                  onClose();
                }}
                style={[estilos.opcion, activo && estilos.opcionActiva]}
              >
                <View style={estilos.opcionTexto}>
                  <Text style={[tipo.semi, estilos.opcionTitulo, activo && estilos.opcionTituloActivo]}>
                    {ETIQUETA_DOLAR[tipoDolar]}
                  </Text>
                  <Text style={[tipo.texto, estilos.opcionDetalle, activo && estilos.opcionDetalleActivo]}>
                    {ETIQUETA_CHIP_DOLAR[tipoDolar]} · {valor}
                  </Text>
                </View>
                {activo ? <Text style={[tipo.semi, estilos.marca]}>✓</Text> : null}
              </Pressable>
            );
          })}
        </View>
      </View>
    </Modal>
  );
}

const estilos = StyleSheet.create({
  velo: {
    ...StyleSheet.absoluteFill,
    backgroundColor: "rgba(0,0,0,0.55)",
  },
  hoja: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.28)",
    backgroundColor: "rgba(16,18,20,0.96)",
    paddingHorizontal: 20,
    paddingTop: 10,
    gap: 10,
  },
  asa: {
    alignSelf: "center",
    width: 42,
    height: 4,
    borderRadius: 2,
    backgroundColor: "rgba(255,255,255,0.35)",
    marginBottom: 4,
  },
  titulo: { color: "#FFFFFF" },
  ayuda: { color: "rgba(255,255,255,0.78)", fontSize: 13, lineHeight: 18 },
  avisoManual: {
    color: AMBAR,
    fontSize: 14,
    lineHeight: 20,
  },
  lista: { gap: 8, marginTop: 4 },
  opcion: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.22)",
    backgroundColor: "rgba(255,255,255,0.08)",
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  opcionActiva: {
    backgroundColor: AMBAR,
    borderColor: AMBAR,
  },
  opcionTexto: { flex: 1, minWidth: 0, gap: 2 },
  opcionTitulo: { color: "#FFFFFF", fontSize: 15, lineHeight: 20 },
  opcionTituloActivo: { color: TINTA },
  opcionDetalle: { color: "rgba(255,255,255,0.78)", fontSize: 12, lineHeight: 16 },
  opcionDetalleActivo: { color: "rgba(43,33,28,0.78)" },
  marca: { color: TINTA, fontSize: 18 },
});
