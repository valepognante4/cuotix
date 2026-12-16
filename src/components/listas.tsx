import { Image, Pressable, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { ETIQUETA_ESTADO_CUENTA, ETIQUETA_OPERACION, formatoFecha, formatoMoneda, textoPlazo } from "../domain/format";
import { colores, coloresEstado, espacio, formulario, radio, tipo, vidrioBorde, vidrioFondo } from "../theme/tema";
import { uriDeFoto } from "../storage/fotos";
import type { Obligacion } from "../domain/estadoCuenta";
import type { ResumenPropiedad } from "../domain/estadoCuenta";
import type { Propiedad } from "../types/models";
import { BadgeEstadoCuenta, BadgeEstadoPropiedad } from "./piezas";

export function TarjetaPropiedad({
  propiedad,
  resumen,
  onPress,
}: {
  propiedad: Propiedad;
  resumen?: ResumenPropiedad;
  onPress: () => void;
}) {
  const proxima = resumen?.proxima;
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [estilos.tarjeta, pressed && estilos.presionada]}
      android_ripple={{ color: colores.linea }}
    >
      <View style={estilos.cabecera}>
        <View style={estilos.flex}>
          <Text style={estilos.titulo} numberOfLines={1}>
            {propiedad.titulo}
          </Text>
          <Text style={tipo.ayuda} numberOfLines={1}>
            {propiedad.direccion}
          </Text>
        </View>
        {resumen ? <BadgeEstadoCuenta estado={resumen.estado} /> : null}
      </View>
      <View style={estilos.badges}>
        <BadgeEstadoPropiedad estado={propiedad.estadoPropiedad} />
      </View>
      <View style={estilos.meta}>
        <Text style={estilos.metaTexto}>
          {resumen ? formatoMoneda(resumen.saldoPendiente, propiedad.moneda) : propiedad.moneda}
          {resumen && resumen.cuotasTotales > 0
            ? ` · ${resumen.cuotasPagadas}/${resumen.cuotasTotales} cuotas`
            : ""}
        </Text>
        {proxima ? (
          <Text style={estilos.metaSuave}>
            {proxima.etiqueta} · {textoPlazo(proxima.fechaVencimiento)}
          </Text>
        ) : (
          <Text style={estilos.metaSuave}>Sin vencimientos pendientes</Text>
        )}
      </View>
    </Pressable>
  );
}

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
  const tono = resumen ? coloresEstado(resumen.estado) : null;
  const etiqueta = resumen
    ? resumen.estado === "atrasado"
      ? "Atrasada"
      : ETIQUETA_ESTADO_CUENTA[resumen.estado]
    : "";
  const totales = resumen?.cuotasTotales ?? 0;
  const pagadas = resumen?.cuotasPagadas ?? 0;
  const avance = totales > 0 ? Math.min(100, Math.round((pagadas / totales) * 100)) : 0;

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
          <LinearGradient
            colors={[formulario.verdeProfundo, formulario.verde]}
            start={{ x: 0.5, y: 0 }}
            end={{ x: 0.5, y: 1 }}
            style={estilos.fichaSinFoto}
          >
            <Ionicons name="home" size={40} color="rgba(255,255,255,0.92)" />
          </LinearGradient>
        )}
        <LinearGradient
          colors={["rgba(43,33,28,0)", "rgba(43,33,28,0.9)"]}
          style={estilos.fichaVelo}
        >
          <View style={estilos.fichaFila}>
            <Text style={estilos.fichaTitulo} numberOfLines={1}>
              {propiedad.titulo}
            </Text>
            {tono ? (
              <View style={[estilos.badgeInicio, { backgroundColor: tono.fondo }]}>
                <Text style={[estilos.badgeInicioTexto, { color: tono.texto }]}>{etiqueta}</Text>
              </View>
            ) : null}
          </View>
          <Text style={estilos.fichaOperacion}>{ETIQUETA_OPERACION[propiedad.tipoOperacion]}</Text>
          {totales > 0 ? (
            <>
              <View style={estilos.barra}>
                <View style={[estilos.barraRelleno, { width: `${avance}%` }]} />
              </View>
              <Text style={estilos.fichaCuotas}>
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
        <Text style={estilos.titulo} numberOfLines={1}>
          {item.etiqueta}
        </Text>
        <Text style={tipo.ayuda} numberOfLines={1}>
          {item.tituloPropiedad}
        </Text>
        <Text style={[estilos.plazo, vencido && estilos.plazoVencido]}>
          {textoPlazo(item.fechaVencimiento, hoy)} · {formatoFecha(item.fechaVencimiento)}
        </Text>
      </Pressable>
      <View style={estilos.lado}>
        <Text style={estilos.monto}>{formatoMoneda(item.monto, item.moneda)}</Text>
        <Pressable onPress={onPagar} hitSlop={6} style={estilos.pagar}>
          <Text style={estilos.pagarTexto}>Pagar</Text>
        </Pressable>
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  tarjeta: {
    backgroundColor: vidrioFondo,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: vidrioBorde,
    padding: espacio.lg,
    gap: espacio.sm,
  },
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
    fontWeight: "700",
    color: colores.tinta,
  },
  badges: {
    flexDirection: "row",
  },
  meta: {
    gap: 2,
  },
  metaTexto: {
    color: colores.tinta,
    fontWeight: "600",
    fontSize: 14,
  },
  metaSuave: {
    color: colores.tintaSuave,
    fontSize: 13,
  },
  plazo: {
    marginTop: 4,
    color: colores.porVencer,
    fontSize: 13,
    fontWeight: "600",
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
    fontWeight: "700",
    fontSize: 14,
  },
  pagar: {
    paddingVertical: 4,
  },
  pagarTexto: {
    color: colores.acento,
    fontWeight: "700",
    fontSize: 14,
  },
  ficha: {
    borderRadius: 22,
    overflow: "hidden",
    backgroundColor: formulario.verdeProfundo,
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
    paddingTop: 28,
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
    fontSize: 18,
    fontWeight: "700",
    letterSpacing: -0.3,
  },
  fichaOperacion: {
    color: "rgba(255,255,255,0.86)",
    fontSize: 13,
    fontWeight: "600",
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
    backgroundColor: "#FFFFFF",
  },
  badgeInicio: {
    flexShrink: 0,
    borderRadius: radio.pill,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  badgeInicioTexto: {
    fontSize: 11,
    fontWeight: "700",
  },
});
