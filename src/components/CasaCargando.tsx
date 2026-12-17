import { useEffect, useRef } from "react";
import { AccessibilityInfo, Animated, Easing, StyleSheet, View } from "react-native";
import { colores } from "../theme/tema";

const VENTANAS = 4;

export function CasaCargando() {
  const casa = useRef(new Animated.Value(1)).current;
  const luces = useRef(Array.from({ length: VENTANAS }, () => new Animated.Value(0))).current;

  useEffect(() => {
    let vigente = true;
    let corrida: Animated.CompositeAnimation | null = null;

    const encenderEnOrden = () => {
      luces.forEach((luz) => luz.setValue(0));
      corrida = Animated.sequence([
        ...luces.map((luz) =>
          Animated.timing(luz, {
            toValue: 1,
            duration: 170,
            easing: Easing.out(Easing.quad),
            useNativeDriver: true,
          }),
        ),
        Animated.parallel(
          luces.map((luz) =>
            Animated.timing(luz, {
              toValue: 0,
              duration: 120,
              easing: Easing.in(Easing.quad),
              useNativeDriver: true,
            }),
          ),
        ),
      ]);
      corrida.start(({ finished }) => {
        if (finished && vigente) encenderEnOrden();
      });
    };

    const aplicar = (reducir: boolean) => {
      corrida?.stop();
      if (!vigente) return;
      if (reducir) {
        casa.setValue(1);
        luces.forEach((luz) => luz.setValue(1));
        return;
      }
      luces.forEach((luz) => luz.setValue(0));
      encenderEnOrden();
    };

    AccessibilityInfo.isReduceMotionEnabled()
      .then(aplicar)
      .catch(() => aplicar(false));
    const suscripcion = AccessibilityInfo.addEventListener("reduceMotionChanged", aplicar);

    return () => {
      vigente = false;
      corrida?.stop();
      suscripcion.remove();
    };
  }, [casa, luces]);

  return (
    <View style={estilos.base} accessibilityRole="progressbar" accessibilityLabel="Cargando">
      <Animated.View style={[estilos.casa, { opacity: casa }]}>
        <View style={estilos.techo} />
        <View style={estilos.cuerpo}>
          <View style={estilos.ventanas}>
            {luces.map((luz, indice) => (
              <View key={indice} style={estilos.marco}>
                <Animated.View style={[estilos.luz, { opacity: luz }]} />
              </View>
            ))}
          </View>
          <View style={estilos.puerta} />
        </View>
      </Animated.View>
    </View>
  );
}

const estilos = StyleSheet.create({
  base: {
    flex: 1,
    backgroundColor: colores.fondo,
    alignItems: "center",
    justifyContent: "center",
  },
  casa: {
    alignItems: "center",
  },
  techo: {
    width: 0,
    height: 0,
    borderLeftWidth: 86,
    borderRightWidth: 86,
    borderBottomWidth: 54,
    borderLeftColor: "transparent",
    borderRightColor: "transparent",
    borderBottomColor: "#1C2830",
  },
  cuerpo: {
    width: 156,
    backgroundColor: "#1C2830",
    alignItems: "center",
    paddingTop: 18,
    paddingBottom: 0,
  },
  ventanas: {
    width: 92,
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    rowGap: 12,
  },
  marco: {
    width: 36,
    height: 32,
    borderRadius: 3,
    backgroundColor: "#0E171C",
    overflow: "hidden",
  },
  luz: {
    flex: 1,
    backgroundColor: "#F3C56B",
  },
  puerta: {
    marginTop: 16,
    width: 28,
    height: 36,
    borderTopLeftRadius: 4,
    borderTopRightRadius: 4,
    backgroundColor: "#C4A574",
  },
});
