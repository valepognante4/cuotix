const FECHA_ISO = /^(\d{4})-(\d{2})-(\d{2})$/;

export function dateAISO(fecha: Date): string {
  const anio = fecha.getFullYear();
  const mes = String(fecha.getMonth() + 1).padStart(2, "0");
  const dia = String(fecha.getDate()).padStart(2, "0");
  return `${anio}-${mes}-${dia}`;
}

export function hoyISO(ahora: Date = new Date()): string {
  return dateAISO(ahora);
}

export function esFechaISO(valor: string): boolean {
  const coincidencia = FECHA_ISO.exec(valor);
  if (!coincidencia) return false;
  const anio = Number(coincidencia[1]);
  const mes = Number(coincidencia[2]);
  const dia = Number(coincidencia[3]);
  const fecha = new Date(anio, mes - 1, dia);
  return (
    fecha.getFullYear() === anio &&
    fecha.getMonth() === mes - 1 &&
    fecha.getDate() === dia
  );
}

export function isoADate(iso: string): Date {
  const [anio, mes, dia] = iso.split("-").map(Number);
  return new Date(anio, mes - 1, dia);
}

/** Diferencia de calendario: positivo si `hasta` es posterior a `desde`. */
export function diasEntre(desde: string, hasta: string): number {
  const milisegundos = isoADate(hasta).getTime() - isoADate(desde).getTime();
  return Math.round(milisegundos / 86_400_000);
}

export function mismoMes(a: string, b: string): boolean {
  return esFechaISO(a) && esFechaISO(b) && a.slice(0, 7) === b.slice(0, 7);
}

export function sumarDias(iso: string, dias: number): string {
  const fecha = isoADate(iso);
  fecha.setDate(fecha.getDate() + dias);
  return dateAISO(fecha);
}

/**
 * Suma meses de calendario y recorta el día si el mes destino es más corto.
 * 2026-01-31 + 1 mes = 2026-02-28.
 */
export function sumarMeses(iso: string, meses: number): string {
  const [anio, mes, dia] = iso.split("-").map(Number);
  const totalMeses = mes - 1 + meses;
  const anioFinal = anio + Math.floor(totalMeses / 12);
  const mesFinal = ((totalMeses % 12) + 12) % 12;
  const ultimoDia = new Date(anioFinal, mesFinal + 1, 0).getDate();
  return dateAISO(new Date(anioFinal, mesFinal, Math.min(dia, ultimoDia)));
}
