import DateTimePicker from "@react-native-community/datetimepicker";
import { Ionicons } from "@expo/vector-icons";
import { useState, type ReactNode } from "react";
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
} from "react-native";
import { dateAISO, hoyISO, isoADate } from "../domain/fechas";
import { enmascararFecha, fechaCortaAISO, fechaISOaCorta } from "../domain/format";
import { espacio, formulario, radio, tipo } from "../theme/tema";

type Icono = keyof typeof Ionicons.glyphMap;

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
}) {
  return (
    <View style={estilos.campo}>
      <Text style={[tipo.semi, estilos.etiqueta]}>{etiqueta}</Text>
      <View style={[estilos.caja, error ? estilos.cajaError : null, multilinea && estilos.cajaAlta]}>
        <Ionicons name={icono} size={20} color={formulario.textoSuave} style={estilos.icono} />
        <TextInput
          value={valor}
          onChangeText={onChange}
          placeholder={placeholder}
          placeholderTextColor={formulario.placeholder}
          keyboardType={teclado}
          multiline={multilinea}
          autoCorrect={false}
          style={[tipo.texto, estilos.input, multilinea && estilos.inputAlto]}
        />
      </View>
      {error ? <Text style={[tipo.texto, estilos.error]}>{error}</Text> : null}
      {!error && ayuda ? <Text style={[tipo.texto, estilos.ayuda]}>{ayuda}</Text> : null}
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
  const iso = fechaCortaAISO(valor);
  const fecha = iso ? isoADate(iso) : new Date();

  return (
    <View style={estilos.campo}>
      <View style={estilos.filaEtiqueta}>
        <Text style={[tipo.semi, estilos.etiqueta]}>{etiqueta}</Text>
        <Pressable onPress={() => onChange(fechaISOaCorta(hoyISO()))} hitSlop={8}>
          <Text style={[tipo.negrita, estilos.link]}>Hoy</Text>
        </Pressable>
      </View>
      <View style={[estilos.caja, error ? estilos.cajaError : null]}>
        <Ionicons name="calendar-outline" size={20} color={formulario.textoSuave} style={estilos.icono} />
        <TextInput
          value={valor}
          onChangeText={(texto) => onChange(enmascararFecha(texto))}
          placeholder="DD/MM/AAAA"
          placeholderTextColor={formulario.placeholder}
          keyboardType="number-pad"
          maxLength={10}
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
}: {
  etiqueta: string;
  valor?: T;
  opciones: { valor: T; etiqueta: string }[];
  onChange: (valor: T) => void;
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
        trackColor={{ false: formulario.borde, true: formulario.verde }}
        thumbColor={formulario.blanco}
      />
    </View>
  );
}

export function FotoFicha({
  uri,
  onCamara,
  onGaleria,
  onQuitar,
}: {
  uri: string | null;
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
          <Ionicons name="image-outline" size={28} color={formulario.textoSuave} />
          <Text style={[tipo.texto, estilos.ayudaCentro]}>Opcional. Podés sacarla ahora o elegirla de la galería.</Text>
        </View>
      )}
      <View style={estilos.accionesFoto}>
        <Pressable style={estilos.accionFoto} onPress={onCamara} accessibilityRole="button">
          <Ionicons name="camera-outline" size={18} color={formulario.verde} />
          <Text style={[tipo.boton, estilos.accionFotoTexto]}>Cámara</Text>
        </Pressable>
        <Pressable style={estilos.accionFoto} onPress={onGaleria} accessibilityRole="button">
          <Ionicons name="images-outline" size={18} color={formulario.verde} />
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
    backgroundColor: formulario.tarjeta,
    borderRadius: radio.lg,
    borderWidth: 1,
    borderColor: formulario.borde,
    padding: espacio.lg,
    gap: espacio.lg,
  },
  tituloTarjeta: {
    color: formulario.texto,
  },
  campo: {
    gap: espacio.sm,
  },
  etiqueta: {
    fontSize: 14,
    lineHeight: 18,
    color: formulario.texto,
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
    borderColor: formulario.borde,
    backgroundColor: formulario.blanco,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    gap: 10,
  },
  cajaAlta: {
    alignItems: "flex-start",
    paddingVertical: 12,
  },
  cajaError: {
    borderColor: "#9C2B22",
  },
  icono: {
    marginTop: 1,
  },
  input: {
    flex: 1,
    fontSize: 16,
    color: formulario.texto,
    paddingVertical: 12,
  },
  inputAlto: {
    minHeight: 72,
    textAlignVertical: "top",
  },
  error: {
    color: "#9C2B22",
    fontSize: 13,
  },
  ayuda: {
    color: formulario.textoSuave,
    fontSize: 13,
    lineHeight: 18,
  },
  ayudaCentro: {
    color: formulario.textoSuave,
    fontSize: 13,
    lineHeight: 18,
    textAlign: "center",
  },
  link: {
    color: formulario.verde,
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
    borderColor: formulario.borde,
    backgroundColor: formulario.blanco,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  chipActivo: {
    backgroundColor: formulario.verde,
    borderColor: formulario.verde,
  },
  chipTexto: {
    color: formulario.texto,
    fontSize: 14,
    lineHeight: 18,
  },
  chipTextoActivo: {
    color: formulario.blanco,
  },
  interruptor: {
    flexDirection: "row",
    alignItems: "center",
    gap: espacio.md,
  },
  interruptorTitulo: {
    fontSize: 16,
    lineHeight: 22,
    color: formulario.texto,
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
    borderRadius: 14,
    backgroundColor: formulario.fondo,
  },
  vacioFoto: {
    height: 140,
    borderRadius: 14,
    borderWidth: 1,
    borderStyle: "dashed",
    borderColor: formulario.borde,
    alignItems: "center",
    justifyContent: "center",
    gap: espacio.sm,
    paddingHorizontal: espacio.xl,
  },
  accionesFoto: {
    flexDirection: "row",
    gap: espacio.sm,
  },
  accionFoto: {
    flex: 1,
    minHeight: 44,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: formulario.borde,
    backgroundColor: formulario.blanco,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  accionFotoTexto: {
    color: formulario.verde,
    fontSize: 15,
  },
  quitar: {
    color: formulario.textoSuave,
    textAlign: "center",
    fontSize: 14,
    lineHeight: 18,
  },
});
