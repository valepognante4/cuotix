import { evaluarCaracteristicas } from "./caracteristicas";
import { MAXIMO_CUOTAS } from "./cuotas";
import { fechaCortaAISO, parseEnteroPositivo, parseMonto, parseMontoOCero } from "./format";
import type { Propiedad, TipoInmueble } from "../types/models";
import { esEstadoFichaCompraVenta } from "../types/models";
import {
  errorFecha,
  errorNombreOpcional,
  errorTextoLibre,
  errorTituloDireccion,
  MAX_DIRECCION,
  MAX_NOTAS,
  MAX_TITULO,
} from "./validaciones";

export type CamposFichaPropiedad = {
  titulo: string;
  direccion: string;
  tipoInmueble?: TipoInmueble;
  tipoOperacion?: Propiedad["tipoOperacion"];
  contraparte: string;
  estadoPropiedad: Propiedad["estadoPropiedad"];
  moneda: Propiedad["moneda"];
  precio: string;
  entrega: string;
  esFinanciado: boolean;
  cantidad: string;
  cuotasYaPagadas: string;
  montoCuota: string;
  fecha: string;
  notas: string;
  dormitorios: string;
  banos: string;
  ambientes: string;
  superficieTotal: string;
  superficieCubierta: string;
  cochera: boolean;
};

export type ErroresFichaPropiedad = Partial<Record<keyof CamposFichaPropiedad, string>>;

export function erroresFichaPropiedad(
  form: CamposFichaPropiedad,
  opciones: { exigirObligatorios: boolean; esAlquiler: boolean },
): ErroresFichaPropiedad {
  const errores: ErroresFichaPropiedad = {};
  const errorTitulo = errorTituloDireccion(form.titulo, {
    obligatorio: opciones.exigirObligatorios,
    maximo: MAX_TITULO,
    etiqueta: "un título",
  });
  const errorDireccion = errorTituloDireccion(form.direccion, {
    obligatorio: opciones.exigirObligatorios,
    maximo: MAX_DIRECCION,
    etiqueta: "la dirección",
  });
  const errorNotas = errorTextoLibre(form.notas, {
    maximo: MAX_NOTAS,
    etiqueta: "las notas",
    multilinea: true,
  });
  if (errorTitulo && (opciones.exigirObligatorios || form.titulo.trim())) errores.titulo = errorTitulo;
  if (errorDireccion && (opciones.exigirObligatorios || form.direccion.trim())) errores.direccion = errorDireccion;
  if (errorNotas) errores.notas = errorNotas;
  if (opciones.esAlquiler) return errores;

  const errorContraparte = errorNombreOpcional(
    form.contraparte,
    form.tipoOperacion === "compra" ? "el nombre del vendedor" : "el nombre del comprador",
  );
  if (errorContraparte) errores.contraparte = errorContraparte;
  if (opciones.exigirObligatorios && !esEstadoFichaCompraVenta(form.estadoPropiedad)) {
    errores.estadoPropiedad = "Elegí En financiación, Cancelada o Escrituración pendiente.";
  }
  const precio = parseMonto(form.precio);
  if (form.precio.trim() || opciones.exigirObligatorios) {
    if (precio == null || precio <= 0) {
      errores.precio = "Ingresá un precio mayor a cero, con hasta 12 dígitos y 2 decimales.";
    }
  }
  const entrega = parseMontoOCero(form.entrega);
  if (form.entrega.trim() || opciones.exigirObligatorios) {
    if (entrega == null) errores.entrega = "Ingresá la entrega. Si no hay, dejalo vacío.";
    else if (entrega < 0) errores.entrega = "La entrega no puede ser negativa.";
    else if (precio != null && entrega > precio) errores.entrega = "La entrega no puede superar el precio.";
  }
  if (form.fecha.trim() || opciones.exigirObligatorios) {
    const errorFechaForm = errorFecha(form.fecha, opciones.exigirObligatorios);
    if (errorFechaForm) errores.fecha = errorFechaForm;
  }
  if (form.esFinanciado) {
    if (form.cantidad.trim() || opciones.exigirObligatorios) {
      if (parseEnteroPositivo(form.cantidad, MAXIMO_CUOTAS) == null) {
        errores.cantidad = `Ingresá entre 1 y ${MAXIMO_CUOTAS} cuotas.`;
      }
    }
    if (form.montoCuota.trim() || opciones.exigirObligatorios) {
      const monto = parseMonto(form.montoCuota);
      if (monto == null || monto <= 0) {
        errores.montoCuota = "Ingresá un monto de cuota mayor a cero, con hasta 12 dígitos y 2 decimales.";
      }
    }
    const textoPagadas = form.cuotasYaPagadas.trim();
    if (textoPagadas) {
      const cant = parseEnteroPositivo(form.cantidad, MAXIMO_CUOTAS);
      if (!/^\d+$/.test(textoPagadas)) errores.cuotasYaPagadas = "Ingresá un número entero, o dejalo vacío.";
      else if (cant != null && Number(textoPagadas) >= cant) {
        errores.cuotasYaPagadas = "Tiene que ser menor que la cantidad de cuotas.";
      }
    }
  }
  const caracteristicas = evaluarCaracteristicas({
    tipoInmueble: form.tipoInmueble,
    dormitorios: form.dormitorios,
    banos: form.banos,
    ambientes: form.ambientes,
    superficieTotal: form.superficieTotal,
    superficieCubierta: form.superficieCubierta,
    cochera: form.cochera,
  });
  return { ...errores, ...caracteristicas.errores };
}
