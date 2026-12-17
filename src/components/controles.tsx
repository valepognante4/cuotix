import DateTimePicker from "@react-native-community/datetimepicker";
import { useState } from "react";
import {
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
import { colores, espacio, radio, tipo, vidrioBorde, vidrioFondo } from "../theme/tema";

type BotonProps = {
  titulo: string;
  onPress: () => void;
  variante?: "primario" | "secundario" | "peligro" | "fantasma";
  deshabilitado?: boolean;
  cargando?: boolean;
};

export function Boton({
  titulo,
  onPress,
  variante = "primario",
  deshabilitado = false,
  cargando = false,
}: BotonProps) {
  const apagado = deshabilitado || cargando;
  return (
    <Pressable
      accessibilityRole="button"
      disabled={apagado}
      onPress={onPress}
      style={({ pressed }) => [
        estilos.boton,
        estilosBoton[variante],
        (pressed || apagado) && estilos.atenuado,
      ]}
    >
      <Text style={[tipo.boton, estilos.botonTexto, textosBoton[variante]]}>{cargando ? "Guardando…" : titulo}</Text>
    </Pressable>
  );
}

type CampoProps = {
  etiqueta: string;
  valor: string;
  onChange: (valor: string) => void;
  placeholder?: string;
  ayuda?: string;
  error?: string;
  teclado?: KeyboardTypeOptions;
  multilinea?: boolean;
  seguro?: boolean;
};

export function CampoTexto({
  etiqueta,
  valor,
  onChange,
  placeholder,
  ayuda,
  error,
  teclado = "default",
  multilinea = false,
  seguro = false,
}: CampoProps) {
  return (
    <View style={estilos.campo}>
      <Text style={tipo.seccion}>{etiqueta}</Text>
      <TextInput
        value={valor}
        onChangeText={onChange}
        placeholder={placeholder}
        placeholderTextColor={colores.tintaFloja}
        keyboardType={teclado}
        multiline={multilinea}
        secureTextEntry={seguro}
        autoCorrect={false}
        style={[tipo.texto, estilos.input, multilinea && estilos.multilinea, error ? estilos.inputError : null]}
      />
      {error ? <Text style={[tipo.texto, estilos.error]}>{error}</Text> : null}
      {!error && ayuda ? <Text style={tipo.ayuda}>{ayuda}</Text> : null}
    </View>
  );
}

type FechaProps = {
  etiqueta: string;
  valor: string;
  onChange: (valor: string) => void;
  error?: string;
};

export function CampoFecha({ etiqueta, valor, onChange, error }: FechaProps) {
  const [abierto, setAbierto] = useState(false);
  const iso = fechaCortaAISO(valor);
  const fecha = iso ? isoADate(iso) : new Date();

  return (
    <View style={estilos.campo}>
      <View style={estilos.filaEtiqueta}>
        <Text style={tipo.seccion}>{etiqueta}</Text>
        <Pressable onPress={() => onChange(fechaISOaCorta(hoyISO()))} hitSlop={8}>
          <Text style={[tipo.negrita, estilos.link]}>Hoy</Text>
        </Pressable>
      </View>
      <View style={estilos.filaFecha}>
        <TextInput
          value={valor}
          onChangeText={(texto) => onChange(enmascararFecha(texto))}
          placeholder="DD/MM/AAAA"
          placeholderTextColor={colores.tintaFloja}
          keyboardType="number-pad"
          maxLength={10}
          style={[tipo.texto, estilos.input, estilos.flex, error ? estilos.inputError : null]}
        />
        <Pressable style={estilos.calendario} onPress={() => setAbierto(true)} accessibilityLabel="Abrir calendario">
          <Text style={[tipo.negrita, estilos.calendarioTexto]}>Calendario</Text>
        </Pressable>
      </View>
      {error ? <Text style={[tipo.texto, estilos.error]}>{error}</Text> : null}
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

type Opcion<T extends string> = { valor: T; etiqueta: string };

type SelectorProps<T extends string> = {
  etiqueta: string;
  valor: T;
  opciones: Opcion<T>[];
  onChange: (valor: T) => void;
};

export function SelectorOpciones<T extends string>({ etiqueta, valor, opciones, onChange }: SelectorProps<T>) {
  return (
    <View style={estilos.campo}>
      <Text style={tipo.seccion}>{etiqueta}</Text>
      <View style={estilos.opciones}>
        {opciones.map((opcion) => {
          const activo = opcion.valor === valor;
          return (
            <Pressable
              key={opcion.valor}
              onPress={() => onChange(opcion.valor)}
              style={[estilos.opcion, activo && estilos.opcionActiva]}
            >
              <Text style={[tipo.semi, estilos.opcionTexto, activo && estilos.opcionTextoActivo]}>{opcion.etiqueta}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

type InterruptorProps = {
  etiqueta: string;
  detalle?: string;
  valor: boolean;
  onChange: (valor: boolean) => void;
};

export function FilaInterruptor({
  etiqueta,
  detalle,
  valor,
  onChange,
  vidrio = false,
}: InterruptorProps & { vidrio?: boolean }) {
  return (
    <View style={[estilos.interruptor, vidrio && estilos.interruptorVidrio]}>
      <View style={estilos.flex}>
        <Text style={[tipo.negrita, estilos.interruptorTitulo]}>{etiqueta}</Text>
        {detalle ? <Text style={tipo.ayuda}>{detalle}</Text> : null}
      </View>
      <Switch
        value={valor}
        onValueChange={onChange}
        trackColor={{ false: colores.linea, true: colores.acento }}
        thumbColor={colores.blanco}
      />
    </View>
  );
}

const estilosBoton = StyleSheet.create({
  primario: { backgroundColor: colores.acento },
  secundario: { backgroundColor: colores.acentoSuave },
  peligro: { backgroundColor: colores.atrasadoFondo },
  fantasma: { backgroundColor: "transparent" },
});

const textosBoton = StyleSheet.create({
  primario: { color: colores.blanco },
  secundario: { color: colores.acentoProfundo },
  peligro: { color: colores.atrasado },
  fantasma: { color: colores.acento },
});

const estilos = StyleSheet.create({
  boton: {
    minHeight: 48,
    borderRadius: radio.md,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: espacio.lg,
    paddingVertical: 12,
  },
  botonTexto: {
    fontSize: 16,
  },
  atenuado: {
    opacity: 0.55,
  },
  campo: {
    gap: espacio.sm,
  },
  input: {
    backgroundColor: colores.superficie,
    borderWidth: 1,
    borderColor: colores.linea,
    borderRadius: radio.sm,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 16,
    color: colores.tinta,
  },
  inputError: {
    borderColor: colores.atrasado,
  },
  multilinea: {
    minHeight: 96,
    textAlignVertical: "top",
  },
  error: {
    color: colores.atrasado,
    fontSize: 13,
  },
  filaEtiqueta: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  filaFecha: {
    flexDirection: "row",
    gap: espacio.sm,
  },
  flex: {
    flex: 1,
  },
  calendario: {
    justifyContent: "center",
    paddingHorizontal: 12,
    borderRadius: radio.sm,
    backgroundColor: colores.acentoSuave,
  },
  calendarioTexto: {
    color: colores.acentoProfundo,
    fontSize: 13,
  },
  link: {
    color: colores.acento,
    fontSize: 13,
  },
  opciones: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: espacio.sm,
  },
  opcion: {
    borderRadius: radio.pill,
    borderWidth: 1,
    borderColor: colores.linea,
    backgroundColor: colores.superficie,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  opcionActiva: {
    backgroundColor: colores.acento,
    borderColor: colores.acento,
  },
  opcionTexto: {
    color: colores.tinta,
    fontSize: 14,
    lineHeight: 18,
  },
  opcionTextoActivo: {
    color: colores.blanco,
  },
  interruptor: {
    flexDirection: "row",
    alignItems: "center",
    gap: espacio.md,
    backgroundColor: colores.superficie,
    borderRadius: radio.md,
    borderWidth: 1,
    borderColor: colores.linea,
    padding: espacio.lg,
  },
  interruptorVidrio: {
    backgroundColor: vidrioFondo,
    borderColor: vidrioBorde,
    borderRadius: 20,
  },
  interruptorTitulo: {
    fontSize: 16,
    lineHeight: 22,
    color: colores.tinta,
    marginBottom: 2,
  },
});
