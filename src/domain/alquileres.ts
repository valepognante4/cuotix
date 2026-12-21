import type {
  BaseDatos,
  ContratoAlquiler,
  Cuota,
  EstadoAlquiler,
  Persona,
  Propiedad,
} from "../types/models";
import {
  claveMes,
  esFechaISO,
  fechasMensualesEnVentana,
  numeroMesDesdeInicio,
  vencimientoConDiaOriginal,
} from "./fechas";
import { redondearMoneda } from "./format";
import { esPagoDeFicha } from "./cuotas";
import { diferenciaCuotasYaPagadas } from "./planCuotas";

export const MESES_VENTANA_ALQUILER = 12;

export type CondicionesAlquiler = Pick<
  ContratoAlquiler,
  | "montoMensual"
  | "diaVencimiento"
  | "fechaFin"
  | "depositoGarantia"
  | "ajusteCadaMeses"
  | "estadoAlquiler"
  | "frecuenciaAjuste"
  | "tipoAjuste"
  | "porcentajeAjuste"
  | "fechaUltimoAjuste"
  | "fechaProximoAjuste"
>;

export type EntradaFicha = {
  id?: string;
  propiedad: Omit<Propiedad, "id">;
  persona?: Omit<Persona, "id">;
  alquiler?: CondicionesAlquiler;
  conservarCompra?: boolean;
};

export class ErrorFicha extends Error {}

export function alquilerDe(datos: BaseDatos, propiedad?: Propiedad): ContratoAlquiler | undefined {
  if (!propiedad) return undefined;
  return datos.contratos.find(
    (c): c is ContratoAlquiler =>
      c.tipo === "alquiler" &&
      c.propiedadId === propiedad.id &&
      (!propiedad.contratoAlquilerId || c.id === propiedad.contratoAlquilerId),
  );
}

export function estadoAlquilerDe(contrato: Pick<ContratoAlquiler, "estadoAlquiler">): EstadoAlquiler {
  return contrato.estadoAlquiler ?? "activo";
}

function cuotaDeMes(
  contratoId: string,
  fechaInicio: string,
  fechaVencimiento: string,
  montoMensual: number,
): Cuota {
  const numero = numeroMesDesdeInicio(fechaInicio, fechaVencimiento);
  return {
    id: `${contratoId}:${numero}`,
    contratoId,
    numero,
    fechaVencimiento,
    monto: montoMensual,
  };
}

/** Cada mes parte del día pactado, no del día recortado en febrero. */
export function calendarioAlquiler(
  alquiler: Pick<ContratoAlquiler, "id" | "fechaInicio" | "fechaFin" | "diaVencimiento" | "montoMensual">,
  hoy: string,
): Cuota[] {
  const { id, fechaInicio, fechaFin, diaVencimiento, montoMensual } = alquiler;
  if (
    !esFechaISO(fechaInicio) ||
    (fechaFin && !esFechaISO(fechaFin)) ||
    !Number.isInteger(diaVencimiento) ||
    diaVencimiento < 1 ||
    diaVencimiento > 31 ||
    !Number.isFinite(montoMensual) ||
    montoMensual <= 0
  ) {
    return [];
  }

  let fechas: string[];
  if (fechaFin) {
    const [yi, mi] = fechaInicio.split("-").map(Number);
    const [yf, mf] = fechaFin.split("-").map(Number);
    const desde = yi * 12 + (mi - 1);
    const hasta = yf * 12 + (mf - 1);
    fechas = [];
    for (let idx = desde; idx <= hasta; idx++) {
      const anio = Math.floor(idx / 12);
      const mes = (idx % 12) + 1;
      const fecha = vencimientoConDiaOriginal(anio, mes, diaVencimiento);
      if (fecha >= fechaInicio && fecha <= fechaFin) fechas.push(fecha);
    }
  } else {
    // Ventana móvil: solo desde el mes actual (o el inicio si es futuro). No inventa meses pasados.
    fechas = fechasMensualesEnVentana({
      diaVencimiento,
      ancla: fechaInicio,
      hoy,
      mesesVentana: MESES_VENTANA_ALQUILER,
      pasoMeses: 1,
    }).filter((fecha) => fecha >= fechaInicio);
  }

  return fechas.map((fecha) => cuotaDeMes(id, fechaInicio, fecha, montoMensual));
}

function totales(cuotas: Cuota[]) {
  return {
    cantidadCuotas: cuotas.length,
    montoTotal: redondearMoneda(cuotas.reduce((total, cuota) => total + cuota.monto, 0)),
  };
}

