import type { ReactNode } from "react";
import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { ETIQUETA_ESTADO_CUENTA, ETIQUETA_ESTADO_PROPIEDAD } from "../domain/format";
import { colores, coloresEstado, espacio, radio, tipo, vidrioBorde, vidrioFondo } from "../theme/tema";
import type { EstadoCuenta, EstadoPropiedad } from "../types/models";

export function Marca({ clara = false }: { clara?: boolean }) {
  return (
    <View style={[estilos.marca, clara && estilos.marcaClara]}>
      <Text style={[tipo.negrita, estilos.marcaTexto, clara && estilos.marcaTextoClara]}>Cx</Text>
    </View>
  );
}

export function Cargando({ claro = false }: { claro?: boolean }) {
  return (
    <View style={[estilos.carga, claro && estilos.cargaClara]}>
      <Marca clara={!claro} />
      <Text style={[tipo.cartel, estilos.cargaTitulo, claro && estilos.cargaTituloClaro]}>Cuotix</Text>
    </View>
  );
}

export function Tarjeta({
  children,
  style,
  vidrio = false,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  vidrio?: boolean;
}) {
  return <View style={[estilos.tarjeta, vidrio && estilos.vidrio, style]}>{children}</View>;
}

export function Aviso({ texto, tono = "aviso" }: { texto: string; tono?: "aviso" | "alerta" }) {
  const alerta = tono === "alerta";
  return (
    <View style={[estilos.aviso, alerta ? estilos.avisoAlerta : estilos.avisoAviso]}>
      <Text style={[tipo.texto, estilos.avisoTexto, alerta ? estilos.avisoTextoAlerta : estilos.avisoTextoAviso]}>{texto}</Text>
    </View>
  );
}

export function AvisoPago({ texto }: { texto: string }) {
  return (
    <View style={estilos.avisoPago} accessibilityLiveRegion="polite">
      <Ionicons name="checkmark-circle" size={20} color="#2B211C" />
      <Text style={[tipo.semi, estilos.avisoPagoTexto]}>{texto}</Text>
    </View>
  );
}

export function Vacio({
  titulo,
  detalle,
  accion,
  onAccion,
  vidrio = false,
}: {
  titulo: string;
  detalle: string;
  accion?: string;
  onAccion?: () => void;
  vidrio?: boolean;
}) {
  return (
    <Tarjeta vidrio={vidrio}>
      <Text style={[tipo.cartel, estilos.vacioTitulo]}>{titulo}</Text>
      <Text style={tipo.ayuda}>{detalle}</Text>
      {accion && onAccion ? (
        <Pressable onPress={onAccion} style={estilos.vacioAccion}>
          <Text style={[tipo.boton, estilos.vacioAccionTexto]}>{accion}</Text>
        </Pressable>
      ) : null}
    </Tarjeta>
  );
}

export function FilaDato({ etiqueta, valor, destacado = false }: { etiqueta: string; valor: string; destacado?: boolean }) {
  return (
    <View style={estilos.filaDato}>
      <Text style={tipo.ayuda}>{etiqueta}</Text>
      <Text style={[tipo.semi, estilos.filaValor, destacado && estilos.filaValorDestacado]}>{valor}</Text>
    </View>
  );
}

export function EstadoBadge({
  texto,
  fondo,
  tinta,
}: {
  texto: string;
  fondo: string;
  tinta: string;
}) {
  return (
    <View style={[estilos.badge, { backgroundColor: fondo }]}>
      <Text style={[tipo.negrita, estilos.badgeTexto, { color: tinta }]}>{texto}</Text>
    </View>
  );
}

export function BadgeEstadoCuenta({ estado }: { estado: EstadoCuenta }) {
  const tono = coloresEstado(estado);
  return <EstadoBadge texto={ETIQUETA_ESTADO_CUENTA[estado]} fondo={tono.fondo} tinta={tono.texto} />;
}

export function BadgeEstadoPropiedad({ estado }: { estado: EstadoPropiedad }) {
  return (
    <EstadoBadge texto={ETIQUETA_ESTADO_PROPIEDAD[estado]} fondo={colores.acentoSuave} tinta={colores.acentoProfundo} />
  );
}

export function AccionHeader({
  etiqueta,
  onPress,
  clara = false,
}: {
  etiqueta: string;
  onPress: () => void;
  clara?: boolean;
}) {
  return (
    <Pressable onPress={onPress} hitSlop={8} style={estilos.accionHeader}>
      <Text style={[tipo.boton, estilos.accionHeaderTexto, clara && estilos.accionHeaderClara]}>{etiqueta}</Text>
    </Pressable>
  );
}

const estilos = StyleSheet.create({
  marca: {
    width: 52,
    height: 52,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: colores.bloqueoLinea,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colores.bloqueoElevado,
  },
  marcaClara: {
    backgroundColor: colores.acento,
    borderColor: colores.acento,
  },
  marcaTexto: {
    color: colores.bloqueoTexto,
    fontSize: 18,
    letterSpacing: -0.4,
  },
  marcaTextoClara: {
    color: colores.blanco,
  },
  carga: {
    flex: 1,
    backgroundColor: colores.bloqueo,
    alignItems: "center",
    justifyContent: "center",
    gap: espacio.md,
  },
  cargaClara: {
    backgroundColor: colores.fondo,
  },
  cargaTitulo: {
    color: colores.bloqueoTexto,
  },
  cargaTituloClaro: {
    color: colores.tinta,
  },
  tarjeta: {
    backgroundColor: colores.superficie,
    borderRadius: radio.md,
    borderWidth: 1,
    borderColor: colores.linea,
    padding: espacio.lg,
    gap: espacio.sm,
  },
  vidrio: {
    backgroundColor: vidrioFondo,
    borderColor: vidrioBorde,
    borderRadius: 20,
  },
  aviso: {
    borderRadius: radio.sm,
    padding: espacio.md,
  },
  avisoAviso: { backgroundColor: colores.porVencerFondo },
  avisoAlerta: { backgroundColor: colores.atrasadoFondo },
  avisoTexto: { fontSize: 14, lineHeight: 20 },
  avisoTextoAviso: { color: colores.porVencer },
  avisoTextoAlerta: { color: colores.atrasado },
  avisoPago: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderRadius: 16,
    backgroundColor: "rgba(242,179,93,0.94)",
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  avisoPagoTexto: { flex: 1, color: "#2B211C", fontSize: 14, lineHeight: 20 },
  vacioTitulo: {
    color: colores.tinta,
  },
  vacioAccion: {
    marginTop: espacio.sm,
  },
  vacioAccionTexto: {
    color: colores.acento,
    fontSize: 15,
  },
  filaDato: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: espacio.md,
    paddingVertical: 6,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colores.linea,
  },
  filaValor: {
    flexShrink: 1,
    textAlign: "right",
    color: colores.tinta,
    fontSize: 15,
  },
  filaValorDestacado: {
    color: colores.acentoProfundo,
    fontSize: 16,
  },
  badge: {
    alignSelf: "flex-start",
    borderRadius: radio.pill,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  badgeTexto: {
    fontSize: 12,
    lineHeight: 16,
  },
  accionHeader: {
    paddingHorizontal: 4,
  },
  accionHeaderTexto: {
    color: colores.acento,
    fontSize: 16,
  },
  accionHeaderClara: {
    color: "#FFFFFF",
  },
});
