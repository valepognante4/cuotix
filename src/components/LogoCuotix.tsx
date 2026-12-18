import { useEffect, useRef } from "react";
import { Animated, Easing, StyleSheet } from "react-native";
import Svg, { Circle, Path } from "react-native-svg";
import {
  LOGO_AMBAR,
  LOGO_C,
  LOGO_C_GROSOR,
  LOGO_C_LARGO,
  LOGO_GLOW_R,
  LOGO_TECHO,
  LOGO_TECHO_GROSOR,
  LOGO_VENTANA,
  LOGO_VENTANA_CX,
  LOGO_VENTANA_CY,
  LOGO_VENTANA_R,
  LOGO_VIEWBOX,
} from "../ui/logoCuotix";

const AnimatedPath = Animated.createAnimatedComponent(Path);
const AnimatedCircle = Animated.createAnimatedComponent(Circle);

type Props = {
  alto?: number;
  /** Traza la C (~700 ms) y después enciende la ventana. */
  dibujar?: boolean;
  /** Enciende la ventana con un brillo suave. */
  encender?: boolean;
  /** Incrementar para un sacudón. */
  sacudir?: number;
  reducir?: boolean;
  onFin?: () => void;
};

export function LogoCuotix({
  alto = 96,
  dibujar = false,
  encender = false,
  sacudir = 0,
  reducir = false,
  onFin,
}: Props) {
  const animarTrazo = dibujar && !reducir;
  const animarVentana = (dibujar || encender) && !reducir;
  const trazo = useRef(new Animated.Value(animarTrazo ? 1 : 0)).current;
  const techo = useRef(new Animated.Value(animarTrazo ? 0 : 1)).current;
  const ventana = useRef(new Animated.Value(animarVentana ? 0 : 1)).current;
  const brillo = useRef(new Animated.Value(animarVentana ? 0 : 0.35)).current;
  const golpe = useRef(new Animated.Value(0)).current;
  const termino = useRef(false);
  const onFinRef = useRef(onFin);
  onFinRef.current = onFin;

  useEffect(() => {
    function avisar() {
      if (onFinRef.current && !termino.current) {
        termino.current = true;
        onFinRef.current();
      }
    }

    if (reducir || (!dibujar && !encender)) {
      trazo.setValue(0);
      techo.setValue(1);
      ventana.setValue(1);
      brillo.setValue(0.35);
      avisar();
      return;
    }

    const avisos: Animated.CompositeAnimation[] = [];
    if (dibujar) {
      avisos.push(
        Animated.parallel([
          Animated.timing(trazo, {
            toValue: 0,
            duration: 700,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: false,
          }),
          Animated.timing(techo, {
            toValue: 1,
            duration: 200,
            delay: 500,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: false,
          }),
        ]),
      );
    }
    avisos.push(
      Animated.parallel([
        Animated.timing(ventana, {
          toValue: 1,
          duration: 260,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: false,
        }),
        Animated.sequence([
          Animated.timing(brillo, {
            toValue: 0.7,
            duration: 180,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: false,
          }),
          Animated.timing(brillo, {
            toValue: 0.35,
            duration: 320,
            easing: Easing.inOut(Easing.quad),
            useNativeDriver: false,
          }),
        ]),
      ]),
    );

    const corrida = Animated.sequence(avisos);
    corrida.start(({ finished }) => {
      if (finished) avisar();
    });
    return () => corrida.stop();
  }, [brillo, dibujar, encender, reducir, techo, trazo, ventana]);

  useEffect(() => {
    if (!sacudir || reducir) return;
    golpe.setValue(0);
    const corrida = Animated.sequence([
      Animated.timing(golpe, { toValue: 8, duration: 45, easing: Easing.linear, useNativeDriver: true }),
      Animated.timing(golpe, { toValue: -8, duration: 45, easing: Easing.linear, useNativeDriver: true }),
      Animated.timing(golpe, { toValue: 6, duration: 45, easing: Easing.linear, useNativeDriver: true }),
      Animated.timing(golpe, { toValue: -6, duration: 45, easing: Easing.linear, useNativeDriver: true }),
      Animated.timing(golpe, { toValue: 0, duration: 50, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
    ]);
    corrida.start();
    return () => corrida.stop();
  }, [golpe, reducir, sacudir]);

  const offset = trazo.interpolate({
    inputRange: [0, 1],
    outputRange: [0, LOGO_C_LARGO],
  });

  return (
    <Animated.View
      accessible
      accessibilityRole="image"
      accessibilityLabel="Cuotix"
      style={{ width: alto, height: alto, transform: [{ translateX: golpe }] }}
    >
      <Svg width={alto} height={alto} viewBox={LOGO_VIEWBOX}>
        <AnimatedPath
          d={LOGO_C}
          stroke={LOGO_AMBAR}
          strokeWidth={LOGO_C_GROSOR}
          strokeLinecap="round"
          fill="none"
          strokeDasharray={[LOGO_C_LARGO, LOGO_C_LARGO]}
          strokeDashoffset={offset}
        />
        <AnimatedPath
          d={LOGO_TECHO}
          stroke={LOGO_AMBAR}
          strokeWidth={LOGO_TECHO_GROSOR}
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
          opacity={techo}
        />
        <AnimatedCircle
          cx={LOGO_VENTANA_CX}
          cy={LOGO_VENTANA_CY}
          r={LOGO_GLOW_R}
          fill={LOGO_VENTANA}
          opacity={brillo}
        />
        <AnimatedCircle
          cx={LOGO_VENTANA_CX}
          cy={LOGO_VENTANA_CY}
          r={LOGO_VENTANA_R}
          fill={LOGO_VENTANA}
          opacity={ventana}
        />
      </Svg>
    </Animated.View>
  );
}

export function SplashCuotix({
  jugar,
  reducir,
  onFin,
}: {
  jugar: boolean;
  reducir: boolean;
  onFin: () => void;
}) {
  const velo = useRef(new Animated.Value(1)).current;
  const cerro = useRef(false);

  function cerrar() {
    if (cerro.current) return;
    cerro.current = true;
    if (reducir) {
      velo.setValue(0);
      onFin();
      return;
    }
    Animated.timing(velo, {
      toValue: 0,
      duration: 220,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start(({ finished }) => {
      if (finished) onFin();
    });
  }

  return (
    <Animated.View pointerEvents="auto" style={[StyleSheet.absoluteFill, estilos.splash, { opacity: velo }]}>
      {jugar ? <LogoCuotix alto={168} dibujar encender reducir={reducir} onFin={cerrar} /> : null}
    </Animated.View>
  );
}

const estilos = StyleSheet.create({
  splash: {
    backgroundColor: "#1F1A16",
    alignItems: "center",
    justifyContent: "center",
    zIndex: 40,
  },
});