/** Extiende el horizonte sin reemplazar cuotas históricas, sus importes ni sus IDs. */
export function renovarAlquileres(datos: BaseDatos, hoy: string): BaseDatos {
  const nuevas: Cuota[] = [];
  const contratos = datos.contratos.map((contrato) => {
    if (contrato.tipo !== "alquiler" || contrato.fechaFin) return contrato;
    if (estadoAlquilerDe(contrato) !== "activo") return contrato;
    const actuales = datos.cuotas.filter((cuota) => cuota.contratoId === contrato.id);
    const futuras = actuales.filter((cuota) => cuota.fechaVencimiento >= hoy);
    if (futuras.length >= MESES_VENTANA_ALQUILER) return contrato;
    const meses = new Set(actuales.map((cuota) => claveMes(cuota.fechaVencimiento)));
    const faltantes = calendarioAlquiler(contrato, hoy).filter(
      (cuota) => !meses.has(claveMes(cuota.fechaVencimiento)),
    );
    if (!faltantes.length) return contrato;
    nuevas.push(...faltantes);
    return { ...contrato, ...totales([...actuales, ...faltantes]) };
  });
  return nuevas.length ? { ...datos, contratos, cuotas: [...datos.cuotas, ...nuevas] } : datos;
}

export function cambiarEstadoAlquiler(
  datos: BaseDatos,
  contratoId: string,
  estadoAlquiler: EstadoAlquiler,
): BaseDatos {
  return {
    ...datos,
    contratos: datos.contratos.map((contrato) =>
      contrato.id === contratoId && contrato.tipo === "alquiler"
        ? { ...contrato, estadoAlquiler }
        : contrato,
    ),
  };
}

