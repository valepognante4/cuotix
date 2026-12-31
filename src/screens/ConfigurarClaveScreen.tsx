import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { claveValida } from "../storage/secureAuth";
import { useAuth } from "../context/AuthContext";
import { PuntosClave, TecladoNumerico } from "../components/TecladoNumerico";
import { Marca } from "../components/piezas";
import { FilaInterruptor } from "../components/controles";
import { colores, espacio, tipo } from "../theme/tema";

export function ConfigurarClaveScreen() {
  const auth = useAuth();
  const [paso, setPaso] = useState<"crear" | "confirmar">("crear");
  const [primera, setPrimera] = useState("");
  const [clave, setClave] = useState("");
  const [biometria, setBiometria] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);

  function agregar(digito: string) {
    setError(null);
    setClave((actual) => (actual.length >= 8 ? actual : actual + digito));
  }

  function continuar() {
    if (!claveValida(clave)) {
      setError("La clave necesita entre 4 y 8 dígitos.");
      return;
    }
    setPrimera(clave);
    setClave("");
    setPaso("confirmar");
    setError(null);
  }

  async function guardar() {
    if (clave !== primera) {
      setError("La confirmación no coincide. Volvé a ingresarla.");
      setClave("");
      return;
    }
    setGuardando(true);
    try {
      const usarBio = biometria && auth.biometriaDisponible;
      if (usarBio) {
        const ok = await auth.probarBiometria();
        if (!ok) {
          setError("No se pudo confirmar la biometría. Desactivala o intentá de nuevo.");
          return;
        }
      }
      await auth.configurarClave(clave, usarBio);
    } catch (error) {
      console.warn("[guardado] clave", error);
      setError("No se pudo guardar la clave.");
    } finally {
      setGuardando(false);
    }
  }

  const totalPuntos = Math.min(8, Math.max(4, clave.length));

  return (
    <SafeAreaView style={estilos.base} edges={["top", "bottom", "left", "right"]}>
      <View style={estilos.cabecera}>
        <Marca />
        <Text style={[tipo.cartel, estilos.nombre]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>
          Cuotix
        </Text>
        <Text style={[tipo.texto, estilos.detalle]}>
          {paso === "crear"
            ? "Creá una clave numérica. Queda cifrada en el llavero del teléfono."
            : "Repetí la clave para confirmarla."}
        </Text>
      </View>

      <View style={estilos.centro}>
        <PuntosClave cantidad={clave.length} total={totalPuntos} />
        {error ? <Text style={[tipo.texto, estilos.error]}>{error}</Text> : <Text style={[tipo.texto, estilos.pista]}>4 a 8 dígitos</Text>}
      </View>

      <View style={estilos.abajo}>
        {paso === "confirmar" && auth.biometriaDisponible ? (
          <View style={estilos.bio}>
            <FilaInterruptor
              etiqueta="Huella o rostro"
              detalle="Siempre podés entrar con la clave."
              valor={biometria}
              onChange={setBiometria}
            />
          </View>
        ) : null}
        {paso === "confirmar" && !auth.biometriaDisponible ? (
          <Text style={[tipo.texto, estilos.pista]}>Este teléfono no tiene biometría configurada. La clave es el acceso.</Text>
        ) : null}
        <Pressable
          style={[estilos.continuar, guardando && estilos.atenuado]}
          disabled={guardando}
          onPress={() => void (paso === "crear" ? continuar() : guardar())}
        >
          <Text style={[tipo.boton, estilos.continuarTexto]}>
            {guardando ? "Guardando…" : paso === "crear" ? "Continuar" : "Guardar clave"}
          </Text>
        </Pressable>
        {paso === "confirmar" ? (
          <Pressable
            onPress={() => {
              setPaso("crear");
              setClave("");
              setPrimera("");
              setError(null);
            }}
          >
            <Text style={[tipo.semi, estilos.secundario]}>Elegir otra clave</Text>
          </Pressable>
        ) : null}
        <TecladoNumerico
          onTecla={agregar}
          onBorrar={() => setClave((actual) => actual.slice(0, -1))}
          deshabilitado={guardando}
        />
      </View>
    </SafeAreaView>
  );
}

const estilos = StyleSheet.create({
  base: {
    flex: 1,
    backgroundColor: colores.bloqueo,
    paddingHorizontal: 24,
    paddingBottom: 12,
  },
  cabecera: {
    alignItems: "center",
    gap: espacio.sm,
    paddingTop: espacio.xl,
  },
  nombre: {
    color: colores.bloqueoTexto,
    width: "100%",
    textAlign: "center",
  },
  detalle: {
    color: colores.bloqueoSuave,
    textAlign: "center",
    fontSize: 15,
    lineHeight: 21,
  },
  centro: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: espacio.md,
  },
  error: {
    color: "#F0B4AE",
    textAlign: "center",
    fontSize: 14,
  },
  pista: {
    color: colores.bloqueoSuave,
    textAlign: "center",
    fontSize: 13,
  },
  abajo: {
    gap: espacio.md,
  },
  bio: {
    marginHorizontal: -4,
  },
  continuar: {
    backgroundColor: colores.bloqueoTexto,
    borderRadius: 14,
    minHeight: 48,
    alignItems: "center",
    justifyContent: "center",
  },
  continuarTexto: {
    color: colores.bloqueo,
  },
  atenuado: {
    opacity: 0.6,
  },
  secundario: {
    color: colores.bloqueoSuave,
    textAlign: "center",
    fontSize: 15,
    lineHeight: 20,
  },
});
