import { Pressable, StyleSheet, Text, View } from "react-native";
import * as Haptics from "expo-haptics";
import { colores, radio, tipo } from "../theme/tema";

type Props = {
  onTecla: (digito: string) => void;
  onBorrar: () => void;
  onBiometria?: () => void;
  deshabilitado?: boolean;
};

const FILAS = [
  ["1", "2", "3"],
  ["4", "5", "6"],
  ["7", "8", "9"],
] as const;

function pulso() {
  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
}

export function TecladoNumerico({ onTecla, onBorrar, onBiometria, deshabilitado = false }: Props) {
  function tocar(digito: string) {
    if (deshabilitado) return;
    pulso();
    onTecla(digito);
  }

  return (
    <View style={estilos.grilla}>
      {FILAS.map((fila) => (
        <View key={fila.join()} style={estilos.fila}>
          {fila.map((digito) => (
            <Tecla key={digito} etiqueta={digito} onPress={() => tocar(digito)} deshabilitado={deshabilitado} />
          ))}
        </View>
      ))}
      <View style={estilos.fila}>
        {onBiometria ? (
          <Tecla
            etiqueta="Bio"
            onPress={() => {
              if (deshabilitado) return;
              pulso();
              onBiometria();
            }}
            deshabilitado={deshabilitado}
            accesible="Desbloquear con biometría"
          />
        ) : (
          <View style={estilos.hueco} />
        )}
        <Tecla etiqueta="0" onPress={() => tocar("0")} deshabilitado={deshabilitado} />
        <Tecla
          etiqueta="⌫"
          onPress={() => {
            if (deshabilitado) return;
            pulso();
            onBorrar();
          }}
          deshabilitado={deshabilitado}
          accesible="Borrar"
        />
      </View>
    </View>
  );
}

function Tecla({
  etiqueta,
  onPress,
  deshabilitado,
  accesible,
}: {
  etiqueta: string;
  onPress: () => void;
  deshabilitado: boolean;
  accesible?: string;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accesible ?? etiqueta}
      disabled={deshabilitado}
      onPress={onPress}
      style={({ pressed }) => [estilos.tecla, pressed && estilos.teclaPresionada]}
    >
      <Text style={[tipo.numero, estilos.teclaTexto]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>
        {etiqueta}
      </Text>
    </Pressable>
  );
}

export function PuntosClave({ cantidad, total }: { cantidad: number; total: number }) {
  return (
    <View style={estilos.puntos}>
      {Array.from({ length: total }, (_, indice) => (
        <View key={indice} style={[estilos.punto, indice < cantidad && estilos.puntoLleno]} />
      ))}
    </View>
  );
}

const estilos = StyleSheet.create({
  grilla: {
    gap: 14,
    paddingHorizontal: 28,
  },
  fila: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 14,
  },
  tecla: {
    flex: 1,
    height: 68,
    borderRadius: radio.lg,
    backgroundColor: colores.tecla,
    alignItems: "center",
    justifyContent: "center",
  },
  teclaPresionada: {
    backgroundColor: colores.bloqueoLinea,
  },
  teclaTexto: {
    color: colores.bloqueoTexto,
    fontSize: 26,
    lineHeight: 32,
    textAlign: "center",
  },
  hueco: {
    flex: 1,
  },
  puntos: {
    flexDirection: "row",
    gap: 12,
    minHeight: 16,
  },
  punto: {
    width: 12,
    height: 12,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: colores.bloqueoSuave,
  },
  puntoLleno: {
    backgroundColor: colores.bloqueoTexto,
    borderColor: colores.bloqueoTexto,
  },
});