/** Una sola escritura para ficha, persona, contrato, cuotas y referencias de pagos. */
export function aplicarFicha(datos: BaseDatos, entrada: EntradaFicha, hoy: string, nuevoId: () => string): BaseDatos {
  const id = entrada.id ?? nuevoId();
  const anterior = datos.propiedades.find((p) => p.id === id);
  if (entrada.id && !anterior) throw new ErrorFicha("No encontramos la propiedad a editar.");
  const propiedad: Propiedad = { ...entrada.propiedad, id };
  const esAlquiler = propiedad.tipoOperacion === "alquiler";
  const enParalelo = esAlquiler && entrada.conservarCompra && anterior?.tipoOperacion === "compra";
  const contratoPrevio = esAlquiler || anterior?.tipoOperacion === "alquiler" ? alquilerDe(datos, anterior) : undefined;
  const cuotasPrevias = datos.cuotas.filter((c) => c.contratoId === contratoPrevio?.id);
  const idsPrevios = new Set(cuotasPrevias.map((c) => c.id));
  const mismaOperacion = anterior?.tipoOperacion === propiedad.tipoOperacion;
  const personaPrevia = esAlquiler ? contratoPrevio?.personaId : mismaOperacion ? anterior?.contraparteId : undefined;
  let personas = datos.personas;
  let personaId: string | undefined;
  if (entrada.persona) {
    const compartida =
      datos.contratos.some((c) => c.personaId === personaPrevia && c.id !== contratoPrevio?.id) ||
      datos.propiedades.some((p) => p.id !== id && p.contraparteId === personaPrevia);
    const previa = personas.find((p) => p.id === personaPrevia);
    personaId = previa && !compartida ? previa.id : nuevoId();
    const persona = { ...previa, ...entrada.persona, id: personaId };
    personas = [...personas.filter((p) => p.id !== personaId), persona];
  }

  const contratos = datos.contratos.filter((c) => c.id !== contratoPrevio?.id);
  let cuotas = datos.cuotas.filter((c) => !idsPrevios.has(c.id));
  let pagos = datos.pagos;
  if (esAlquiler) {
    if (!personaId || !entrada.alquiler) throw new ErrorFicha("Completá el inquilino y las condiciones del alquiler.");
    const fechaUltimoAjuste = entrada.alquiler.fechaUltimoAjuste ?? propiedad.fechaInicio;
    const base = {
      ...entrada.alquiler,
      id: contratoPrevio?.id ?? nuevoId(),
      propiedadId: id,
      personaId,
      moneda: propiedad.moneda,
      fechaInicio: propiedad.fechaInicio,
      estadoAlquiler: entrada.alquiler.estadoAlquiler ?? contratoPrevio?.estadoAlquiler ?? "activo",
      frecuenciaAjuste: entrada.alquiler.frecuenciaAjuste ?? 0,
      fechaUltimoAjuste,
    };
    const previasPorMes = new Map(cuotasPrevias.map((c) => [claveMes(c.fechaVencimiento), c]));
    const abonadas = new Set(pagos.map((p) => p.cuotaId));
    // Conserva cuotas históricas fuera de la ventana (cobradas o vencidas) y completa la ventana.
    const conservadas = cuotasPrevias.filter((c) => claveMes(c.fechaVencimiento) < hoy.slice(0, 7));
    const calendarioVentana = calendarioAlquiler(base, hoy).map((cuota) => {
      const previa = previasPorMes.get(claveMes(cuota.fechaVencimiento));
      if (!previa) return cuota;
      return { ...cuota, id: previa.id, monto: abonadas.has(previa.id) ? previa.monto : cuota.monto };
    });
    const porMes = new Map<string, Cuota>();
    for (const c of conservadas) porMes.set(claveMes(c.fechaVencimiento), c);
    for (const c of calendarioVentana) porMes.set(claveMes(c.fechaVencimiento), c);
    const calendario = [...porMes.values()].sort((a, b) => a.fechaVencimiento.localeCompare(b.fechaVencimiento));
    if (!calendario.length) throw new ErrorFicha("No hay vencimientos entre las fechas indicadas.");
    propiedad.esFinanciado = false;
    delete propiedad.contraparteId;
    propiedad.contratoAlquilerId = base.id;
    contratos.push({ ...base, tipo: "alquiler", ...totales(calendario) });
    cuotas = [...cuotas, ...calendario];
    pagos = pagos.map((pago) => {
      if (pago.propiedadId !== id || pago.tipo !== "cuota") return pago;
      if (enParalelo && esPagoDeFicha(pago)) return pago;
      if (pago.cuotaId && !idsPrevios.has(pago.cuotaId)) return pago;
      const previa = pago.cuotaId ? cuotasPrevias.find((c) => c.id === pago.cuotaId) : undefined;
      const mes = previa ? claveMes(previa.fechaVencimiento) : undefined;
      const destino = mes
        ? calendario.find((c) => claveMes(c.fechaVencimiento) === mes)
        : previa
          ? calendario.find((c) => c.numero === previa.numero)
          : pago.numeroCuota
            ? calendario.find((c) => c.numero === pago.numeroCuota)
            : undefined;
      if (!destino) throw new ErrorFicha("El nuevo calendario dejaría pagos sin cuota. Revisá las fechas.");
      return { ...pago, numeroCuota: destino.numero, cuotaId: destino.id };
    });
  } else {
    delete propiedad.contratoAlquilerId;
    propiedad.contraparteId = personaId;
    if (contratoPrevio) {
      pagos = pagos.map((pago) => {
        if (!pago.cuotaId || !idsPrevios.has(pago.cuotaId)) return pago;
        const numero = cuotasPrevias.find((c) => c.id === pago.cuotaId)?.numero;
        if (!numero || !propiedad.esFinanciado || numero > (propiedad.cantidadCuotas ?? 0)) {
          throw new ErrorFicha("El plan debe incluir las cuotas que ya tienen pagos.");
        }
        return { ...pago, cuotaId: undefined, numeroCuota: numero };
      });
    }
    const ajuste = diferenciaCuotasYaPagadas({
      propiedadId: id,
      montoCuota: propiedad.montoCuota ?? 0,
      pagadas: propiedad.cuotasAdelantadas ?? 0,
      pagos,
      fechaPago: hoy,
    });
    const quitar = new Set(ajuste.quitarIds);
    pagos = [
      ...ajuste.agregar.map((pago) => ({ ...pago, id: nuevoId() })),
      ...pagos.filter((pago) => !quitar.has(pago.id) || !!contratoPrevio),
    ];
  }
  const cambiaMonedaFicha = !enParalelo && anterior && anterior.moneda !== propiedad.moneda;
  const cambiaMonedaContrato = contratoPrevio && contratoPrevio.moneda !== propiedad.moneda;
  if (
    (cambiaMonedaFicha &&
      (esAlquiler || contratoPrevio) &&
      (datos.impuestos.some((i) => i.propiedadId === id) ||
        datos.pagos.some((p) => p.propiedadId === id && esPagoDeFicha(p)))) ||
    (cambiaMonedaContrato && datos.pagos.some((p) => p.cuotaId && idsPrevios.has(p.cuotaId)))
  ) {
    throw new ErrorFicha("No se puede cambiar la moneda con pagos o impuestos registrados.");
  }
  const ficha =
    enParalelo && anterior
      ? {
          ...anterior,
          titulo: propiedad.titulo,
          direccion: propiedad.direccion,
          foto: propiedad.foto,
          notas: propiedad.notas,
          tipoInmueble: propiedad.tipoInmueble,
          estadoPropiedad: propiedad.estadoPropiedad,
        }
      : propiedad;
  const propiedades = anterior
    ? datos.propiedades.map((p) => (p.id === id ? ficha : p))
    : [ficha, ...datos.propiedades];
  return { ...datos, propiedades, personas, contratos, cuotas, pagos };
}
