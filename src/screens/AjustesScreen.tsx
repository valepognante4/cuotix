import { useState } from "react";
import { Alert, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { claveValida } from "../storage/secureAuth";
import { useAuth } from "../context/AuthContext";
import { PantallaBase } from "../components/PantallaBase";
import { Boton, CampoTexto, FilaInterruptor } from "../components/controles";
import { Tarjeta } from "../components/piezas";
import { colores, composicion, tipo } from "../theme/tema";

export function AjustesScreen() {
  const insets = useSafeAreaInsets();
  const auth = useAuth();
  const [actual, setActual] = useState("");
  const [nueva, setNueva] = useState("");
  const [confirmacion, setConfirmacion] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [mensaje, setMensaje] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);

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
      <Tarjeta vidrio>
        <Text style={tipo.seccion}>Cómo se calcula “Al día”</Text>
        <Text style={tipo.cuerpo}>Al día: no hay cuotas ni impuestos vencidos sin pagar.</Text>
        <Text style={tipo.cuerpo}>Por vencer: hay alguno que vence hoy o dentro de los próximos 7 días.</Text>
        <Text style={tipo.cuerpo}>Atrasado: hay alguno con vencimiento anterior a hoy y sin pagar.</Text>
        <Text style={tipo.ayuda}>
          El estado de la propiedad (en financiación, en venta, alquilada) es independiente del estado de cuenta.
        </Text>
      </Tarjeta>

      {auth.biometriaDisponible ? (
        <FilaInterruptor
          vidrio
          etiqueta="Huella o rostro"
          detalle="Si falla o la cancelás, la clave sigue disponible."
          valor={auth.biometriaHabilitada}
          onChange={(valor) => void alCambiarBio(valor)}
        />
      ) : (
        <Tarjeta vidrio>
          <Text style={[tipo.cartel, estilos.titulo]}>Biometría</Text>
          <Text style={tipo.ayuda}>Configurá una huella o un rostro en el teléfono para poder activarla.</Text>
        </Tarjeta>
      )}

      <Tarjeta vidrio>
        <Text style={tipo.seccion}>Cambiar clave</Text>
        <CampoTexto etiqueta="Clave actual" valor={actual} onChange={setActual} teclado="number-pad" seguro />
        <CampoTexto etiqueta="Clave nueva" valor={nueva} onChange={setNueva} teclado="number-pad" seguro />
        <CampoTexto
          etiqueta="Confirmar clave nueva"
          valor={confirmacion}
          onChange={setConfirmacion}
          teclado="number-pad"
          seguro
        />
        {error ? <Text style={[tipo.texto, estilos.error]}>{error}</Text> : null}
        {mensaje ? <Text style={[tipo.negrita, estilos.ok]}>{mensaje}</Text> : null}
        <Boton titulo="Actualizar clave" onPress={() => void cambiar()} cargando={guardando} />
      </Tarjeta>

      <Boton titulo="Bloquear ahora" variante="secundario" onPress={auth.bloquear} />
      <Tarjeta vidrio>
        <Text style={tipo.ayuda}>Los datos de propiedades, impuestos y pagos quedan solo en este teléfono.</Text>
      </Tarjeta>
      </View>
    </PantallaBase>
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
    gap: 16,
  },
  titulo: { color: colores.tinta },
  error: { color: colores.atrasado, fontSize: 14, lineHeight: 20 },
  ok: { color: colores.alDia, fontSize: 14, lineHeight: 20 },
});
