import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { AccessibilityInfo, Animated, Easing, StyleSheet, View } from "react-native";

const FOTOS = [
  require("../../assets/casa-noche.jpg"),
  require("../../assets/interior-living.jpg"),
  require("../../assets/interior-escritorio.jpg"),
  require("../../assets/interior-cocina.jpg"),
];

export const APARTADOS = ["Inicio", "Propiedades", "Vencimientos", "Ajustes"] as const;
export const ALTO_MENU = 56;

const PUERTA_MS = 480;
const ENTRADA_MS = 200;

type Recorrido = {
  opacidad: Animated.Value;
  asentado: boolean;
  pedir: (indice: number, navegar?: () => void) => void;
};

type CapaFoto = {
  opacidad: Animated.Value;
  escala: Animated.Value;
};

const Contexto = createContext<Recorrido | null>(null);

export function useRecorrido(): Recorrido {
  const valor = useContext(Contexto);
  if (!valor) throw new Error("useRecorrido debe usarse dentro del menú");
  return valor;
}

export function CapaRecorrido({ children }: { children: ReactNode }) {
  const { opacidad } = useRecorrido();
  return <Animated.View style={[estilos.capa, { opacity: opacidad }]}>{children}</Animated.View>;
}

function pesoFoto(indice: number, orden: { desde: number; meta: number }): number {
  if (indice === orden.desde) return 2;
  if (indice === orden.meta) return 1;
  return 0;
}

function capasIniciales(): CapaFoto[] {
  return FOTOS.map((_, indice) => ({
    opacidad: new Animated.Value(indice === 0 ? 1 : 0),
    escala: new Animated.Value(1),
  }));
}

export function RecorridoProvider({ children }: { children: ReactNode }) {
  const capas = useRef(capasIniciales()).current;
  const opacidad = useRef(new Animated.Value(1)).current;
  const animacion = useRef<Animated.CompositeAnimation | null>(null);
  const destino = useRef(0);
  const presente = useRef(0);
  const fase = useRef<"idle" | "recorrido" | "entrada">("idle");
  const reducir = useRef(false);
  const ticket = useRef(0);
  const reloj = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [asentado, setAsentado] = useState(true);
  const [orden, setOrden] = useState({ desde: 0, meta: 0 });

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
      if (reloj.current != null) clearTimeout(reloj.current);
    };
  }, []);

  const limpiarReloj = useCallback(() => {
    if (reloj.current == null) return;
    clearTimeout(reloj.current);
    reloj.current = null;
  }, []);

  const asentarFoto = useCallback(
    (indice: number) => {
      capas.forEach((capa, actual) => {
        capa.opacidad.setValue(actual === indice ? 1 : 0);
        capa.escala.setValue(1);
      });
      presente.current = indice;
      setOrden({ desde: indice, meta: indice });
    },
    [capas],
  );

  const revelar = useCallback(
    (gen: number) => {
      if (ticket.current !== gen || fase.current !== "entrada") return;
      limpiarReloj();
      fase.current = "idle";
      opacidad.setValue(1);
      setAsentado(true);
    },
    [limpiarReloj, opacidad],
  );

  const entrar = useCallback(
    (gen: number, meta: number) => {
      if (ticket.current !== gen) return;
      limpiarReloj();
      if (destino.current !== meta) return;
      fase.current = "entrada";
      asentarFoto(meta);
      const corrida = Animated.timing(opacidad, {
        toValue: 1,
        duration: ENTRADA_MS,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      });
      animacion.current = corrida;
      reloj.current = setTimeout(() => revelar(gen), ENTRADA_MS + 80);
      corrida.start(() => revelar(gen));
    },
    [asentarFoto, limpiarReloj, opacidad, revelar],
  );

  const cruzar = useCallback(
    (gen: number) => {
      if (ticket.current !== gen) return;
      const meta = destino.current;
      const desde = presente.current;
      fase.current = "recorrido";
      setOrden({ desde, meta });
      setAsentado(false);
      opacidad.setValue(0);

      const llegar = () => {
        if (ticket.current !== gen || fase.current !== "recorrido") return;
        entrar(gen, meta);
      };

      const duracion = reducir.current ? 200 : PUERTA_MS;
      if (reducir.current) capas.forEach((capa) => capa.escala.setValue(1));
      else if (meta !== desde) capas[meta].escala.setValue(1.08);

      const animaciones = capas.flatMap((capa, indice) => {
        const entra = indice === meta;
        const sale = indice === desde && indice !== meta;
        return [
          Animated.timing(capa.opacidad, {
            toValue: entra ? 1 : 0,
            duration: reducir.current ? duracion : sale || entra ? duracion : 200,
            easing: entra ? Easing.out(Easing.cubic) : Easing.in(Easing.cubic),
            useNativeDriver: true,
          }),
          Animated.timing(capa.escala, {
            toValue: reducir.current || !sale ? 1 : 1.18,
            duration: reducir.current ? 1 : sale || entra ? duracion : 200,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
          }),
        ];
      });

      const corrida = Animated.parallel(animaciones, { stopTogether: false });
      animacion.current = corrida;
      reloj.current = setTimeout(llegar, duracion + 80);
      corrida.start(llegar);
    },
    [capas, entrar, limpiarReloj, opacidad],
  );

  const pedir = useCallback(
    (indice: number, navegar?: () => void) => {
      if (indice < 0) return;
      navegar?.();
      if (indice === destino.current && fase.current === "idle") return;

      destino.current = indice;
      ticket.current += 1;
      const gen = ticket.current;
      const actual = animacion.current;
      animacion.current = null;
      actual?.stop();
      limpiarReloj();
      cruzar(gen);
    },
    [cruzar, limpiarReloj],
  );

  const valor = useMemo(() => ({ opacidad, asentado, pedir }), [asentado, opacidad, pedir]);

  return (
    <Contexto.Provider value={valor}>
      <View style={estilos.base}>
        <View pointerEvents="none" style={estilos.fotos}>
          {FOTOS.map((fuente, indice) => ({ fuente, indice }))
            .sort((a, b) => pesoFoto(a.indice, orden) - pesoFoto(b.indice, orden))
            .map(({ fuente, indice }) => (
              <Animated.Image
                key={APARTADOS[indice]}
                source={fuente}
                resizeMode="cover"
                pointerEvents="none"
                accessible={false}
                accessibilityIgnoresInvertColors
                style={[
                  estilos.foto,
                  {
                    opacity: capas[indice].opacidad,
                    transform: [{ scale: capas[indice].escala }],
                  },
                ]}
              />
            ))}
        </View>
        <View collapsable={false} style={estilos.frente}>
          {children}
        </View>
      </View>
    </Contexto.Provider>
  );
}

const estilos = StyleSheet.create({
  base: {
    flex: 1,
    overflow: "hidden",
    backgroundColor: "#0C100E",
  },
  fotos: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
  },
  foto: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
  },
  frente: {
    flex: 1,
  },
  capa: {
    flex: 1,
  },
});
