import { useState } from "react";
import { Alert, Pressable, StyleSheet, Switch, Text, TextInput, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { claveValida } from "../storage/secureAuth";
import { useAuth } from "../context/AuthContext";
import { PantallaBase } from "../components/PantallaBase";
import { composicion, tipo } from "../theme/tema";

const AMBAR = "#F2B35D";
const TINTA = "#2B211C";
const ROJO = "#E5736A";
const AMBAR_CLARO = "#F8D9A8";
const { version } = require("../../package.json") as { version: string };

export function AjustesScreen() {
  const insets = useSafeAreaInsets();
  const auth = useAuth();
  const [actual, setActual] = useState("");
  const [nueva, setNueva] = useState("");
  const [confirmacion, setConfirmacion] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [mensaje, setMensaje] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [claveAbierta, setClaveAbierta] = useState(false);
  const [estadoAbierto, setEstadoAbierto] = useState(false);

  async function cambiar() {
    setError(null);
    setMensaje(null);
    if (!claveValida(nueva)) {
      setError("La clave nueva necesita entre 4 y 8 dígitos.");
      return;
    }
    if (nueva !== confirmacion) {
      setError("La confirmación no coincide.");
      return;
    }
    setGuardando(true);
    try {
      const ok = await auth.cambiarClave(actual, nueva);
      if (!ok) {
        setError("La clave actual no coincide.");
        return;
      }
      setActual("");
      setNueva("");
      setConfirmacion("");
      setMensaje("Clave actualizada.");
    } finally {
      setGuardando(false);
    }
  }

  async function alCambiarBio(valor: boolean) {
    if (!auth.biometriaDisponible) return;
    if (!valor) {
      await auth.setBiometria(false);
      return;
    }
    const ok = await auth.probarBiometria();
    if (!ok) {
      Alert.alert("Biometría", "No se pudo verificar la huella o el rostro. La clave sigue activa.");
      return;
    }
    await auth.setBiometria(true);
  }

  const coinciden = nueva.length > 0 && confirmacion.length > 0 && nueva === confirmacion;
  const noCoinciden = nueva.length > 0 && confirmacion.length > 0 && nueva !== confirmacion;

  return (
    <PantallaBase
      sobrePestanas
      velo
      contenidoStyle={[estilos.lienzo, { paddingTop: insets.top + composicion.tituloBajoArea }]}
    >
      <Text style={[tipo.tituloPantalla, estilos.tituloPantalla]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.35}>
        Ajustes
      </Text>

      <View style={estilos.cuerpo}>
        <Text style={[tipo.semi, estilos.seccion]}>Seguridad</Text>
        <View style={estilos.tarjeta}>
          <View style={estilos.fila}>
            <View style={estilos.flex}>
              <Text style={[tipo.semi, estilos.filaTitulo]}>Huella o rostro</Text>
              {auth.biometriaDisponible ? (
                <Text style={[tipo.texto, estilos.ayuda]}>Si falla o la cancelás, la clave sigue disponible.</Text>
              ) : (
                <Text style={[tipo.texto, estilos.ayuda]}>
                  Configurá una huella o un rostro en el teléfono para poder activarla.
                </Text>
              )}
            </View>
            <Switch
              value={auth.biometriaDisponible && auth.biometriaHabilitada}
              disabled={!auth.biometriaDisponible}
              onValueChange={(valor) => void alCambiarBio(valor)}
              trackColor={{ false: "rgba(255,255,255,0.28)", true: AMBAR }}
              thumbColor={auth.biometriaDisponible && auth.biometriaHabilitada ? TINTA : "#FFFFFF"}
            />
          </View>
        </View>

        <View style={estilos.tarjeta}>
          <Pressable
            accessibilityRole="button"
            onPress={() => setClaveAbierta((valor) => !valor)}
            style={estilos.filaToque}
          >
            <Text style={[tipo.semi, estilos.filaTitulo]}>Cambiar clave</Text>
            <Ionicons name={claveAbierta ? "chevron-down" : "chevron-forward"} size={18} color="#FFFFFF" />
          </Pressable>
          {claveAbierta ? (
            <View style={estilos.claveCaja}>
              <CampoClave etiqueta="Clave actual" valor={actual} onChange={setActual} />
              <CampoClave etiqueta="Clave nueva" valor={nueva} onChange={setNueva} />
              <CampoClave etiqueta="Confirmar clave nueva" valor={confirmacion} onChange={setConfirmacion} />
              {coinciden ? <Text style={[tipo.semi, estilos.ok]}>Las claves coinciden.</Text> : null}
              {noCoinciden ? <Text style={[tipo.texto, estilos.error]}>Todavía no coinciden.</Text> : null}
              {error ? <Text style={[tipo.texto, estilos.error]}>{error}</Text> : null}
              {mensaje ? <Text style={[tipo.negrita, estilos.ok]}>{mensaje}</Text> : null}
              <Text style={[tipo.texto, estilos.ayuda]}>La clave no se guarda en texto plano.</Text>
              <Pressable
                accessibilityRole="button"
                disabled={guardando}
                onPress={() => void cambiar()}
                style={({ pressed }) => [estilos.boton, (pressed || guardando) && estilos.apagado]}
              >
                <Text style={[tipo.boton, estilos.botonTexto]}>{guardando ? "Guardando…" : "Actualizar clave"}</Text>
              </Pressable>
            </View>
          ) : null}
        </View>

        <Pressable accessibilityRole="button" onPress={auth.bloquear} style={estilos.tarjeta}>
          <Text style={[tipo.semi, estilos.filaTitulo]}>Bloquear ahora</Text>
        </Pressable>

        <Text style={[tipo.semi, estilos.seccion]}>Cómo funciona</Text>
        <View style={estilos.tarjeta}>
          <Pressable
            accessibilityRole="button"
            onPress={() => setEstadoAbierto((valor) => !valor)}
            style={estilos.filaToque}
          >
            <Text style={[tipo.semi, estilos.filaTitulo]}>Cómo se calcula el estado</Text>
            <Ionicons name={estadoAbierto ? "chevron-down" : "chevron-forward"} size={18} color="#FFFFFF" />
          </Pressable>
          {estadoAbierto ? (
            <View style={estilos.estados}>
              <EstadoPunto color={AMBAR_CLARO} titulo="Al día" texto="No hay cuotas ni impuestos vencidos sin pagar." />
              <EstadoPunto color={AMBAR} titulo="Por vencer" texto="Hay alguno que vence hoy o dentro de los próximos 7 días." />
              <EstadoPunto color={ROJO} titulo="Atrasado" texto="Hay alguno con vencimiento anterior a hoy y sin pagar." />
              <Text style={[tipo.texto, estilos.ayuda]}>
                El estado de la propiedad (en financiación, en venta, alquilada) es independiente del estado de cuenta.
              </Text>
            </View>
          ) : null}
        </View>

        <Text style={[tipo.semi, estilos.seccion]}>Acerca de</Text>
        <View style={estilos.tarjeta}>
          <Text style={[tipo.cartel, estilos.nombre]}>Cuotix</Text>
          <Text style={[tipo.texto, estilos.ayuda]}>Versión {version}</Text>
          <Text style={[tipo.texto, estilos.ayuda]}>Los datos de propiedades, impuestos y pagos quedan solo en este teléfono.</Text>
        </View>
      </View>
    </PantallaBase>
  );
}

function CampoClave({
  etiqueta,
  valor,
  onChange,
}: {
  etiqueta: string;
  valor: string;
  onChange: (valor: string) => void;
}) {
  const [visible, setVisible] = useState(false);
  return (
    <View style={estilos.campo}>
      <Text style={[tipo.semi, estilos.etiqueta]}>{etiqueta}</Text>
      <View style={estilos.inputFila}>
        <TextInput
          value={valor}
          onChangeText={onChange}
          keyboardType="number-pad"
          secureTextEntry={!visible}
          maxLength={8}
          autoCorrect={false}
          cursorColor={AMBAR}
          selectionColor={AMBAR}
          placeholderTextColor="rgba(255,255,255,0.45)"
          style={[tipo.texto, estilos.input]}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={visible ? "Ocultar clave" : "Ver clave"}
          onPress={() => setVisible((actual) => !actual)}
          hitSlop={8}
          style={estilos.ojo}
        >
          <Ionicons name={visible ? "eye-off-outline" : "eye-outline"} size={20} color={AMBAR} />
        </Pressable>
      </View>
    </View>
  );
}

function EstadoPunto({ color, titulo, texto }: { color: string; titulo: string; texto: string }) {
  return (
    <View style={estilos.estadoFila}>
      <View style={[estilos.punto, { backgroundColor: color }]} />
      <View style={estilos.flex}>
        <Text style={[tipo.semi, estilos.estadoTitulo]}>{titulo}</Text>
        <Text style={[tipo.texto, estilos.ayuda]}>{texto}</Text>
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  lienzo: {
    paddingTop: 0,
    paddingHorizontal: composicion.margen,
    gap: composicion.antesDelContenido,
  },
  tituloPantalla: {
    color: "#FFFFFF",
    width: "100%",
  },
  cuerpo: {
    gap: 12,
  },
  seccion: {
    color: AMBAR,
    fontSize: 12,
    marginTop: 8,
  },
  tarjeta: {
    backgroundColor: "rgba(16,18,20,0.62)",
    borderRadius: 24,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.28)",
    padding: 16,
    gap: 12,
  },
  fila: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  filaToque: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  flex: { flex: 1, minWidth: 0 },
  filaTitulo: { color: "#FFFFFF", fontSize: 16, lineHeight: 22 },
  ayuda: { color: "rgba(255,255,255,0.78)", fontSize: 13, lineHeight: 18 },
  claveCaja: { gap: 12 },
  campo: { gap: 6 },
  etiqueta: { color: "rgba(255,255,255,0.78)", fontSize: 13 },
  inputFila: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: 48,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.22)",
    backgroundColor: "rgba(255,255,255,0.1)",
    paddingRight: 12,
  },
  input: {
    flex: 1,
    minWidth: 0,
    color: "#FFFFFF",
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 16,
  },
  ojo: {
    padding: 4,
  },
  error: { color: "#F3C2BA", fontSize: 14, lineHeight: 20 },
  ok: { color: AMBAR, fontSize: 14, lineHeight: 20 },
  boton: {
    minHeight: 48,
    borderRadius: 16,
    backgroundColor: AMBAR,
    alignItems: "center",
    justifyContent: "center",
  },
  botonTexto: { color: TINTA },
  apagado: { opacity: 0.6 },
  estados: { gap: 12 },
  estadoFila: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
  },
  punto: {
    width: 10,
    height: 10,
    borderRadius: 5,
    marginTop: 6,
  },
  estadoTitulo: { color: "#FFFFFF", fontSize: 15, lineHeight: 20 },
  nombre: { color: "#FFFFFF" },
});
