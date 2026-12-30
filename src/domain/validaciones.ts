import { fechaCortaAISO, MAX_DECIMALES_MONTO, MAX_DIGITOS_ENTEROS_MONTO, parseMonto } from "./format";

export { MAX_DECIMALES_MONTO, MAX_DIGITOS_ENTEROS_MONTO };
export const MAX_NOMBRE = 80;
export const MAX_TITULO = 60;
export const MAX_DIRECCION = 100;
export const MAX_NOTAS = 300;
export const MAX_CONCEPTO = 80;
export const MAX_NOTA_PAGO = 200;
export const MAX_TELEFONO = 10;
export const MAX_DNI = 8;
export const AYUDA_TELEFONO = "Sin 0 ni 15. Ej.: 3571 123456";
export const MAX_PORCENTAJE = 1000;
export const MAX_DORMITORIOS = 99;
export const MAX_BANOS = 99;
export const MAX_AMBIENTES = 99;
export const MAX_DIGITOS_SUPERFICIE = 7;
export const MAX_DIA_VENCIMIENTO = 31;

const NOMBRE_PERMITIDO = /[^\p{L} '’\-]/gu;
const NOMBRE_VALIDO = /^[\p{L}]+(?:[ '’\-][\p{L}]+)*$/u;
const TITULO_DIRECCION_PERMITIDO = /[^\p{L}\p{N} .,\-\/°º]/gu;
const TITULO_DIRECCION_VALIDO = /^[\p{L}\p{N} .,\-\/°º]+$/u;
const TEXTO_PROHIBIDO = /[<>{}|\\]/;
const TEXTO_PROHIBIDO_GLOBAL = /[<>{}|\\]/g;
const EMOJI = /\p{Extended_Pictographic}|\uFE0F|\u200D/u;
const EMOJI_GLOBAL = /\p{Extended_Pictographic}|\uFE0F|\u200D/gu;
const CONTROL = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/;
const CONTROL_GLOBAL = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;

export function recortarSiCabe(siguiente: string, actual: string, maximo: number): string {
  if (actual.length > maximo) return siguiente;
  return siguiente.slice(0, maximo);
}

export function filtrarNombre(valor: string, maximo = MAX_NOMBRE): string {
  return valor.replace(NOMBRE_PERMITIDO, "").slice(0, maximo);
}

export function filtrarTituloDireccion(valor: string, maximo: number): string {
  return valor.replace(TITULO_DIRECCION_PERMITIDO, "").replace(/[\r\n]+/g, " ").slice(0, maximo);
}

export function filtrarTextoLibre(valor: string, maximo: number, multilinea = false): string {
  let texto = valor.replace(TEXTO_PROHIBIDO_GLOBAL, "").replace(EMOJI_GLOBAL, "").replace(CONTROL_GLOBAL, "");
  if (!multilinea) texto = texto.replace(/[\r\n]+/g, " ");
  return texto.slice(0, maximo);
}

export function filtrarNombreVisible(valor: string, actual: string, maximo = MAX_NOMBRE): string {
  return recortarSiCabe(valor.replace(NOMBRE_PERMITIDO, ""), actual, maximo);
}

export function filtrarTituloDireccionVisible(valor: string, actual: string, maximo: number): string {
  return recortarSiCabe(valor.replace(TITULO_DIRECCION_PERMITIDO, "").replace(/[\r\n]+/g, " "), actual, maximo);
}

export function filtrarTextoLibreVisible(
  valor: string,
  actual: string,
  maximo: number,
  multilinea = false,
): string {
  let texto = valor.replace(TEXTO_PROHIBIDO_GLOBAL, "").replace(EMOJI_GLOBAL, "").replace(CONTROL_GLOBAL, "");
  if (!multilinea) texto = texto.replace(/[\r\n]+/g, " ");
  return recortarSiCabe(texto, actual, maximo);
}

export function limpiarTelefono(valor: string): string {
  const compacto = valor.replace(/[\s\-().]/g, "");
  let digitos = compacto.replace(/\D/g, "");
  const conPais =
    compacto.startsWith("+54") ||
    compacto.startsWith("0054") ||
    (digitos.startsWith("54") && digitos.length >= 12);
  if (conPais && digitos.startsWith("54")) digitos = digitos.slice(2);
  return digitos;
}

export function limpiarDni(valor: string): string {
  return valor.replace(/\D/g, "");
}

export function filtrarTelefono(valor: string): string {
  return limpiarTelefono(valor);
}

export function filtrarDni(valor: string): string {
  return limpiarDni(valor);
}

export function filtrarEntero(valor: string, maximoDigitos: number): string {
  return valor.replace(/\D/g, "").replace(/^0+(?=\d)/, "").slice(0, maximoDigitos);
}

export function filtrarEnteroHasta(valor: string, maximo: number, maximoDigitos: number): string {
  let limpio = filtrarEntero(valor, maximoDigitos);
  while (limpio && Number(limpio) > maximo) limpio = limpio.slice(0, -1);
  return limpio;
}

export function errorNombre(valor: string, etiqueta = "el nombre"): string | undefined {
  const limpio = valor.trim();
  if (!limpio) return `Ingresá ${etiqueta}.`;
  if (limpio.length > MAX_NOMBRE) return `Usá hasta ${MAX_NOMBRE} caracteres.`;
  if (!NOMBRE_VALIDO.test(limpio)) {
    return "Usá solo letras, espacios, apóstrofo y guion.";
  }
  return undefined;
}

export function errorNombreOpcional(valor: string, etiqueta = "el nombre"): string | undefined {
  if (!valor.trim()) return undefined;
  return errorNombre(valor, etiqueta);
}

export function errorTituloDireccion(
  valor: string,
  opciones: { obligatorio?: boolean; maximo: number; etiqueta: string },
): string | undefined {
  const limpio = valor.trim();
  if (!limpio) return opciones.obligatorio ? `Ingresá ${opciones.etiqueta}.` : undefined;
  if (limpio.length > opciones.maximo) return `Usá hasta ${opciones.maximo} caracteres.`;
  if (!TITULO_DIRECCION_VALIDO.test(limpio)) {
    return "Usá letras, números, espacios y . , - / ° º.";
  }
  if (!/\p{L}/u.test(limpio)) return "Tiene que incluir al menos una letra.";
  return undefined;
}

export function errorTextoLibre(
  valor: string,
  opciones: { obligatorio?: boolean; maximo: number; etiqueta: string; multilinea?: boolean },
): string | undefined {
  const limpio = valor.trim();
  if (!limpio) return opciones.obligatorio ? `Ingresá ${opciones.etiqueta}.` : undefined;
  if (limpio.length > opciones.maximo) return `Usá hasta ${opciones.maximo} caracteres.`;
  if (TEXTO_PROHIBIDO.test(valor) || EMOJI.test(valor) || CONTROL.test(valor)) {
    return "Usá texto y puntuación común, sin emojis ni < > { } | \\.";
  }
  if (!opciones.multilinea && /[\r\n]/.test(valor)) {
    return "Usá una sola línea.";
  }
  return undefined;
}

export function errorTelefono(valor: string, obligatorio = true): string | undefined {
  const limpio = valor.trim();
  if (!limpio) return obligatorio ? "Ingresá el teléfono." : undefined;
  const digitos = limpiarTelefono(limpio);
  if (digitos.length !== MAX_TELEFONO || digitos.startsWith("0") || digitos.startsWith("15")) {
    return AYUDA_TELEFONO;
  }
  return undefined;
}

export function errorDni(valor: string, obligatorio = true): string | undefined {
  const dni = limpiarDni(valor);
  if (!dni) return obligatorio ? "Ingresá un DNI de 7 u 8 dígitos." : undefined;
  if (!/^\d{7,8}$/.test(dni)) return "Ingresá un DNI de 7 u 8 dígitos.";
  return undefined;
}

export function errorFecha(valor: string, obligatorio = true): string | undefined {
  if (!valor.trim()) return obligatorio ? "Ingresá una fecha." : undefined;
  if (!fechaCortaAISO(valor)) return "Usá el formato DD/MM/AAAA.";
  return undefined;
}

export function errorFinAntesDeInicio(inicio: string, fin: string): string | undefined {
  if (!fin.trim()) return undefined;
  const fechaInicio = fechaCortaAISO(inicio);
  const fechaFin = fechaCortaAISO(fin);
  if (!fechaFin) return "Usá el formato DD/MM/AAAA.";
  if (fechaInicio && fechaFin < fechaInicio) return "La fecha de fin no puede ser anterior al inicio.";
  return undefined;
}

export function errorEnteroEnRango(
  valor: string,
  opciones: { minimo: number; maximo: number; etiqueta: string; obligatorio?: boolean },
): string | undefined {
  const limpio = valor.trim();
  if (!limpio) return opciones.obligatorio ? `Ingresá ${opciones.etiqueta}.` : undefined;
  if (!/^\d+$/.test(limpio)) return `${opciones.etiqueta} tiene que ser un número entero.`;
  const numero = Number(limpio);
  if (numero < opciones.minimo || numero > opciones.maximo) {
    return `Ingresá ${opciones.etiqueta} entre ${opciones.minimo} y ${opciones.maximo}.`;
  }
  return undefined;
}

export function parseSuperficie(valor: string): number | null {
  const compacto = valor.trim().replace(/\s/g, "");
  if (!compacto) return null;
  const enteros = (compacto.split(",")[0] ?? "").replace(/\./g, "");
  const significativos = enteros.replace(/^0+(?=\d)/, "");
  if (significativos.length > MAX_DIGITOS_SUPERFICIE) return null;
  return parseMonto(valor);
}

export function errorSuperficie(valor: string, etiqueta: string): string | undefined {
  if (!valor.trim()) return undefined;
  const numero = parseSuperficie(valor);
  if (numero == null || !(numero > 0)) {
    return `${etiqueta} admite hasta 7 dígitos y 2 decimales, y tiene que ser mayor a 0.`;
  }
  return undefined;
}

export function errorCubiertaMayorQueTotal(total: string, cubierta: string): string | undefined {
  const superficieTotal = parseSuperficie(total);
  const superficieCubierta = parseSuperficie(cubierta);
  if (superficieTotal == null || superficieCubierta == null) return undefined;
  if (superficieCubierta > superficieTotal) {
    return "La superficie cubierta no puede superar la total.";
  }
  return undefined;
}
