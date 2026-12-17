import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { AccessibilityInfo, Animated, Easing, Image, StyleSheet, useWindowDimensions, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";

const FOTOS = [
  require("../../assets/casa-noche.jpg"),
  require("../../assets/interior-living.jpg"),
  require("../../assets/interior-escritorio.jpg"),
  require("../../assets/interior-cocina.jpg"),
];

export const APARTADOS = ["Inicio", "Propiedades", "Vencimientos", "Ajustes"] as const;
export const ALTO_MENU = 56;

const SALIDA_MS = 90;
const PUERTA_MS = 560;
const GIRO_MS = 480;
const ENTRADA_MS = 170;
const FUNDIDO_MS = 280;
const PERSPECTIVA = 1200;
const ESCALA_ENTRADA = 1.15;
const GIRO_GRADOS = 22;
const GIRO_DESPLAZAMIENTO = 24;

type Modo = "puerta" | "cierre" | "giro" | "fundido";

type Recorrido = {
  opacidad: Animated.Value;
  asentado: boolean;
  pedir: (indice: number, navegar?: () => void) => void;
};

type CapaFoto = {
  opacidad: Animated.Value;
  escala: Animated.Value;
  desplazamiento: Animated.Value;
  rotacion: Animated.Value;
  giro: Animated.AnimatedInterpolation<string>;
};

type Apertura = {
  valor: Animated.Value;
  izquierda: Animated.AnimatedInterpolation<string>;
  derecha: Animated.AnimatedInterpolation<string>;
  sombra: Animated.AnimatedInterpolation<number>;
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

function modoDe(desde: number, meta: number, reducir: boolean): Modo {
  if (reducir) return "fundido";
  if (desde === 0 && meta !== 0) return "puerta";
  if (meta === 0 && desde !== 0) return "cierre";
  return "giro";
}

function capasIniciales(): CapaFoto[] {
  return FOTOS.map((_, indice) => {
    const rotacion = new Animated.Value(0);
    return {
      opacidad: new Animated.Value(indice === 0 ? 1 : 0),
      escala: new Animated.Value(1),
      desplazamiento: new Animated.Value(0),
      rotacion,
      giro: rotacion.interpolate({
        inputRange: [-90, 90],
        outputRange: ["-90deg", "90deg"],
      }),
    };
  });
}

function crearApertura(): Apertura {
  const valor = new Animated.Value(0);
  return {
    valor,
    izquierda: valor.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "74deg"] }),
    derecha: valor.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "-74deg"] }),
    sombra: valor.interpolate({ inputRange: [0, 0.22, 1], outputRange: [0, 0.85, 1] }),
  };
}

function Hoja({
  lado,
  ancho,
  rotacion,
  opacidad,
  sombra,
}: {
  lado: "izq" | "der";
  ancho: number;
  rotacion: Animated.AnimatedInterpolation<string>;
  opacidad: Animated.Value;
  sombra: Animated.AnimatedInterpolation<number>;
}) {
  const mitad = ancho / 2;
  const esIzq = lado === "izq";
  return (
    <Animated.View
      pointerEvents="none"
      collapsable={false}
      style={[
        estilos.hoja,
        esIzq ? estilos.hojaIzq : estilos.hojaDer,
        { width: mitad, left: esIzq ? 0 : mitad },
        {
          opacity: opacidad,
          transform: [
            { translateX: esIzq ? mitad / 2 : -mitad / 2 },
            { rotateY: rotacion },
            { translateX: esIzq ? -mitad / 2 : mitad / 2 },
            { perspective: PERSPECTIVA },
          ],
        },
      ]}
    >
      <Image
        source={FOTOS[0]}
        resizeMode="cover"
        fadeDuration={0}
        accessible={false}
        style={[estilos.recorte, { width: ancho, left: esIzq ? 0 : -mitad }]}
      />
      <Animated.View pointerEvents="none" style={[estilos.sombra, esIzq ? estilos.sombraIzq : estilos.sombraDer, { opacity: sombra }]}>
        <LinearGradient
          colors={esIzq ? ["rgba(0,0,0,0)", "rgba(6,8,10,0.62)"] : ["rgba(6,8,10,0.62)", "rgba(0,0,0,0)"]}
          start={{ x: 0, y: 0.5 }}
          end={{ x: 1, y: 0.5 }}
          style={estilos.relleno}
        />
      </Animated.View>
    </Animated.View>
  );
}

