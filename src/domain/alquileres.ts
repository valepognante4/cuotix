import type { BaseDatos, ContratoAlquiler, Cuota, Persona, Propiedad } from "../types/models";
import { dateAISO, esFechaISO, isoADate } from "./fechas";
import { redondearMoneda } from "./format";
import { esPagoDeFicha } from "./cuotas";
import { diferenciaCuotasYaPagadas } from "./planCuotas";

export type CondicionesAlquiler = Pick<ContratoAlquiler,
  "montoMensual" | "diaVencimiento" | "fechaFin" | "depositoGarantia" | "ajusteCadaMeses"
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
  return datos.contratos.find((c): c is ContratoAlquiler =>
    c.tipo === "alquiler" && c.propiedadId === propiedad.id &&
    (!propiedad.contratoAlquilerId || c.id === propiedad.contratoAlquilerId));
}

/** Cada mes parte del día pactado, no del día recortado en febrero. */
export function calendarioAlquiler(
  alquiler: Pick<ContratoAlquiler, "id" | "fechaInicio" | "fechaFin" | "diaVencimiento" | "montoMensual">,
  hoy: string,
): Cuota[] {
  const { id, fechaInicio, fechaFin, diaVencimiento, montoMensual } = alquiler;
  if (!esFechaISO(fechaInicio) || (fechaFin && !esFechaISO(fechaFin)) ||
      !Number.isInteger(diaVencimiento) || diaVencimiento < 1 || diaVencimiento > 31 ||
      !Number.isFinite(montoMensual) || montoMensual <= 0) return [];
  const inicio = isoADate(fechaInicio);
  const cuotas: Cuota[] = [];
  let proximas = 0;
  for (let i = 0; ; i++) {
    const ultimo = new Date(inicio.getFullYear(), inicio.getMonth() + i + 1, 0);
    if (ultimo.getFullYear() > 9999) break;
    ultimo.setDate(Math.min(diaVencimiento, ultimo.getDate()));
    const fechaVencimiento = dateAISO(ultimo);
    if (fechaFin && fechaVencimiento > fechaFin) break;
    if (fechaVencimiento < fechaInicio) continue;
    const numero = cuotas.length + 1;
    cuotas.push({ id: `${id}:${numero}`, contratoId: id, numero, fechaVencimiento, monto: montoMensual });
    if (!fechaFin && fechaVencimiento >= hoy && ++proximas === 12) break;
  }
  return cuotas;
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
    const actuales = datos.cuotas.filter((cuota) => cuota.contratoId === contrato.id);
    if (actuales.filter((cuota) => cuota.fechaVencimiento >= hoy).length >= 12) return contrato;
    const numeros = new Set(actuales.map((cuota) => cuota.numero));
    const faltantes = calendarioAlquiler(contrato, hoy).filter((cuota) => !numeros.has(cuota.numero));
    if (!faltantes.length) return contrato;
    nuevas.push(...faltantes);
    return { ...contrato, ...totales([...actuales, ...faltantes]) };
  });
  return nuevas.length ? { ...datos, contratos, cuotas: [...datos.cuotas, ...nuevas] } : datos;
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
    const compartida = datos.contratos.some((c) => c.personaId === personaPrevia && c.id !== contratoPrevio?.id)
      || datos.propiedades.some((p) => p.id !== id && p.contraparteId === personaPrevia);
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
    const base = {
      ...entrada.alquiler, id: contratoPrevio?.id ?? nuevoId(), propiedadId: id, personaId,
      moneda: propiedad.moneda, fechaInicio: propiedad.fechaInicio,
    };
    const previas = new Map(cuotasPrevias.map((c) => [c.numero, c]));
    const abonadas = new Set(pagos.map((p) => p.cuotaId));
    const calendario = calendarioAlquiler(base, hoy).map((cuota) => {
      const previa = previas.get(cuota.numero);
      if (!previa) return cuota;
      return { ...cuota, id: previa.id, monto: abonadas.has(previa.id) ? previa.monto : cuota.monto };
    });
    if (!calendario.length) throw new ErrorFicha("No hay vencimientos entre las fechas indicadas.");
    propiedad.esFinanciado = false;
    delete propiedad.contraparteId;
    propiedad.contratoAlquilerId = base.id;
    contratos.push({ ...base, tipo: "alquiler", ...totales(calendario) });
    cuotas = [...cuotas, ...calendario];
    // La corrección de una compra mal cargada conserva cada pago (incluso parcial) por número.
    pagos = pagos.map((pago) => {
      if (pago.propiedadId !== id || pago.tipo !== "cuota") return pago;
      if (enParalelo && esPagoDeFicha(pago)) return pago;
      if (pago.cuotaId && !idsPrevios.has(pago.cuotaId)) return pago;
      const numero = pago.cuotaId ? cuotasPrevias.find((c) => c.id === pago.cuotaId)?.numero : pago.numeroCuota;
      const destino = numero && calendario[numero - 1];
      if (!destino) throw new ErrorFicha("El nuevo calendario dejaría pagos sin cuota. Revisá las fechas.");
      return { ...pago, numeroCuota: numero, cuotaId: destino.id };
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
      propiedadId: id, montoCuota: propiedad.montoCuota ?? 0, pagadas: propiedad.cuotasAdelantadas ?? 0,
      pagos, fechaPago: hoy,
    });
    const quitar = new Set(ajuste.quitarIds);
    pagos = [
      ...ajuste.agregar.map((pago) => ({ ...pago, id: nuevoId() })),
      ...pagos.filter((pago) => !quitar.has(pago.id) || !!contratoPrevio),
    ];
  }
  const cambiaMonedaFicha = !enParalelo && anterior && anterior.moneda !== propiedad.moneda;
  const cambiaMonedaContrato = contratoPrevio && contratoPrevio.moneda !== propiedad.moneda;
  if ((cambiaMonedaFicha && (esAlquiler || contratoPrevio) &&
       (datos.impuestos.some((i) => i.propiedadId === id) ||
        datos.pagos.some((p) => p.propiedadId === id && esPagoDeFicha(p)))) ||
      (cambiaMonedaContrato && datos.pagos.some((p) => p.cuotaId && idsPrevios.has(p.cuotaId)))) {
    throw new ErrorFicha("No se puede cambiar la moneda con pagos o impuestos registrados.");
  }
  const ficha = enParalelo && anterior ? {
    ...anterior,
    titulo: propiedad.titulo,
    direccion: propiedad.direccion,
    foto: propiedad.foto,
    notas: propiedad.notas,
    tipoInmueble: propiedad.tipoInmueble,
    estadoPropiedad: propiedad.estadoPropiedad,
  } : propiedad;
  const propiedades = anterior
    ? datos.propiedades.map((p) => p.id === id ? ficha : p)
    : [ficha, ...datos.propiedades];
  return { ...datos, propiedades, personas, contratos, cuotas, pagos };
}
