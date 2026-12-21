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
 * Ojo: encadenar desde un día ya recortado (28 feb) “corre” el día; para series
 * con día pactado usá `vencimientoConDiaOriginal` desde el día original.
 */
export function sumarMeses(iso: string, meses: number): string {
  const [anio, mes, dia] = iso.split("-").map(Number);
  const totalMeses = mes - 1 + meses;
  const anioFinal = anio + Math.floor(totalMeses / 12);
  const mesFinal = ((totalMeses % 12) + 12) % 12;
  const ultimoDia = new Date(anioFinal, mesFinal + 1, 0).getDate();
  return dateAISO(new Date(anioFinal, mesFinal, Math.min(dia, ultimoDia)));
}

export function indiceMes(anio: number, mes: number): number {
  return anio * 12 + (mes - 1);
}

export function anioMesDeIndice(indice: number): { anio: number; mes: number } {
  return { anio: Math.floor(indice / 12), mes: (indice % 12) + 1 };
}

export function claveMes(iso: string): string {
  return iso.slice(0, 7);
}

/** YYYY-MM del mes siguiente a `hoy`. */
export function claveMesSiguiente(hoy: string): string {
  if (!esFechaISO(hoy)) return hoy.slice(0, 7);
  const [anio, mes] = hoy.split("-").map(Number);
  const siguiente = anioMesDeIndice(indiceMes(anio, mes) + 1);
  return `${siguiente.anio}-${String(siguiente.mes).padStart(2, "0")}`;
}

/** Agenda corta: mes actual y el siguiente inclusive. */
export function enAgendaCorta(fecha: string, hoy: string): boolean {
  if (!esFechaISO(fecha) || !esFechaISO(hoy)) return false;
  return claveMes(fecha) <= claveMesSiguiente(hoy);
}

/** Aplica el día original al mes; si no existe, usa el último día de ese mes. */
export function vencimientoConDiaOriginal(anio: number, mes: number, diaOriginal: number): string {
  const dia = Math.min(Math.max(1, Math.trunc(diaOriginal)), 31);
  const ultimo = new Date(anio, mes, 0).getDate();
  return dateAISO(new Date(anio, mes - 1, Math.min(dia, ultimo)));
}

export function diaDeFechaISO(iso: string): number {
  if (!esFechaISO(iso)) return 1;
  return Number(iso.slice(8, 10));
}

/** Meses mensuales en [mes de hoy, mes de hoy + ventana), con día original. */
export function fechasMensualesEnVentana(entrada: {
  diaVencimiento: number;
  ancla: string;
  hoy: string;
  mesesVentana?: number;
  pasoMeses?: number;
}): string[] {
  if (!esFechaISO(entrada.ancla) || !esFechaISO(entrada.hoy)) return [];
  const paso = entrada.pasoMeses ?? 1;
  const ventana = entrada.mesesVentana ?? 12;
  const [hy, hm] = entrada.hoy.split("-").map(Number);
  const [ay, am] = entrada.ancla.split("-").map(Number);
  const inicio = indiceMes(hy, hm);
  const fin = inicio + ventana;
  const anclaIdx = indiceMes(ay, am);

  let k = 0;
  if (anclaIdx < inicio) k = Math.ceil((inicio - anclaIdx) / paso);

  const fechas: string[] = [];
  for (; ; k += 1) {
    const idx = anclaIdx + k * paso;
    if (idx >= fin) break;
    if (idx < inicio) continue;
    const { anio, mes } = anioMesDeIndice(idx);
    fechas.push(vencimientoConDiaOriginal(anio, mes, entrada.diaVencimiento));
  }
  return fechas;
}

/** Número de cuota 1-based según meses desde el inicio del contrato. */
export function numeroMesDesdeInicio(fechaInicio: string, fechaVencimiento: string): number {
  if (!esFechaISO(fechaInicio) || !esFechaISO(fechaVencimiento)) return 1;
  const [y0, m0] = fechaInicio.split("-").map(Number);
  const [y1, m1] = fechaVencimiento.split("-").map(Number);
  return indiceMes(y1, m1) - indiceMes(y0, m0) + 1;
}
