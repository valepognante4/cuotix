import { createContext, useCallback, useContext, useEffect, useMemo, useRef, type ReactNode } from "react";
import { AccessibilityInfo, Animated, Easing, Image, StyleSheet, useWindowDimensions, View } from "react-native";

const casaNoche = require("../../assets/casa-noche.jpg");

export const APARTADOS = ["Inicio", "Propiedades", "Vencimientos", "Ajustes"] as const;
export const ALTO_MENU = 56;

type Recorrido = {
  opacidad: Animated.Value;
  subida: Animated.Value;
  pedir: (indice: number, navegar: () => void) => void;
};

const Contexto = createContext<Recorrido | null>(null);

function posicionCasa(indice: number, ancho: number): number {
  const recorrido = ancho * 0.4;
  return -indice * (recorrido / (APARTADOS.length - 1));
}

export function useRecorrido(): Recorrido {
  const valor = useContext(Contexto);
  if (!valor) throw new Error("useRecorrido debe usarse dentro del menú");
  return valor;
}

export function CapaRecorrido({ children }: { children: ReactNode }) {
  const { opacidad, subida } = useRecorrido();
  return (
    <Animated.View style={[estilos.capa, { opacity: opacidad, transform: [{ translateY: subida }] }]}>
      {children}
    </Animated.View>
  );
}

export function RecorridoProvider({ children }: { children: ReactNode }) {
  const { width, height } = useWindowDimensions();
  const ancho = useRef(width);
  ancho.current = width;
  const fotoX = useRef(new Animated.Value(0)).current;
  const fotoEscala = useRef(new Animated.Value(1)).current;
  const opacidad = useRef(new Animated.Value(1)).current;
  const subida = useRef(new Animated.Value(0)).current;
  const animacion = useRef<Animated.CompositeAnimation | null>(null);
  const destino = useRef(0);
  const fase = useRef<"idle" | "salida" | "recorrido" | "entrada">("idle");
  const alLlegar = useRef<(() => void) | null>(null);
  const reducir = useRef(false);

  useEffect(() => {
    let vigente = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((valor) => {
        if (vigente) reducir.current = valor;
      })
      .catch(() => undefined);
    const suscripcion = AccessibilityInfo.addEventListener("reduceMotionChanged", (valor) => {
      reducir.current = valor;
    });
    return () => {
      vigente = false;
      suscripcion.remove();
    };
  }, []);

  useEffect(() => {
    if (fase.current === "idle") fotoX.setValue(posicionCasa(destino.current, width));
  }, [fotoX, width]);

  const entrar = useCallback(() => {
    fase.current = "entrada";
    const suave = !reducir.current;
    subida.setValue(suave ? 18 : 0);
    const corrida = Animated.parallel([
      Animated.timing(opacidad, {
        toValue: 1,
        duration: suave ? 250 : 200,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(subida, {
        toValue: 0,
        duration: suave ? 250 : 1,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
    ]);
    animacion.current = corrida;
    corrida.start(({ finished }) => {
      if (!finished) return;
      fase.current = "idle";
    });
  }, [opacidad, subida]);

  const deslizar = useCallback(() => {
    const meta = destino.current;
    fase.current = "recorrido";
    const navegar = alLlegar.current;
    alLlegar.current = null;
    navegar?.();
    if (reducir.current) {
      fotoX.setValue(posicionCasa(meta, ancho.current));
      fotoEscala.setValue(1);
      entrar();
      return;
    }
    const corrida = Animated.parallel([
      Animated.timing(fotoX, {
        toValue: posicionCasa(meta, ancho.current),
        duration: 600,
        easing: Easing.inOut(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.sequence([
        Animated.timing(fotoEscala, {
          toValue: 1.05,
          duration: 300,
          easing: Easing.out(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(fotoEscala, {
          toValue: 1,
          duration: 300,
          easing: Easing.in(Easing.quad),
          useNativeDriver: true,
        }),
      ]),
    ]);
    animacion.current = corrida;
    corrida.start(({ finished }) => {
      if (!finished || destino.current !== meta) return;
      entrar();
    });
  }, [entrar, fotoEscala, fotoX]);

  const pedir = useCallback(
    (indice: number, navegar: () => void) => {
      if (indice === destino.current) return;
      destino.current = indice;
      alLlegar.current = navegar;
      if (fase.current === "salida") return;
      if (fase.current === "recorrido") {
        animacion.current?.stop();
        deslizar();
        return;
      }
      animacion.current?.stop();
      fase.current = "salida";
      if (reducir.current) {
        opacidad.setValue(0);
        deslizar();
        return;
      }
      const salida = Animated.timing(opacidad, {
        toValue: 0,
        duration: 150,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      });
      animacion.current = salida;
      salida.start(({ finished }) => {
        if (!finished) return;
        deslizar();
      });
    },
    [deslizar, opacidad],
  );

  const valor = useMemo(() => ({ opacidad, subida, pedir }), [opacidad, pedir, subida]);

  return (
    <Contexto.Provider value={valor}>
      <View style={estilos.base}>
        <Animated.Image
          source={casaNoche}
          resizeMode="cover"
          accessible={false}
          accessibilityIgnoresInvertColors
          style={[
            estilos.foto,
            {
              width: width * 1.4,
              height,
              transform: [{ translateX: fotoX }, { scale: fotoEscala }],
            },
          ]}
        />
        {children}
      </View>
    </Contexto.Provider>
  );
}

const estilos = StyleSheet.create({
  base: {
    flex: 1,
    backgroundColor: "#0C100E",
  },
  foto: {
    position: "absolute",
    top: 0,
    left: 0,
  },
  capa: {
    flex: 1,
  },
});