export function RecorridoProvider({ children }: { children: ReactNode }) {
  const { width: ancho } = useWindowDimensions();
  const capas = useRef(capasIniciales()).current;
  const apertura = useRef(crearApertura()).current;
  const opacidadHojas = useRef(new Animated.Value(0)).current;
  const opacidad = useRef(new Animated.Value(1)).current;
  const animacion = useRef<Animated.CompositeAnimation | null>(null);
  const destino = useRef(0);
  const presente = useRef(0);
  const fase = useRef<"idle" | "salida" | "recorrido" | "entrada">("idle");
  const reducir = useRef(false);
  const ticket = useRef(0);
  const reloj = useRef<ReturnType<typeof setTimeout> | null>(null);
  const navReloj = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendiente = useRef<(() => void) | null>(null);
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
      if (navReloj.current != null) clearTimeout(navReloj.current);
    };
  }, []);

  const limpiarReloj = useCallback(() => {
    if (reloj.current == null) return;
    clearTimeout(reloj.current);
    reloj.current = null;
  }, []);

  const ejecutarNav = useCallback(() => {
    if (navReloj.current != null) {
      clearTimeout(navReloj.current);
      navReloj.current = null;
    }
    const ir = pendiente.current;
    pendiente.current = null;
    ir?.();
  }, []);

  const programarNav = useCallback(
    (espera: number) => {
      if (!pendiente.current) return;
      if (espera <= 0) {
        ejecutarNav();
        return;
      }
      if (navReloj.current != null) return;
      navReloj.current = setTimeout(ejecutarNav, espera);
    },
    [ejecutarNav],
  );

  const asentarFoto = useCallback(
    (indice: number) => {
      capas.forEach((capa, actual) => {
        capa.opacidad.setValue(actual === indice ? 1 : 0);
        capa.escala.setValue(1);
        capa.desplazamiento.setValue(0);
        capa.rotacion.setValue(0);
      });
      apertura.valor.setValue(0);
      opacidadHojas.setValue(0);
      presente.current = indice;
      setOrden({ desde: indice, meta: indice });
    },
    [apertura, capas, opacidadHojas],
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

  const mostrar = useCallback(
    (gen: number) => {
      if (ticket.current !== gen || fase.current !== "entrada") return;
      const corrida = Animated.timing(opacidad, {
        toValue: 1,
        duration: ENTRADA_MS,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      });
      animacion.current = corrida;
      reloj.current = setTimeout(() => revelar(gen), ENTRADA_MS + 60);
      corrida.start(() => revelar(gen));
    },
    [opacidad, revelar],
  );

  const animarEscena = useCallback(
    (gen: number, desde: number, meta: number, modo: Modo) => {
      if (ticket.current !== gen) return;
      fase.current = "recorrido";
      const duracion = modo === "fundido" ? FUNDIDO_MS : modo === "giro" ? GIRO_MS : PUERTA_MS;
      const hacia = meta > desde ? 1 : -1;

      capas.forEach((capa, indice) => {
        const queda = indice === meta || (modo !== "puerta" && indice === desde);
        if (!queda) capa.opacidad.setValue(0);
        if (modo === "fundido" || modo === "giro") {
          capa.escala.setValue(1);
          capa.rotacion.setValue(0);
          capa.desplazamiento.setValue(0);
        }
      });

      if (modo === "puerta") {
        capas[0].opacidad.setValue(0);
        capas[meta].opacidad.setValue(1);
        capas[meta].escala.setValue(ESCALA_ENTRADA);
        capas[meta].rotacion.setValue(0);
        capas[meta].desplazamiento.setValue(0);
        apertura.valor.setValue(0);
        opacidadHojas.setValue(1);
      } else if (modo === "cierre") {
        capas[0].opacidad.setValue(0);
        capas[desde].opacidad.setValue(1);
        capas[desde].escala.setValue(1);
        capas[desde].rotacion.setValue(0);
        capas[desde].desplazamiento.setValue(0);
        apertura.valor.setValue(1);
        opacidadHojas.setValue(0);
      } else if (modo === "giro") {
        opacidadHojas.setValue(0);
        apertura.valor.setValue(0);
        capas[desde].opacidad.setValue(1);
        capas[desde].rotacion.setValue(0);
        capas[desde].desplazamiento.setValue(0);
        capas[meta].opacidad.setValue(0);
        capas[meta].rotacion.setValue(GIRO_GRADOS * hacia);
        capas[meta].desplazamiento.setValue(GIRO_DESPLAZAMIENTO * hacia);
      } else {
        opacidadHojas.setValue(0);
        apertura.valor.setValue(0);
        capas[meta].opacidad.setValue(0);
      }

      const llegar = () => {
        if (ticket.current !== gen || fase.current !== "recorrido") return;
        fase.current = "entrada";
        limpiarReloj();
        asentarFoto(destino.current);
        mostrar(gen);
      };

      const animaciones: Animated.CompositeAnimation[] = [];

      if (modo === "giro" || modo === "fundido") {
        animaciones.push(
          Animated.timing(capas[meta].opacidad, {
            toValue: 1,
            duration: duracion,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
          }),
          Animated.timing(capas[desde].opacidad, {
            toValue: 0,
            duration: duracion,
            easing: Easing.in(Easing.cubic),
            useNativeDriver: true,
          }),
        );
      }

      if (modo === "puerta") {
        animaciones.push(
          Animated.timing(apertura.valor, {
            toValue: 1,
            duration: duracion,
            easing: Easing.inOut(Easing.cubic),
            useNativeDriver: true,
          }),
          Animated.timing(capas[meta].escala, {
            toValue: 1,
            duration: duracion,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
          }),
          Animated.timing(opacidadHojas, {
            toValue: 0,
            duration: duracion,
            easing: Easing.in(Easing.cubic),
            useNativeDriver: true,
          }),
        );
      } else if (modo === "cierre") {
        animaciones.push(
          Animated.timing(apertura.valor, {
            toValue: 0,
            duration: duracion,
            easing: Easing.inOut(Easing.cubic),
            useNativeDriver: true,
          }),
          Animated.timing(opacidadHojas, {
            toValue: 1,
            duration: 140,
            easing: Easing.out(Easing.quad),
            useNativeDriver: true,
          }),
          Animated.timing(capas[desde].escala, {
            toValue: ESCALA_ENTRADA,
            duration: duracion,
            easing: Easing.in(Easing.cubic),
            useNativeDriver: true,
          }),
        );
      } else if (modo === "giro") {
        animaciones.push(
          Animated.timing(capas[desde].rotacion, {
            toValue: -GIRO_GRADOS * hacia,
            duration: duracion,
            easing: Easing.inOut(Easing.cubic),
            useNativeDriver: true,
          }),
          Animated.timing(capas[desde].desplazamiento, {
            toValue: -GIRO_DESPLAZAMIENTO * hacia,
            duration: duracion,
            easing: Easing.inOut(Easing.cubic),
            useNativeDriver: true,
          }),
          Animated.timing(capas[meta].rotacion, {
            toValue: 0,
            duration: duracion,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
          }),
          Animated.timing(capas[meta].desplazamiento, {
            toValue: 0,
            duration: duracion,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
          }),
        );
      }

      const corrida = Animated.parallel(animaciones, { stopTogether: false });
      animacion.current = corrida;
      reloj.current = setTimeout(llegar, duracion + 70);
      corrida.start(llegar);
    },
    [apertura, asentarFoto, capas, limpiarReloj, mostrar, opacidadHojas],
  );

  const correr = useCallback(
    (gen: number) => {
      if (ticket.current !== gen) return;
      const meta = destino.current;
      const desde = presente.current;
      if (meta === desde) {
        fase.current = "idle";
        asentarFoto(desde);
        opacidad.setValue(1);
        setAsentado(true);
        return;
      }

      const modo = modoDe(desde, meta, reducir.current);
      setOrden({ desde, meta });
      setAsentado(false);

      if (modo === "fundido") {
        opacidad.setValue(0);
        animarEscena(gen, desde, meta, modo);
        return;
      }

      fase.current = "salida";
      const salida = Animated.timing(opacidad, {
        toValue: 0,
        duration: SALIDA_MS,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      });
      animacion.current = salida;
      const seguir = () => {
        if (ticket.current !== gen || fase.current !== "salida") return;
        limpiarReloj();
        animarEscena(gen, desde, meta, modoDe(desde, destino.current, reducir.current));
      };
      reloj.current = setTimeout(seguir, SALIDA_MS + 40);
      salida.start(seguir);
    },
    [animarEscena, asentarFoto, limpiarReloj, opacidad],
  );

  const pedir = useCallback(
    (indice: number, navegar?: () => void) => {
      if (indice < 0) return;
      if (navegar) pendiente.current = navegar;

      if (indice === destino.current) {
        if (fase.current === "idle") ejecutarNav();
        else if (navReloj.current == null) ejecutarNav();
        return;
      }

      const desde = presente.current;
      const espera = reducir.current || indice === desde ? 0 : SALIDA_MS;
      destino.current = indice;
      if (espera === 0) opacidad.setValue(0);
      programarNav(espera);

      ticket.current += 1;
      const gen = ticket.current;
      const actual = animacion.current;
      animacion.current = null;
      actual?.stop();
      limpiarReloj();
      correr(gen);
    },
    [correr, ejecutarNav, limpiarReloj, opacidad, programarNav],
  );

  const valor = useMemo(() => ({ opacidad, asentado, pedir }), [asentado, opacidad, pedir]);
  const fotos = FOTOS.map((fuente, indice) => ({ fuente, indice })).sort(
    (a, b) => pesoFoto(a.indice, orden) - pesoFoto(b.indice, orden),
  );

  return (
    <Contexto.Provider value={valor}>
      <View style={estilos.base}>
        <View pointerEvents="none" style={estilos.fotos}>
          {fotos.map(({ fuente, indice }) => (
            <Animated.Image
              key={APARTADOS[indice]}
              source={fuente}
              resizeMode="cover"
              fadeDuration={0}
              pointerEvents="none"
              accessible={false}
              style={[
                estilos.foto,
                {
                  opacity: capas[indice].opacidad,
                  transform: [
                    { translateX: capas[indice].desplazamiento },
                    { rotateY: capas[indice].giro },
                    { scale: capas[indice].escala },
                    { perspective: PERSPECTIVA },
                  ],
                },
              ]}
            />
          ))}
          <Hoja lado="izq" ancho={ancho} rotacion={apertura.izquierda} opacidad={opacidadHojas} sombra={apertura.sombra} />
          <Hoja lado="der" ancho={ancho} rotacion={apertura.derecha} opacidad={opacidadHojas} sombra={apertura.sombra} />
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
  hoja: {
    position: "absolute",
    top: 0,
    bottom: 0,
    overflow: "hidden",
    backfaceVisibility: "hidden",
    shadowColor: "#000",
    shadowOpacity: 0.45,
    shadowRadius: 18,
  },
  hojaIzq: {
    shadowOffset: { width: 14, height: 0 },
  },
  hojaDer: {
    shadowOffset: { width: -14, height: 0 },
  },
  recorte: {
    position: "absolute",
    top: 0,
    bottom: 0,
  },
  sombra: {
    position: "absolute",
    top: 0,
    bottom: 0,
    width: 46,
  },
  sombraIzq: {
    right: 0,
  },
  sombraDer: {
    left: 0,
  },
  relleno: {
    flex: 1,
  },
});
