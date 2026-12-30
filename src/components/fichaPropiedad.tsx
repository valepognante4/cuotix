import DateTimePicker from "@react-native-community/datetimepicker";
import { Ionicons } from "@expo/vector-icons";
import { useRef, useState, type ReactNode } from "react";
import {
  Image,
  Platform,
  Pressable,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
  type KeyboardTypeOptions,
  type TextInputInstance,
} from "react-native";
import { dateAISO, hoyISO, isoADate } from "../domain/fechas";
import { enmascararFecha, fechaCortaAISO, fechaISOaCorta } from "../domain/format";
import type { LimiteEntradaNumerica } from "../domain/entradaNumerica";
import { espacio, radio, tipo } from "../theme/tema";
import { CampoNumero } from "./CampoNumero";

type Icono = keyof typeof Ionicons.glyphMap;

const AMBAR = "#F2B35D";
const TINTA = "#2B211C";
const BLANCO = "#FFFFFF";
const GRIS = "#C8CDD2";

export function TarjetaFicha({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <View style={estilos.tarjeta}>
      <Text style={[tipo.cartel, estilos.tituloTarjeta]}>{titulo}</Text>
      {children}
    </View>
  );
}

export function CampoFicha({
  etiqueta,
  icono,
  valor,
  onChange,
  placeholder,
  error,
  ayuda,
  teclado = "default",
  multilinea = false,
  selectTextOnFocus = false,
  maxLength,
  filtrar,
  limiteNumero,
  limpiarNumero,
  avisoNumeroSiInvalido,
  formatearNumeroAlSalir = true,
}: {
  etiqueta: string;
  icono: Icono;
  valor: string;
  onChange: (valor: string) => void;
  placeholder?: string;
  error?: string;
  ayuda?: string;
  teclado?: KeyboardTypeOptions;
  multilinea?: boolean;
  selectTextOnFocus?: boolean;
  maxLength?: number;
  filtrar?: (valor: string) => string;
  limiteNumero?: LimiteEntradaNumerica;
  limpiarNumero?: (texto: string) => string;
  avisoNumeroSiInvalido?: (texto: string) => string | undefined;
  formatearNumeroAlSalir?: boolean;
}) {
  const [activo, setActivo] = useState(false);
  const [avisoNumero, setAvisoNumero] = useState<string>();
  const [, setRevision] = useState(0);
  const inputRef = useRef<TextInputInstance>(null);

  function alCambiar(texto: string) {
    let siguiente = filtrar ? filtrar(texto) : texto;
    if (maxLength != null && valor.length <= maxLength) siguiente = siguiente.slice(0, maxLength);
    if (siguiente !== texto) {
      inputRef.current?.setNativeProps({ text: siguiente });
      setRevision((actual) => actual + 1);
    }
    onChange(siguiente);
  }

  return (
    <View style={estilos.campo}>
      <Text style={[tipo.semi, estilos.etiqueta]}>{etiqueta}</Text>
      <View style={[estilos.caja, error || avisoNumero ? estilos.cajaError : null, activo && estilos.cajaActiva, multilinea && estilos.cajaAlta]}>
        <Ionicons name={icono} size={20} color={activo ? AMBAR : GRIS} style={estilos.icono} />
        {limiteNumero ? (
          <CampoNumero
            valor={valor}
            onChange={onChange}
            limite={limiteNumero}
            limpiar={limpiarNumero}
            onAviso={setAvisoNumero}
            avisoSiInvalido={avisoNumeroSiInvalido}
            formatearAlSalir={formatearNumeroAlSalir}
            placeholder={placeholder}
            placeholderTextColor={GRIS}
            teclado={teclado}
            selectTextOnFocus={selectTextOnFocus}
            cursorColor={AMBAR}
            selectionColor={AMBAR}
            onFocus={() => setActivo(true)}
            onBlur={() => setActivo(false)}
            style={[tipo.texto, estilos.input]}
          />
        ) : (
          <TextInput
            ref={inputRef}
            value={valor}
            onChangeText={alCambiar}
            placeholder={placeholder}
            placeholderTextColor={GRIS}
            keyboardType={teclado}
            multiline={multilinea}
            autoCorrect={false}
            selectTextOnFocus={selectTextOnFocus}
            maxLength={maxLength != null && valor.length <= maxLength ? maxLength : undefined}
            cursorColor={AMBAR}
            selectionColor={AMBAR}
            onFocus={() => setActivo(true)}
            onBlur={() => setActivo(false)}
            style={[tipo.texto, estilos.input, multilinea && estilos.inputAlto]}
          />
        )}
      </View>
      {avisoNumero ? <Text style={[tipo.texto, estilos.error]}>{avisoNumero}</Text> : null}
      {!avisoNumero && error ? <Text style={[tipo.texto, estilos.error]}>{error}</Text> : null}
      {ayuda ? <Text style={[tipo.texto, estilos.ayuda]}>{ayuda}</Text> : null}
    </View>
  );
}

