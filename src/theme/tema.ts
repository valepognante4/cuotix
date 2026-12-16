import { StyleSheet } from "react-native";
import type { EstadoCuenta } from "../types/models";

export const colores = {
  fondo: "#F3EFE6",
  superficie: "#FBF8F2",
  tinta: "#1A2330",
  tintaSuave: "#5E6872",
  tintaFloja: "#8A8175",
  linea: "#E4DAC8",
  acento: "#0E4D5C",
  acentoProfundo: "#0A3944",
  acentoSuave: "#E4F0F2",
  alDia: "#1B6B45",
  alDiaFondo: "#E4F3EA",
  porVencer: "#8A5A12",
  porVencerFondo: "#F8EDD8",
  atrasado: "#9C2B22",
  atrasadoFondo: "#F8E5E2",
  blanco: "#FFFCF7",
  bloqueo: "#142028",
  bloqueoElevado: "#1D2C34",
  bloqueoTexto: "#F4EFE4",
  bloqueoSuave: "#A9B7B4",
  bloqueoLinea: "#2C4048",
  tecla: "#243840",
};

export const espacio = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
};

export const radio = {
  sm: 10,
  md: 16,
  lg: 22,
  pill: 999,
};

export const sombra = {
  shadowColor: "#1A2330",
  shadowOffset: { width: 0, height: 8 },
  shadowOpacity: 0.08,
  shadowRadius: 16,
  elevation: 3,
};

/** Paleta de Inicio. El resto de la app sigue con `colores`. */
export const inicio = {
  fondo: "#F6F7F9",
  tarjeta: "#FFFFFF",
  superficie: "#F3F5F7",
  borde: "#E6EAEF",
  tinta: "#141A22",
  tintaSuave: "#5C6775",
  acento: "#123942",
  acentoSuave: "#E6F1F3",
  bannerTexto: "#FFFFFF",
  bannerSuave: "rgba(255,255,255,0.88)",
  velo: "rgba(8,16,22,0.12)",
  veloMedio: "rgba(8,16,22,0.46)",
  veloFuerte: "rgba(8,16,22,0.74)",
  alDia: "#157A45",
  alDiaFondo: "#E8F6EE",
  porVencer: "#8A5A12",
  porVencerFondo: "#FBF3E4",
  atrasado: "#B42318",
  atrasadoFondo: "#FDECEC",
  cobrar: "#157A45",
};

export const sombraInicio = {
  shadowColor: "#141A22",
  shadowOffset: { width: 0, height: 6 },
  shadowOpacity: 0.05,
  shadowRadius: 14,
  elevation: 2,
};

export function coloresEstadoInicio(estado: EstadoCuenta): { texto: string; fondo: string } {
  if (estado === "al_dia") return { texto: inicio.alDia, fondo: inicio.alDiaFondo };
  if (estado === "por_vencer") return { texto: inicio.porVencer, fondo: inicio.porVencerFondo };
  return { texto: inicio.atrasado, fondo: inicio.atrasadoFondo };
}

/** Paleta de la ficha de propiedad. El resto de la app sigue con `colores`. */
export const vidrioFondo = "rgba(255,251,245,0.9)";
export const vidrioBorde = "rgba(255,255,255,0.7)";

export const formulario = {
  fondo: "#F8EFE4",
  tarjeta: "#FFFBF5",
  borde: "#E6D3BF",
  texto: "#2B211C",
  textoSuave: "#7A6A5E",
  verde: "#2F7D4F",
  verdeProfundo: "#1F5C3A",
  blanco: "#FFFFFF",
  placeholder: "#A89888",
};

export function coloresEstado(estado: EstadoCuenta): { texto: string; fondo: string } {
  if (estado === "al_dia") return { texto: colores.alDia, fondo: colores.alDiaFondo };
  if (estado === "por_vencer") return { texto: colores.porVencer, fondo: colores.porVencerFondo };
  return { texto: colores.atrasado, fondo: colores.atrasadoFondo };
}

export const tipo = StyleSheet.create({
  titulo: {
    fontSize: 28,
    fontWeight: "700",
    color: colores.tinta,
    letterSpacing: -0.4,
  },
  seccion: {
    fontSize: 12,
    fontWeight: "700",
    color: colores.tintaSuave,
    letterSpacing: 0.8,
    textTransform: "uppercase",
  },
  cuerpo: {
    fontSize: 16,
    color: colores.tinta,
    lineHeight: 22,
  },
  ayuda: {
    fontSize: 13,
    color: colores.tintaSuave,
    lineHeight: 18,
  },
});
