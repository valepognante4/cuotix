import { useEffect, useState } from "react";
import { AccessibilityInfo, Modal, Pressable, StyleSheet, Text, View } from "react-native";
import { tipo } from "../theme/tema";

const ROJO = "#E5736A";

export function ZonaCuidado({ onPress }: { onPress: () => void }) {
  return (
    <View style={estilos.zona}>
      <Text style={[tipo.cartel, estilos.zonaTitulo]}>Zona de cuidado</Text>
      <Pressable accessibilityRole="button" onPress={onPress} style={estilos.botonZona}>
        <Text style={[tipo.boton, estilos.botonZonaTexto]}>Eliminar propiedad</Text>
      </Pressable>
    </View>
  );
}

export function DialogoEliminar({
  visible,
  titulo,
  ocupado,
  fallo,
  onCancelar,
  onConfirmar,
}: {
  visible: boolean;
  titulo: string;
  ocupado: boolean;
  fallo: boolean;
  onCancelar: () => void;
  onConfirmar: () => void;
}) {
  const [reducir, setReducir] = useState(false);

  useEffect(() => {
    let vigente = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((valor) => {
        if (vigente) setReducir(valor);
      })
      .catch(() => undefined);
    return () => {
      vigente = false;
    };
  }, []);

  return (
    <Modal visible={visible} transparent animationType={reducir ? "none" : "fade"} onRequestClose={onCancelar}>
      <View style={estilos.fondo}>
        <View style={estilos.vidrio}>
          <Text style={[tipo.cartel, estilos.pregunta]}>¿Eliminar {titulo}?</Text>
          <Text style={[tipo.texto, estilos.aviso]}>
            Se quitan también sus cuotas, pagos e impuestos. Durante unos segundos vas a poder deshacer.
          </Text>
          {fallo ? (
            <Text style={[tipo.texto, estilos.fallo]}>No se pudo eliminar. La propiedad sigue como estaba.</Text>
          ) : null}
          <View style={estilos.fila}>
            <Pressable accessibilityRole="button" disabled={ocupado} onPress={onCancelar} style={estilos.cancelar}>
              <Text style={[tipo.boton, estilos.cancelarTexto]}>Cancelar</Text>
            </Pressable>
            <Pressable accessibilityRole="button" disabled={ocupado} onPress={onConfirmar} style={estilos.eliminar}>
              <Text style={[tipo.boton, estilos.eliminarTexto]}>{ocupado ? "Eliminando…" : "Eliminar"}</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const estilos = StyleSheet.create({
  zona: {
    borderRadius: 24,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.28)",
    backgroundColor: "rgba(16,18,20,0.62)",
    padding: 16,
    gap: 12,
  },
  zonaTitulo: {
    color: "#FFFFFF",
  },
  botonZona: {
    minHeight: 48,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: ROJO,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 16,
  },
  botonZonaTexto: {
    color: ROJO,
  },
  fondo: {
    flex: 1,
    backgroundColor: "rgba(8,10,12,0.72)",
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
  },
  vidrio: {
    width: "100%",
    borderRadius: 24,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.28)",
    backgroundColor: "rgba(16,18,20,0.94)",
    padding: 20,
    gap: 14,
  },
  pregunta: {
    color: "#FFFFFF",
  },
  aviso: {
    color: "rgba(255,255,255,0.86)",
    fontSize: 15,
    lineHeight: 22,
  },
  fallo: {
    color: "#F6D2CD",
    fontSize: 14,
    lineHeight: 20,
  },
  fila: {
    flexDirection: "row",
    gap: 10,
  },
  cancelar: {
    flex: 1,
    minHeight: 48,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.28)",
    alignItems: "center",
    justifyContent: "center",
  },
  cancelarTexto: {
    color: "#FFFFFF",
  },
  eliminar: {
    flex: 1,
    minHeight: 48,
    borderRadius: 14,
    backgroundColor: ROJO,
    alignItems: "center",
    justifyContent: "center",
  },
  eliminarTexto: {
    color: "#2B211C",
  },
});
