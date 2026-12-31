import { useEffect, useState } from "react";
import { Alert, Pressable, StyleSheet, Switch, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { claveValida } from "../storage/secureAuth";
import { useAuth } from "../context/AuthContext";
import { useCotizacion } from "../context/CotizacionContext";
import { useNotificaciones } from "../context/NotificacionesContext";
import {
  ETIQUETA_CHIP_DOLAR,
  ETIQUETA_DOLAR,
  TIPOS_DOLAR_VISIBLE,
  cotizacionEfectiva,
  logCotizacion,
  textoEstadoCotizacion,
  textoFechaCotizacion,
  textoUsoActual,
} from "../domain/cotizacion";
import { SelectorTipoDolarSheet } from "../components/SelectorTipoDolarSheet";
import { parseMonto, montoAInput, redondearMoneda } from "../domain/format";
import { LIMITE_MONTO, type LimiteEntradaNumerica } from "../domain/entradaNumerica";
import { CampoNumero } from "../components/CampoNumero";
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
  const cotizacionCtx = useCotizacion();
  const notificaciones = useNotificaciones();
  const [avisoPrueba, setAvisoPrueba] = useState<string | null>(null);
  const [avisoManual, setAvisoManual] = useState<string>();
  const [actual, setActual] = useState("");
  const [nueva, setNueva] = useState("");
  const [confirmacion, setConfirmacion] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [errorActual, setErrorActual] = useState<string | undefined>();
  const [errorNueva, setErrorNueva] = useState<string | undefined>();
  const [errorConfirmacion, setErrorConfirmacion] = useState<string | undefined>();
  const [mensaje, setMensaje] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [claveAbierta, setClaveAbierta] = useState(false);
  const [estadoAbierto, setEstadoAbierto] = useState(false);
  const [manualTexto, setManualTexto] = useState(() =>
    cotizacionCtx.prefs.manualValor != null ? montoAInput(cotizacionCtx.prefs.manualValor) : "",
  );
  const [errorManual, setErrorManual] = useState<string | null>(null);
  const [resultadoActualizacion, setResultadoActualizacion] = useState<string | null>(null);
  const [selectorDolarAbierto, setSelectorDolarAbierto] = useState(false);

  useEffect(() => {
    if (cotizacionCtx.prefs.manualValor == null) return;
    const formateado = montoAInput(cotizacionCtx.prefs.manualValor);
    setManualTexto((actual) => {
      const parseadoActual = parseMonto(actual);
      if (parseadoActual != null && parseadoActual === cotizacionCtx.prefs.manualValor) return actual;
      return formateado;
    });
  }, [cotizacionCtx.prefs.manualValor]);

  async function alCambiarManual(activar: boolean) {
    setErrorManual(null);
    logCotizacion("Ajustes switch manual", { activar, manualTexto });
    if (!activar) {
      try {
        await cotizacionCtx.setManual(false);
      } catch (error) {
        console.warn("[cotizacion] desactivar manual", error);
        setErrorManual("No se pudo desactivar la cotización manual.");
      }
      return;
    }
    const monto = parseMonto(manualTexto);
    logCotizacion("Ajustes parseMonto para activar", { manualTexto, monto });
    if (monto == null || monto <= 0) {
      const mensaje = "Ingresá un valor de venta mayor a cero (ARS por 1 USD). Ej.: 1000 o 1.250,50";
      setErrorManual(mensaje);
      logCotizacion("Ajustes validación manual falló", { manualTexto, monto });
      return;
    }
    try {
      await cotizacionCtx.setManual(true, monto);
      setManualTexto(montoAInput(monto));
      logCotizacion("Ajustes manual activada OK", { monto });
    } catch (error) {
      console.warn("[cotizacion] activar manual", error);
      setErrorManual("No se pudo activar la cotización manual.");
      logCotizacion("Ajustes setManual error", error);
    }
  }

  async function actualizarCotizacionAhora() {
    setResultadoActualizacion("Consultando la cotización…");
    const resultado = await cotizacionCtx.actualizarAhora();
    if (resultado.ok) {
      const valor = redondearMoneda(resultado.cotizacion.venta).toLocaleString("es-AR", {
        minimumFractionDigits: 0,
        maximumFractionDigits: 2,
      });
      const cuando = textoFechaCotizacion(resultado.cotizacion.fechaActualizacion);
      const manual = resultado.prefs.manualActiva
        ? " · En Inicio sigue valiendo la cotización manual"
        : "";
      setResultadoActualizacion(
        `Listo · ${ETIQUETA_DOLAR[resultado.cotizacion.tipo]} (venta) $${valor} · ${cuando}${manual}`,
      );
      return;
    }
    const efectiva = cotizacionEfectiva(resultado.prefs);
    const conCache =
      efectiva != null
        ? ` Usando el último valor guardado del ${textoFechaCotizacion(efectiva.fechaActualizacion)}.`
        : "";
    setResultadoActualizacion(`No se pudo actualizar la cotización (sin conexión).${conCache}`);
  }

  async function cambiar() {
    setError(null);
    setMensaje(null);
    setErrorActual(undefined);
    setErrorNueva(undefined);
    setErrorConfirmacion(undefined);
    if (!claveValida(actual)) {
      setErrorActual("La clave actual necesita entre 4 y 8 dígitos.");
      return;
    }
    if (!claveValida(nueva)) {
      setErrorNueva("La clave nueva necesita entre 4 y 8 dígitos.");
      return;
    }
    if (nueva !== confirmacion) {
      setErrorConfirmacion("La confirmación no coincide.");
      return;
    }
    setGuardando(true);
    try {
      const ok = await auth.cambiarClave(actual, nueva);
      if (!ok) {
        setErrorActual("La clave actual no coincide.");
        return;
      }
      setActual("");
      setNueva("");
      setConfirmacion("");
      setMensaje("Clave actualizada.");
    } catch (error) {
      console.warn("[guardado] clave", error);
      setError("No se pudo guardar la clave.");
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
              <CampoClave
                etiqueta="Clave actual"
                valor={actual}
                error={errorActual}
                onChange={(valor) => {
                  setActual(valor);
                  setErrorActual(undefined);
                }}
              />
              <CampoClave
                etiqueta="Clave nueva"
                valor={nueva}
                error={errorNueva}
                onChange={(valor) => {
                  setNueva(valor);
                  setErrorNueva(undefined);
                }}
              />
              <CampoClave
                etiqueta="Confirmar clave nueva"
                valor={confirmacion}
                error={errorConfirmacion}
                onChange={(valor) => {
                  setConfirmacion(valor);
                  setErrorConfirmacion(undefined);
                }}
              />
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

        {__DEV__ ? (
          <>
            <Text style={[tipo.semi, estilos.seccion]}>Desarrollo</Text>
            <View style={estilos.tarjeta}>
              <Text style={[tipo.semi, estilos.filaTitulo]}>Probar notificación</Text>
              <Text style={[tipo.texto, estilos.ayuda]}>
                Llega en unos 5 segundos. El texto no incluye montos ni datos de la ficha.
              </Text>
              {avisoPrueba ? <Text style={[tipo.texto, estilos.ok]}>{avisoPrueba}</Text> : null}
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  void notificaciones.programarPrueba().then((ok) => {
                    setAvisoPrueba(
                      ok
                        ? "Programada. En unos segundos debería aparecer."
                        : "No se pudo programar. Si rechazaste el permiso, los avisos de la app siguen.",
                    );
                  });
                }}
                style={({ pressed }) => [estilos.botonSecundario, pressed && estilos.apagado]}
              >
                <Text style={[tipo.boton, estilos.botonSecundarioTexto]}>Enviar aviso de prueba</Text>
              </Pressable>
            </View>
          </>
        ) : null}

        <Text style={[tipo.semi, estilos.seccion]}>Cotización</Text>
        <View style={estilos.tarjeta}>
          <Text style={[tipo.semi, estilos.filaTitulo]}>Tipo de dólar</Text>
          <Text style={[tipo.texto, estilos.ayuda]}>
            Por defecto: Dólar oficial (BNA). Se usa el precio venta para convertir.
          </Text>
          {cotizacionCtx.prefs.manualActiva ? (
            <Text style={[tipo.texto, estilos.ok]}>Cotización manual activa</Text>
          ) : null}
          <View style={estilos.chips}>
            {TIPOS_DOLAR_VISIBLE.map((tipoDolar) => {
              const activo = cotizacionCtx.prefs.tipo === tipoDolar;
              return (
                <Pressable
                  key={tipoDolar}
                  accessibilityRole="button"
                  accessibilityState={{ selected: activo }}
                  onPress={() => void cotizacionCtx.setTipo(tipoDolar)}
                  style={[estilos.chip, activo && estilos.chipActivo]}
                >
                  <Text style={[tipo.filtro, estilos.chipTexto, activo && estilos.chipTextoActivo]}>
                    {ETIQUETA_CHIP_DOLAR[tipoDolar]}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          <Pressable
            accessibilityRole="button"
            onPress={() => setSelectorDolarAbierto(true)}
            style={({ pressed }) => [estilos.botonSecundario, pressed && estilos.apagado]}
          >
            <Text style={[tipo.boton, estilos.botonSecundarioTexto]}>Elegir tipo de dólar…</Text>
          </Pressable>
          <Text style={[tipo.texto, estilos.ayudaFuerte]}>{textoUsoActual(cotizacionCtx.cotizacion)}</Text>
          {cotizacionCtx.ultimoError ? (
            <Text style={[tipo.texto, estilos.errorRed]}>
              {textoEstadoCotizacion(cotizacionCtx.cotizacion, true, cotizacionCtx.prefs.tipo)}
            </Text>
          ) : null}
          <Pressable
            accessibilityRole="button"
            disabled={cotizacionCtx.actualizando}
            onPress={() => void actualizarCotizacionAhora()}
            style={({ pressed }) => [
              estilos.botonSecundario,
              (pressed || cotizacionCtx.actualizando) && estilos.apagado,
            ]}
          >
            <Text style={[tipo.boton, estilos.botonSecundarioTexto]}>
              {cotizacionCtx.actualizando ? "Actualizando…" : "Actualizar ahora"}
            </Text>
          </Pressable>
          {resultadoActualizacion ? (
            <Text
              style={[
                tipo.texto,
                resultadoActualizacion.startsWith("Listo") ? estilos.ok : estilos.errorRed,
              ]}
            >
              {resultadoActualizacion}
            </Text>
          ) : null}
        </View>

        <View style={estilos.tarjeta}>
          <View style={estilos.fila}>
            <View style={estilos.flex}>
              <Text style={[tipo.semi, estilos.filaTitulo]}>Usar cotización manual</Text>
              <Text style={[tipo.texto, estilos.ayuda]}>
                Tiene prioridad sobre la cotización automática, aunque no haya conexión ni un valor guardado.
              </Text>
            </View>
            <Switch
              value={cotizacionCtx.prefs.manualActiva}
              onValueChange={(valor) => void alCambiarManual(valor)}
              trackColor={{ false: "rgba(255,255,255,0.28)", true: AMBAR }}
              thumbColor={cotizacionCtx.prefs.manualActiva ? TINTA : "#FFFFFF"}
            />
          </View>
          <View style={estilos.campo}>
            <Text style={[tipo.semi, estilos.etiqueta]}>Valor venta (ARS por USD)</Text>
            <CampoNumero
              valor={manualTexto}
              onChange={(siguiente) => {
                setErrorManual(null);
                setManualTexto(siguiente);
              }}
              limite={LIMITE_MONTO}
              onAviso={setAvisoManual}
              placeholder="1000"
              placeholderTextColor="rgba(255,255,255,0.45)"
              cursorColor={AMBAR}
              selectionColor={AMBAR}
              style={[tipo.texto, estilos.inputSolo]}
              onEndEditing={() => {
                const monto = parseMonto(manualTexto);
                if (monto == null || monto <= 0) {
                  if (cotizacionCtx.prefs.manualActiva || manualTexto.trim()) {
                    setErrorManual("Ingresá un valor mayor a cero, con hasta 12 dígitos y 2 decimales.");
                  }
                  return;
                }
                setManualTexto(montoAInput(monto));
                if (!cotizacionCtx.prefs.manualActiva) return;
                void cotizacionCtx.setManual(true, monto).catch((error: unknown) => {
                  console.warn("[cotizacion] guardar manual", error);
                  setErrorManual("No se pudo guardar el valor manual.");
                });
              }}
            />
          </View>
          {avisoManual ? <Text style={[tipo.texto, estilos.errorRed]}>{avisoManual}</Text> : null}
          {!avisoManual && errorManual ? <Text style={[tipo.texto, estilos.errorRed]}>{errorManual}</Text> : null}
          {cotizacionCtx.prefs.manualActiva && cotizacionCtx.cotizacion?.origen === "manual" ? (
            <Text style={[tipo.texto, estilos.ok]}>
              Cotización manual · {ETIQUETA_DOLAR[cotizacionCtx.cotizacion.tipo]} $
              {redondearMoneda(cotizacionCtx.cotizacion.venta).toLocaleString("es-AR", {
                minimumFractionDigits: 0,
                maximumFractionDigits: 2,
              })}
            </Text>
          ) : null}
        </View>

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
                El estado de la propiedad (en financiación, cancelada, escrituración pendiente) es independiente del estado de cuenta.
              </Text>
            </View>
          ) : null}
        </View>

        <Text style={[tipo.semi, estilos.seccion]}>Acerca de</Text>
        <View style={estilos.tarjeta}>
          <Text style={[tipo.cartel, estilos.nombre]}>Cuotix</Text>
          <Text style={[tipo.texto, estilos.ayuda]}>Versión {version}</Text>
          <Text style={[tipo.texto, estilos.ayuda]}>Los datos de propiedades, impuestos y pagos quedan solo en este teléfono.</Text>
          <Text style={[tipo.texto, estilos.ayuda]}>
            El ícono propio y el color dorado de las notificaciones se ven en el APK. En Expo Go se ve el ícono de Expo.
          </Text>
        </View>
      </View>
      <SelectorTipoDolarSheet
        visible={selectorDolarAbierto}
        prefs={cotizacionCtx.prefs}
        onClose={() => setSelectorDolarAbierto(false)}
        onElegir={(tipoDolar) => void cotizacionCtx.setTipo(tipoDolar)}
      />
    </PantallaBase>
  );
}

function CampoClave({
  etiqueta,
  valor,
  onChange,
  error,
}: {
  etiqueta: string;
  valor: string;
  onChange: (valor: string) => void;
  error?: string;
}) {
  const [visible, setVisible] = useState(false);
  const limiteClave: LimiteEntradaNumerica = {
    maximoEnteros: 8,
    maximoDecimales: 0,
    agruparMiles: false,
    conservarCeros: true,
  };
  return (
    <View style={estilos.campo}>
      <Text style={[tipo.semi, estilos.etiqueta]}>{etiqueta}</Text>
      <View style={estilos.inputFila}>
        <CampoNumero
          valor={valor}
          onChange={onChange}
          limite={limiteClave}
          secureTextEntry={!visible}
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
      {error ? <Text style={[tipo.texto, estilos.error]}>{error}</Text> : null}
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
  ayudaFuerte: { color: "rgba(255,255,255,0.92)", fontSize: 14, lineHeight: 20 },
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
  botonSecundario: {
    minHeight: 44,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: AMBAR,
    backgroundColor: "rgba(242,179,93,0.16)",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 14,
  },
  botonSecundarioTexto: { color: AMBAR, fontSize: 15 },
  errorRed: { color: "#F3C2BA", fontSize: 13, lineHeight: 18 },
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
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: {
    borderRadius: 999,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.28)",
    backgroundColor: "rgba(255,255,255,0.1)",
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  chipActivo: { backgroundColor: AMBAR, borderColor: AMBAR },
  chipTexto: { color: "#FFFFFF", fontSize: 13 },
  chipTextoActivo: { color: TINTA },
  inputSolo: {
    minHeight: 48,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.22)",
    backgroundColor: "rgba(255,255,255,0.1)",
    color: "#FFFFFF",
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 16,
  },
});