export function CampoFechaFicha({
  etiqueta,
  valor,
  onChange,
  error,
  ayuda,
}: {
  etiqueta: string;
  valor: string;
  onChange: (valor: string) => void;
  error?: string;
  ayuda?: string;
}) {
  const [abierto, setAbierto] = useState(false);
  const [activo, setActivo] = useState(false);
  const inputRef = useRef<TextInputInstance>(null);
  const [, setRevision] = useState(0);
  const iso = fechaCortaAISO(valor);
  const fecha = iso ? isoADate(iso) : new Date();
  const iluminado = activo || abierto;

  return (
    <View style={estilos.campo}>
      <View style={estilos.filaEtiqueta}>
        <Text style={[tipo.semi, estilos.etiqueta]}>{etiqueta}</Text>
        <Pressable onPress={() => onChange(fechaISOaCorta(hoyISO()))} hitSlop={8}>
          <Text style={[tipo.negrita, estilos.link]}>Hoy</Text>
        </Pressable>
      </View>
      <View style={[estilos.caja, error ? estilos.cajaError : null, iluminado && estilos.cajaActiva]}>
        <Ionicons name="calendar-outline" size={20} color={iluminado ? AMBAR : GRIS} style={estilos.icono} />
        <TextInput
          ref={inputRef}
          value={valor}
          onChangeText={(texto) => {
            const siguiente = enmascararFecha(texto);
            if (siguiente !== texto) {
              inputRef.current?.setNativeProps({ text: siguiente });
              setRevision((actual) => actual + 1);
            }
            onChange(siguiente);
          }}
          placeholder="DD/MM/AAAA"
          placeholderTextColor={GRIS}
          keyboardType="number-pad"
          maxLength={10}
          cursorColor={AMBAR}
          selectionColor={AMBAR}
          onFocus={() => setActivo(true)}
          onBlur={() => setActivo(false)}
          style={[tipo.texto, estilos.input]}
        />
        <Pressable onPress={() => setAbierto(true)} hitSlop={8} accessibilityLabel="Abrir calendario">
          <Text style={[tipo.negrita, estilos.link]}>Elegir</Text>
        </Pressable>
      </View>
      {error ? <Text style={[tipo.texto, estilos.error]}>{error}</Text> : null}
      {!error && ayuda ? <Text style={[tipo.texto, estilos.ayuda]}>{ayuda}</Text> : null}
      {abierto ? (
        <DateTimePicker
          value={fecha}
          mode="date"
          themeVariant="dark"
          display={Platform.OS === "ios" ? "spinner" : "default"}
          onChange={(evento, elegida) => {
            if (evento.type === "dismissed" || !elegida) {
              setAbierto(false);
              return;
            }
            onChange(fechaISOaCorta(dateAISO(elegida)));
            if (Platform.OS !== "ios") setAbierto(false);
          }}
        />
      ) : null}
      {abierto && Platform.OS === "ios" ? (
        <Pressable onPress={() => setAbierto(false)}>
          <Text style={[tipo.negrita, estilos.link]}>Listo</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

export function ChipsFicha<T extends string>({
  etiqueta,
  valor,
  opciones,
  onChange,
  error,
  ayuda,
}: {
  etiqueta: string;
  valor?: T;
  opciones: { valor: T; etiqueta: string }[];
  onChange: (valor: T) => void;
  error?: string;
  ayuda?: string;
}) {
  return (
    <View style={estilos.campo}>
      <Text style={[tipo.semi, estilos.etiqueta]}>{etiqueta}</Text>
      <View style={estilos.chips}>
        {opciones.map((opcion) => {
          const activo = opcion.valor === valor;
          return (
            <Pressable
              key={opcion.valor}
              accessibilityRole="button"
              accessibilityState={{ selected: activo }}
              onPress={() => onChange(opcion.valor)}
              style={[estilos.chip, activo && estilos.chipActivo]}
            >
              <Text style={[tipo.semi, estilos.chipTexto, activo && estilos.chipTextoActivo]}>{opcion.etiqueta}</Text>
            </Pressable>
          );
        })}
      </View>
      {error ? <Text style={[tipo.texto, estilos.error]}>{error}</Text> : null}
      {!error && ayuda ? <Text style={[tipo.texto, estilos.ayuda]}>{ayuda}</Text> : null}
    </View>
  );
}

export function InterruptorFicha({
  etiqueta,
  detalle,
  valor,
  onChange,
}: {
  etiqueta: string;
  detalle?: string;
  valor: boolean;
  onChange: (valor: boolean) => void;
}) {
  return (
    <View style={estilos.interruptor}>
      <View style={estilos.flex}>
        <Text style={[tipo.negrita, estilos.interruptorTitulo]}>{etiqueta}</Text>
        {detalle ? <Text style={[tipo.texto, estilos.ayuda]}>{detalle}</Text> : null}
      </View>
      <Switch
        value={valor}
        onValueChange={onChange}
        trackColor={{ false: "rgba(255,255,255,0.28)", true: AMBAR }}
        thumbColor={valor ? TINTA : BLANCO}
      />
    </View>
  );
}

export function FotoFicha({
  uri,
  detalle,
  onCamara,
  onGaleria,
  onQuitar,
}: {
  uri: string | null;
  detalle?: ReactNode;
  onCamara: () => void;
  onGaleria: () => void;
  onQuitar: () => void;
}) {
  return (
    <View style={estilos.foto}>
      {uri ? (
        <Image source={{ uri }} style={estilos.preview} accessibilityLabel="Foto de la propiedad" />
      ) : (
        <View style={estilos.vacioFoto}>
          <View style={estilos.casaBrillo}>
            <Ionicons name="home" size={34} color={AMBAR} />
          </View>
          <Text style={[tipo.texto, estilos.ayudaCentro]}>Opcional. Podés sacarla ahora o elegirla de la galería.</Text>
        </View>
      )}
      {detalle}
      <View style={estilos.accionesFoto}>
        <Pressable style={estilos.accionFoto} onPress={onCamara} accessibilityRole="button">
          <Ionicons name="camera-outline" size={18} color={TINTA} />
          <Text style={[tipo.boton, estilos.accionFotoTexto]}>Cámara</Text>
        </Pressable>
        <Pressable style={estilos.accionFoto} onPress={onGaleria} accessibilityRole="button">
          <Ionicons name="images-outline" size={18} color={TINTA} />
          <Text style={[tipo.boton, estilos.accionFotoTexto]}>Galería</Text>
        </Pressable>
      </View>
      {uri ? (
        <Pressable onPress={onQuitar} accessibilityRole="button">
          <Text style={[tipo.semi, estilos.quitar]}>Quitar foto</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  tarjeta: {
    backgroundColor: "rgba(16,18,20,0.62)",
    borderRadius: 24,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.28)",
    padding: espacio.lg,
    gap: espacio.lg,
  },
  tituloTarjeta: {
    color: BLANCO,
  },
  campo: {
    gap: espacio.sm,
  },
  etiqueta: {
    fontSize: 14,
    lineHeight: 18,
    color: "rgba(255,255,255,0.88)",
  },
  filaEtiqueta: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  caja: {
    minHeight: 52,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.22)",
    backgroundColor: "rgba(255,255,255,0.1)",
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    gap: 10,
  },
  cajaActiva: {
    borderColor: AMBAR,
  },
  cajaAlta: {
    alignItems: "flex-start",
    paddingVertical: 12,
  },
  cajaError: {
    borderColor: "#E7A39A",
  },
  icono: {
    marginTop: 1,
  },
  input: {
    flex: 1,
    fontSize: 16,
    color: BLANCO,
    paddingVertical: 12,
  },
  inputAlto: {
    minHeight: 72,
    textAlignVertical: "top",
  },
  error: {
    color: "#F3C2BA",
    fontSize: 13,
  },
  ayuda: {
    color: "rgba(255,255,255,0.72)",
    fontSize: 13,
    lineHeight: 18,
  },
  ayudaCentro: {
    color: "rgba(255,255,255,0.72)",
    fontSize: 13,
    lineHeight: 18,
    textAlign: "center",
  },
  link: {
    color: AMBAR,
    fontSize: 14,
    lineHeight: 18,
  },
  chips: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: espacio.sm,
  },
  chip: {
    borderRadius: radio.pill,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.28)",
    backgroundColor: "rgba(255,255,255,0.1)",
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  chipActivo: {
    backgroundColor: AMBAR,
    borderColor: AMBAR,
  },
  chipTexto: {
    color: BLANCO,
    fontSize: 14,
    lineHeight: 18,
  },
  chipTextoActivo: {
    color: TINTA,
  },
  interruptor: {
    flexDirection: "row",
    alignItems: "center",
    gap: espacio.md,
  },
  interruptorTitulo: {
    fontSize: 16,
    lineHeight: 22,
    color: BLANCO,
  },
  flex: {
    flex: 1,
    gap: 2,
  },
  foto: {
    gap: espacio.md,
  },
  preview: {
    width: "100%",
    height: 180,
    borderRadius: 16,
    backgroundColor: "rgba(0,0,0,0.22)",
  },
  vacioFoto: {
    height: 160,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
    gap: espacio.sm,
    paddingHorizontal: espacio.lg,
    backgroundColor: "rgba(0,0,0,0.22)",
  },
  casaBrillo: {
    width: 72,
    height: 72,
    borderRadius: 36,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(242,179,93,0.18)",
  },
  accionesFoto: {
    flexDirection: "row",
    gap: espacio.sm,
  },
  accionFoto: {
    flex: 1,
    minHeight: 44,
    borderRadius: 12,
    backgroundColor: AMBAR,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  accionFotoTexto: {
    color: TINTA,
    fontSize: 15,
  },
  quitar: {
    color: "rgba(255,255,255,0.78)",
    textAlign: "center",
    fontSize: 14,
    lineHeight: 18,
  },
});
