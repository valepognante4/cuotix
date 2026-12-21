import { Image, Pressable, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { ETIQUETA_ESTADO_CUENTA, ETIQUETA_OPERACION, formatoFecha, formatoMoneda, textoPlazo } from "../domain/format";
import { colores, espacio, radio, tipo } from "../theme/tema";
import type { EstadoCuenta } from "../types/models";
import { uriDeFoto } from "../storage/fotos";
import type { Obligacion } from "../domain/estadoCuenta";
import type { ResumenPropiedad } from "../domain/estadoCuenta";
import type { Propiedad } from "../types/models";

export function TarjetaPropiedadInicio({
  propiedad,
  resumen,
  onPress,
}: {
  propiedad: Propiedad;
  resumen?: ResumenPropiedad;
  onPress: () => void;
}) {
  const uri = uriDeFoto(propiedad.foto);
  const tono = resumen ? tonoInicio(resumen.estado) : null;
  const etiqueta = resumen
    ? resumen.estado === "atrasado"
      ? "Atrasada"
      : ETIQUETA_ESTADO_CUENTA[resumen.estado]
    : "";
  const totales = resumen?.cuotasTotales ?? 0;
  const pagadas = resumen?.cuotasPagadas ?? 0;
  const avance = totales > 0 ? Math.min(100, Math.round((pagadas / totales) * 100)) : 0;
  const esAlquiler = propiedad.tipoOperacion === "alquiler";

  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [estilos.ficha, pressed && estilos.presionada]}
      android_ripple={{ color: colores.linea }}
    >
      <View style={estilos.fichaMedia}>
        {uri ? (
          <Image source={{ uri }} style={estilos.fichaFoto} resizeMode="cover" />
        ) : (
          <View style={estilos.fichaSinFoto}>
            <Ionicons name="home" size={40} color="#F2B35D" />
          </View>
        )}
        <LinearGradient
          colors={["rgba(43,33,28,0)", "rgba(43,33,28,0.9)"]}
          style={estilos.fichaVelo}
        >
          <View style={estilos.fichaFila}>
            <Text style={[tipo.cartel, estilos.fichaTitulo]}>
              {propiedad.titulo}
            </Text>
            {tono ? (
              <View style={[estilos.badgeInicio, { backgroundColor: tono.fondo }]}>
                <Text style={[tipo.negrita, estilos.badgeInicioTexto, { color: tono.texto }]}>{etiqueta}</Text>
              </View>
            ) : null}
          </View>
          <Text style={[tipo.semi, estilos.fichaOperacion]}>{ETIQUETA_OPERACION[propiedad.tipoOperacion]}</Text>
          {!esAlquiler && totales > 0 ? (
            <>
              <View style={estilos.barra}>
                <View style={[estilos.barraRelleno, { width: `${avance}%` }]} />
              </View>
              <Text style={[tipo.texto, estilos.fichaCuotas]}>
                {pagadas} de {totales} cuotas
              </Text>
            </>
          ) : null}
        </LinearGradient>
      </View>
    </Pressable>
  );
}

export function FilaObligacion({
  item,
  hoy,
  onPress,
  onPagar,
}: {
  item: Obligacion;
  hoy: string;
  onPress: () => void;
  onPagar: () => void;
}) {
  const vencido = item.diasHastaVencimiento < 0;
  return (
    <View style={estilos.fila}>
      <Pressable onPress={onPress} style={({ pressed }) => [estilos.flex, pressed && estilos.presionada]}>
        <Text style={[tipo.negrita, estilos.titulo]}>
          {item.etiqueta}
        </Text>
        <Text style={tipo.ayuda}>
          {item.tituloPropiedad}
        </Text>
        <Text style={[tipo.semi, estilos.plazo, vencido && estilos.plazoVencido]}>
          {textoPlazo(item.fechaVencimiento, hoy)} · {formatoFecha(item.fechaVencimiento)}
        </Text>
      </Pressable>
      <View style={estilos.lado}>
        <Text style={[tipo.numero, estilos.monto]}>{formatoMoneda(item.monto, item.moneda)}</Text>
        <Pressable onPress={onPagar} hitSlop={6} style={estilos.pagar}>
          <Text style={[tipo.boton, estilos.pagarTexto]}>Pagar</Text>
        </Pressable>
      </View>
    </View>
  );
}

function tonoInicio(estado: EstadoCuenta): { fondo: string; texto: string } {
  if (estado === "atrasado") return { fondo: "rgba(229,115,106,0.28)", texto: "#F6D2CD" };
  if (estado === "por_vencer") return { fondo: "rgba(242,179,93,0.28)", texto: "#F2B35D" };
  return { fondo: "rgba(255,255,255,0.16)", texto: "#FFFFFF" };
}

const estilos = StyleSheet.create({
  fila: {
    backgroundColor: colores.superficie,
    borderRadius: radio.md,
    borderWidth: 1,
    borderColor: colores.linea,
    padding: espacio.md,
    flexDirection: "row",
    gap: espacio.md,
  },
  presionada: {
    opacity: 0.82,
  },
  cabecera: {
    flexDirection: "row",
    gap: espacio.sm,
    alignItems: "flex-start",
  },
  flex: {
    flex: 1,
  },
  titulo: {
    fontSize: 16,
    lineHeight: 22,
    color: colores.tinta,
  },
  plazo: {
    marginTop: 4,
    color: colores.porVencer,
    fontSize: 13,
    lineHeight: 18,
  },
  plazoVencido: {
    color: colores.atrasado,
  },
  lado: {
    alignItems: "flex-end",
    justifyContent: "space-between",
  },
  monto: {
    color: colores.tinta,
    fontSize: 14,
    lineHeight: 18,
    textAlign: "right",
  },
  pagar: {
    paddingVertical: 4,
  },
  pagarTexto: {
    color: colores.acento,
    fontSize: 14,
  },
  ficha: {
    borderRadius: 22,
    overflow: "hidden",
    backgroundColor: "rgba(16,18,20,0.72)",
    shadowColor: "#2B211C",
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.12,
    shadowRadius: 16,
    elevation: 3,
  },
  fichaMedia: {
    height: 196,
    justifyContent: "flex-end",
  },
  fichaFoto: {
    position: "absolute",
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
  },
  fichaSinFoto: {
    position: "absolute",
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(16,18,20,0.72)",
  },
  fichaVelo: {
    paddingHorizontal: 14,
    paddingTop: 36,
    paddingBottom: 14,
    gap: 6,
  },
  fichaFila: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  fichaTitulo: {
    flex: 1,
    color: "#FFFFFF",
  },
  fichaOperacion: {
    color: "rgba(255,255,255,0.86)",
    fontSize: 13,
    lineHeight: 18,
  },
  fichaCuotas: {
    color: "rgba(255,255,255,0.86)",
    fontSize: 12,
  },
  barra: {
    height: 4,
    borderRadius: 99,
    backgroundColor: "rgba(255,255,255,0.35)",
    overflow: "hidden",
  },
  barraRelleno: {
    height: "100%",
    borderRadius: 99,
    backgroundColor: "#F2B35D",
  },
  badgeInicio: {
    flexShrink: 0,
    borderRadius: radio.pill,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  badgeInicioTexto: {
    fontSize: 11,
    lineHeight: 14,
  },
});
