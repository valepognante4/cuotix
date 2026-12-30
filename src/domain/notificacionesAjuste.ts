import type { BaseDatos, ContratoAlquiler } from "../types/models";
import { proximaFechaAjuste } from "./ajusteAlquiler";
import { esFechaISO, isoADate, sumarDias } from "./fechas";

export const PREFIJO_NOTIF_AJUSTE = "ajuste:";
export const ID_NOTIF_PRUEBA = "ajuste:prueba";
export const HORA_AVISO_AJUSTE = 9;
export const DIAS_AVISO_PREVIO = 7;

export type TipoAvisoAjuste = "antes" | "dia";

export type AvisoAjusteProgramado = {
  identificador: string;
  contratoId: string;
  propiedadId: string;
  fechaAjuste: string;
  tipo: TipoAvisoAjuste;
  cuando: Date;
  titulo: string;
  cuerpo: string;
};

export function identificadorAvisoAjuste(contratoId: string, tipo: TipoAvisoAjuste): string {
  return `${PREFIJO_NOTIF_AJUSTE}${contratoId}:${tipo}`;
}

/** Texto genérico: sin montos, nombres ni datos de la ficha. */
export function textoAvisoAjuste(tipo: TipoAvisoAjuste): { titulo: string; cuerpo: string } {
  if (tipo === "antes") {
    return {
      titulo: "📅 Ajuste en 7 días",
      cuerpo: "Un alquiler se actualiza la semana que viene. Tocá para revisarlo.",
    };
  }
  return {
    titulo: "🔔 Hoy toca ajustar un alquiler",
    cuerpo: "Revisá el nuevo monto y confirmalo.",
  };
}

export function fechaALasNueve(iso: string): Date | null {
  if (!esFechaISO(iso)) return null;
  const fecha = isoADate(iso);
  fecha.setHours(HORA_AVISO_AJUSTE, 0, 0, 0);
  return fecha;
}

function fechaProximoDe(contrato: ContratoAlquiler): string | null {
  const frecuencia = contrato.frecuenciaAjuste ?? 0;
  if (!(frecuencia > 0)) return null;
  if ((contrato.estadoAlquiler ?? "activo") !== "activo") return null;
  const fechaUltimo = contrato.fechaUltimoAjuste ?? contrato.fechaInicio;
  const fechaAjuste =
    contrato.fechaProximoAjuste ??
    proximaFechaAjuste(fechaUltimo, frecuencia, contrato.diaVencimiento);
  if (!fechaAjuste || !esFechaISO(fechaAjuste)) return null;
  return fechaAjuste;
}

/** Avisos futuros: 7 días antes y el día del ajuste, ambos a las 9:00. */
export function avisosAjusteAProgramar(datos: BaseDatos, ahora: Date = new Date()): AvisoAjusteProgramado[] {
  const avisos: AvisoAjusteProgramado[] = [];
  for (const contrato of datos.contratos) {
    if (contrato.tipo !== "alquiler") continue;
    const fechaAjuste = fechaProximoDe(contrato);
    if (!fechaAjuste) continue;
    const candidatos: Array<{ tipo: TipoAvisoAjuste; fecha: string }> = [
      { tipo: "antes", fecha: sumarDias(fechaAjuste, -DIAS_AVISO_PREVIO) },
      { tipo: "dia", fecha: fechaAjuste },
    ];
    for (const candidato of candidatos) {
      const cuando = fechaALasNueve(candidato.fecha);
      if (!cuando || cuando.getTime() <= ahora.getTime()) continue;
      const texto = textoAvisoAjuste(candidato.tipo);
      avisos.push({
        identificador: identificadorAvisoAjuste(contrato.id, candidato.tipo),
        contratoId: contrato.id,
        propiedadId: contrato.propiedadId,
        fechaAjuste,
        tipo: candidato.tipo,
        cuando,
        titulo: texto.titulo,
        cuerpo: texto.cuerpo,
      });
    }
  }
  return avisos.sort(
    (a, b) => a.cuando.getTime() - b.cuando.getTime() || a.identificador.localeCompare(b.identificador),
  );
}

export function esIdentificadorAvisoAjuste(identificador: string): boolean {
  return identificador.startsWith(PREFIJO_NOTIF_AJUSTE) && identificador !== ID_NOTIF_PRUEBA;
}
