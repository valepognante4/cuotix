import { useEffect, useRef, useState } from "react";
import { AccessibilityInfo, Animated, Easing, Modal, Pressable, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { formatoMoneda, tituloAvisoPago } from "../domain/format";
import { tipo } from "../theme/tema";
import type { Moneda } from "../types/models";

const AMBAR = "#F2B35D";
const TINTA = "#2B211C";
const CIERRE_MS = 4000;

export type DatosAvisoPago = {
  cobro: boolean;
  monto: number;
  moneda: Moneda;
  concepto: string;
  propiedad: string;
};

export function DialogoPagoRegistrado({
  datos,
  onCerrar,
}: {
  datos: DatosAvisoPago | null;
  onCerrar: () => void;
}) {
  const [reducir, setReducir] = useState(false);
  const escala = useRef(new Animated.Value(0.72)).current;
  const opacidad = useRef(new Animated.Value(0)).current;
  const cerrado = useRef(false);
  const onCerrarRef = useRef(onCerrar);
  onCerrarRef.current = onCerrar;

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

  useEffect(() => {
    if (!datos) {
      cerrado.current = false;
      return;
    }
    cerrado.current = false;
    if (reducir) {
      escala.setValue(1);
      opacidad.setValue(1);
      return;
    }
    escala.setValue(0.72);
    opacidad.setValue(0);
    Animated.parallel([
      Animated.timing(opacidad, {
        toValue: 1,
        duration: 280,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.spring(escala, {
        toValue: 1,
        friction: 7,
        tension: 80,
        useNativeDriver: true,
      }),
    ]).start();
  }, [datos, escala, opacidad, reducir]);

  useEffect(() => {
    if (!datos) return;
    const reloj = setTimeout(() => {
      if (cerrado.current) return;
      cerrado.current = true;
      onCerrarRef.current();
    }, CIERRE_MS);
    return () => clearTimeout(reloj);
  }, [datos]);

  function cerrar() {
    if (cerrado.current) return;
    cerrado.current = true;
    onCerrar();
  }

  return (
    <Modal visible={datos != null} transparent animationType={reducir ? "none" : "fade"} onRequestClose={cerrar}>
      <View style={estilos.fondo}>
        <View style={estilos.caja} accessibilityLiveRegion="polite">
          <Animated.View style={[estilos.tilde, { opacity: opacidad, transform: [{ scale: escala }] }]}>
            <Ionicons name="checkmark" size={52} color={TINTA} />
          </Animated.View>
          <Text style={[tipo.cartel, estilos.titulo]}>{tituloAvisoPago(datos?.cobro === true)}</Text>
          {datos ? (
            <>
              <Text style={[tipo.numero, estilos.monto]}>{formatoMoneda(datos.monto, datos.moneda)}</Text>
              <Text style={[tipo.semi, estilos.concepto]}>{datos.concepto}</Text>
              <Text style={[tipo.texto, estilos.propiedad]}>{datos.propiedad}</Text>
            </>
          ) : null}
          <Pressable accessibilityRole="button" onPress={cerrar} style={({ pressed }) => [estilos.boton, pressed && estilos.presionada]}>
            <Text style={[tipo.boton, estilos.botonTexto]}>Listo</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const estilos = StyleSheet.create({
  fondo: {
    flex: 1,
    backgroundColor: "rgba(8,10,12,0.72)",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 28,
  },
  caja: {
    width: "100%",
    maxWidth: 360,
    borderRadius: 28,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.28)",
    backgroundColor: "rgba(16,18,20,0.96)",
    paddingHorizontal: 24,
    paddingTop: 28,
    paddingBottom: 22,
    alignItems: "center",
    gap: 8,
  },
  tilde: {
    width: 88,
    height: 88,
    borderRadius: 44,
    backgroundColor: AMBAR,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 8,
  },
  titulo: {
    color: "#FFFFFF",
    textAlign: "center",
    fontSize: 26,
    lineHeight: 32,
  },
  monto: {
    color: AMBAR,
    fontSize: 28,
    lineHeight: 34,
    marginTop: 6,
    textAlign: "center",
  },
  concepto: {
    color: "#FFFFFF",
    fontSize: 16,
    lineHeight: 22,
    textAlign: "center",
  },
  propiedad: {
    color: "rgba(255,255,255,0.78)",
    fontSize: 14,
    lineHeight: 20,
    textAlign: "center",
    marginBottom: 8,
  },
  boton: {
    alignSelf: "stretch",
    minHeight: 52,
    borderRadius: 16,
    backgroundColor: AMBAR,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 8,
  },
  botonTexto: { color: TINTA },
  presionada: { opacity: 0.82 },
});
