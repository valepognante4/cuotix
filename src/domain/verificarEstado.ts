import { evaluarCartera, proximosVencimientos, resumenDelMes } from "./estadoCuenta";
import { sumarMeses } from "./fechas";
import { NOTA_CUOTA_YA_PAGADA, diferenciaCuotasYaPagadas } from "./planCuotas";
import { migrarDatos } from "../storage/migraciones";
import type { BaseDatosV1, Pago, Propiedad } from "../types/models";

function falla(mensaje: string): never {
  throw new Error(mensaje);
}

function assert(condicion: unknown, mensaje: string): void {
  if (!condicion) falla(mensaje);
}

function propiedadBase(parcial: Partial<Propiedad> = {}): Propiedad {
  return {
    id: "p1",
    titulo: "Casa Munro",
    direccion: "Av. Siempre Viva 123",
    tipoOperacion: "compra",
    estadoPropiedad: "en_financiacion",
    moneda: "ARS",
    precioTotal: 1_300_000,
    entregaInicial: 100_000,
    esFinanciado: true,
    cantidadCuotas: 12,
    montoCuota: 100_000,
    fechaInicio: "2026-01-31",
    notas: "",
    ...parcial,
  };
}

function cartera(datos: BaseDatosV1, hoy: string) {
  return evaluarCartera(migrarDatos(datos), hoy);
}

export function verificarEstadoCuenta(): void {
assert(sumarMeses("2026-01-31", 0) === "2026-01-31", "la cuota 1 conserva la fecha de inicio");
assert(sumarMeses("2026-01-31", 1) === "2026-02-28", "enero 31 más un mes cae el 28 de febrero");
assert(sumarMeses("2026-01-31", 2) === "2026-03-31", "enero 31 más dos meses vuelve al 31");
assert(sumarMeses("2026-01-31", 12) === "2027-01-31", "doce meses conservan el día");

const hoy = "2026-03-10";
const propiedad = propiedadBase();

const sinPagos = cartera({ propiedades: [propiedad], impuestos: [], pagos: [] }, hoy);
const resumen = sinPagos.porId.p1;
assert(resumen.cuotas[0]?.fechaVencimiento === "2026-01-31", "primera cuota en fecha de inicio");
assert(resumen.cuotas[1]?.fechaVencimiento === "2026-02-28", "segunda cuota en febrero");
assert(resumen.estado === "atrasado", "cuotas de enero y febrero vencidas dejan la cuenta atrasada");
assert(resumen.atrasados.length === 2, "hay dos cuotas vencidas");
assert(
  resumen.futuros.some((item) => item.numeroCuota === 3),
  "la cuota del 31 de marzo queda fuera de los 7 días",
);
assert(resumen.saldoCuotas === 1_200_000, "sin pagos el saldo es el plan completo");

const alDia = cartera(
  {
    propiedades: [propiedad],
    impuestos: [],
    pagos: [1, 2].map((numero) => ({
      id: `pago-${numero}`,
      propiedadId: "p1",
      tipo: "cuota" as const,
      numeroCuota: numero,
      monto: 100_000,
      fechaPago: "2026-03-01",
      medioPago: "Transferencia",
      nota: "",
    })),
  },
  hoy,
);
assert(alDia.porId.p1.estado === "al_dia", "pagar lo vencido deja la cuenta al día si lo demás es más adelante");
assert(alDia.porId.p1.cuotasPagadas === 2, "cuenta dos cuotas pagas");
assert(alDia.porId.p1.saldoCuotas === 1_000_000, "el saldo descuenta los pagos");
assert(alDia.general.estado === "al_dia", "el resumen general acompaña a la única propiedad");

const parcial = cartera(
  {
    propiedades: [propiedad],
    impuestos: [],
    pagos: [
      {
        id: "parcial",
        propiedadId: "p1",
        tipo: "cuota",
        numeroCuota: 1,
        monto: 40_000,
        fechaPago: "2026-02-01",
        medioPago: "Efectivo",
        nota: "",
      },
    ],
  },
  hoy,
);
assert(parcial.porId.p1.cuotas[0]?.pagada === false, "un pago parcial no cierra la cuota");
assert(parcial.porId.p1.atrasados[0]?.monto === 60_000, "la obligación muestra el pendiente");

const impuestoVencido = cartera(
  {
    propiedades: [propiedadBase({ esFinanciado: false, cantidadCuotas: undefined, montoCuota: undefined })],
    impuestos: [
      {
        id: "imp-1",
        propiedadId: "p1",
        concepto: "Municipal",
        monto: 25_000,
        moneda: "ARS",
        frecuencia: "unica",
        fechaVencimiento: "2026-03-03",
        pagado: false,
      },
    ],
    pagos: [],
  },
  hoy,
);
assert(impuestoVencido.porId.p1.estado === "atrasado", "un impuesto vencido deja la cuenta atrasada");

const impuestoPago = cartera(
  {
    propiedades: [propiedadBase({ esFinanciado: false, cantidadCuotas: undefined, montoCuota: undefined })],
    impuestos: [
      {
        id: "imp-1",
        propiedadId: "p1",
        concepto: "Municipal",
        monto: 25_000,
        moneda: "ARS",
        frecuencia: "unica",
        fechaVencimiento: "2026-03-03",
        pagado: true,
      },
    ],
    pagos: [],
  },
  hoy,
);
assert(impuestoPago.porId.p1.estado === "al_dia", "un impuesto marcado como pago no atrasa la cuenta");

const ventana = cartera(
  {
    propiedades: [propiedadBase({ esFinanciado: false, cantidadCuotas: undefined, montoCuota: undefined })],
    impuestos: [
      {
        id: "imp-7",
        propiedadId: "p1",
        concepto: "Expensas",
        monto: 10_000,
        moneda: "ARS",
        frecuencia: "unica",
        fechaVencimiento: "2026-03-17",
        pagado: false,
      },
    ],
    pagos: [],
  },
  hoy,
);
assert(ventana.porId.p1.estado === "por_vencer", "un vencimiento dentro de 7 días está por vencer");

const fueraDeVentana = cartera(
  {
    propiedades: [propiedadBase({ esFinanciado: false, cantidadCuotas: undefined, montoCuota: undefined })],
    impuestos: [
      {
        id: "imp-8",
        propiedadId: "p1",
        concepto: "Expensas",
        monto: 10_000,
        moneda: "ARS",
        frecuencia: "unica",
        fechaVencimiento: "2026-03-18",
        pagado: false,
      },
    ],
    pagos: [],
  },
  hoy,
);
assert(fueraDeVentana.porId.p1.estado === "al_dia", "el octavo día queda fuera de por vencer");
assert(fueraDeVentana.general.masAdelante.length === 1, "igual aparece como próximo más adelante");

const prioridad = cartera(
  {
    propiedades: [
      propiedad,
      propiedadBase({
        id: "p2",
        titulo: "Lote USD",
        moneda: "USD",
        esFinanciado: false,
        cantidadCuotas: undefined,
        montoCuota: undefined,
        precioTotal: 50_000,
        entregaInicial: 50_000,
      }),
    ],
    impuestos: [
      {
        id: "imp-usd",
        propiedadId: "p2",
        concepto: "Inmobiliario / Rentas",
        monto: 400,
        moneda: "USD",
        frecuencia: "unica",
        fechaVencimiento: "2026-03-12",
        pagado: false,
      },
    ],
    pagos: [],
  },
  hoy,
);
assert(prioridad.general.estado === "atrasado", "un atraso pesa más que un vencimiento próximo");
assert(prioridad.general.saldoPorMoneda.ARS === 1_200_000, "el saldo en pesos suma las cuotas");
assert(prioridad.general.saldoPorMoneda.USD === 400, "el saldo en dólares queda separado");
assert(
  prioridad.porId.p2.atrasados.length === 0 && prioridad.porId.p1.atrasados.length > 0,
  "los pagos y vencimientos no se mezclan entre propiedades",
);

const venceHoy = cartera(
  {
    propiedades: [propiedadBase({ esFinanciado: false, cantidadCuotas: undefined, montoCuota: undefined })],
    impuestos: [
      {
        id: "imp-hoy",
        propiedadId: "p1",
        concepto: "Municipal",
        monto: 1_000,
        moneda: "ARS",
        frecuencia: "unica",
        fechaVencimiento: hoy,
        pagado: false,
      },
    ],
    pagos: [],
  },
  hoy,
);
assert(venceHoy.porId.p1.estado === "por_vencer", "un vencimiento de hoy todavía no está atrasado");

const vacia = cartera({ propiedades: [], impuestos: [], pagos: [] }, hoy);
assert(vacia.general.estado === "al_dia", "sin propiedades la cartera está al día");

const ancla = "2026-05-10";
const adelantada = propiedadBase({
  fechaInicio: ancla,
  cantidadCuotas: 12,
  montoCuota: 100_000,
  cuotasAdelantadas: 4,
});
const pagosAdelantados: Pago[] = [1, 2, 3, 4].map((numero) => ({
  id: `adelantada-${numero}`,
  propiedadId: "p1",
  tipo: "cuota",
  numeroCuota: numero,
  monto: 100_000,
  fechaPago: "2026-05-01",
  medioPago: "Otro",
  nota: NOTA_CUOTA_YA_PAGADA,
}));
const planAdelantado = cartera({ propiedades: [adelantada], impuestos: [], pagos: pagosAdelantados }, "2026-05-01");
const cuotasAdelantadas = planAdelantado.porId.p1.cuotas;
assert(cuotasAdelantadas[4]?.fechaVencimiento === ancla, "la cuota 5 vence en la fecha del próximo vencimiento");
assert(
  cuotasAdelantadas[5]?.fechaVencimiento === sumarMeses(ancla, 1),
  "la cuota 6 suma un mes desde el próximo vencimiento",
);
assert(
  cuotasAdelantadas[11]?.fechaVencimiento === sumarMeses(ancla, 7),
  "la cuota 12 sigue el mes a mes desde la cuota 5",
);
assert(cuotasAdelantadas[0]?.fechaVencimiento === sumarMeses(ancla, -4), "las cuotas ya pagadas se fechan hacia atrás");
assert(cuotasAdelantadas.slice(0, 4).every((cuota) => cuota.pagada), "las primeras 4 quedan pagas");
assert(cuotasAdelantadas[4]?.pagada === false, "la cuota 5 sigue pendiente");
assert(planAdelantado.porId.p1.saldoCuotas === 800_000, "el saldo descuenta solo las cuotas ya pagadas");
assert(planAdelantado.porId.p1.estado === "al_dia", "las cuotas ya pagadas no dejan la cuenta atrasada");
assert(planAdelantado.general.saldoPorMoneda.ARS === 800_000, "el saldo general usa el mismo descuento");

const anclaFinDeMes = propiedadBase({
  id: "fin-de-mes",
  fechaInicio: "2026-03-31",
  cuotasAdelantadas: 4,
});
const finDeMes = cartera(
  {
    propiedades: [anclaFinDeMes],
    impuestos: [],
    pagos: [1, 2, 3, 4].map((numero) => ({
      id: `fin-${numero}`,
      propiedadId: "fin-de-mes",
      tipo: "cuota" as const,
      numeroCuota: numero,
      monto: 100_000,
      fechaPago: "2026-03-01",
      medioPago: "Otro",
      nota: NOTA_CUOTA_YA_PAGADA,
    })),
  },
  "2026-03-01",
);
assert(
  finDeMes.porId["fin-de-mes"].cuotas[4]?.fechaVencimiento === "2026-03-31",
  "un vencimiento en día 31 no se corre aunque las pagadas pasen por febrero",
);

const sinMarcar = cartera({ propiedades: [adelantada], impuestos: [], pagos: [] }, "2026-05-01");
assert(sinMarcar.porId.p1.cuotas[4]?.fechaVencimiento === ancla, "el calendario no depende de los pagos");
assert(sinMarcar.porId.p1.saldoCuotas === 1_200_000, "sin pagos el saldo sigue siendo el plan completo");

const diffInicial = diferenciaCuotasYaPagadas({
  propiedadId: "p1",
  montoCuota: 100_000,
  pagadas: 4,
  pagos: [],
  fechaPago: "2026-05-01",
});
assert(diffInicial.agregar.length === 4, "genera un pago por cada cuota ya pagada");
assert(diffInicial.agregar[3]?.numeroCuota === 4 && diffInicial.agregar[3]?.monto === 100_000, "la cuota 4 se cubre entera");
assert(diffInicial.quitarIds.length === 0, "al crear no hay pagos para borrar");

const pagosSinteticos: Pago[] = diffInicial.agregar.map((pago, indice) => ({ ...pago, id: `s${indice}` }));
const diffIgual = diferenciaCuotasYaPagadas({
  propiedadId: "p1",
  montoCuota: 100_000,
  pagadas: 4,
  pagos: pagosSinteticos,
  fechaPago: "2026-05-01",
});
assert(diffIgual.agregar.length === 0 && diffIgual.quitarIds.length === 0, "guardar de nuevo no duplica ni borra pagos");

const diffMenos = diferenciaCuotasYaPagadas({
  propiedadId: "p1",
  montoCuota: 100_000,
  pagadas: 2,
  pagos: [
    ...pagosSinteticos,
    {
      id: "manual",
      propiedadId: "p1",
      tipo: "cuota",
      numeroCuota: 3,
      monto: 100_000,
      fechaPago: "2026-04-01",
      medioPago: "Transferencia",
      nota: "",
    },
  ],
  fechaPago: "2026-05-01",
});
assert(
  diffMenos.quitarIds.length === 2 && !diffMenos.quitarIds.includes("manual"),
  "al bajar las ya pagadas solo se retiran los pagos cargados con el plan",
);

const diffParcial = diferenciaCuotasYaPagadas({
  propiedadId: "p1",
  montoCuota: 100_000,
  pagadas: 1,
  pagos: [
    {
      id: "parcial-1",
      propiedadId: "p1",
      tipo: "cuota",
      numeroCuota: 1,
      monto: 40_000,
      fechaPago: "2026-04-01",
      medioPago: "Efectivo",
      nota: "",
    },
  ],
  fechaPago: "2026-05-01",
});
assert(diffParcial.agregar.length === 1 && diffParcial.agregar[0]?.monto === 60_000, "completa solo lo que falta de la cuota");
assert(diffParcial.quitarIds.length === 0, "no borra un pago cargado a mano");

const compraMes = propiedadBase({ fechaInicio: "2026-03-10", cantidadCuotas: 2, montoCuota: 100_000 });
const ventaMes = propiedadBase({
  id: "venta",
  titulo: "Lote vendido",
  tipoOperacion: "venta",
  moneda: "USD",
  fechaInicio: "2026-03-20",
  cantidadCuotas: 1,
  montoCuota: 500,
  precioTotal: 50_000,
  entregaInicial: 0,
});
const datosMes = migrarDatos({
  propiedades: [compraMes, ventaMes],
  impuestos: [
    {
      id: "imp-mes",
      propiedadId: "p1",
      concepto: "Municipal",
      monto: 25_000,
      moneda: "ARS",
      frecuencia: "unica",
      fechaVencimiento: "2026-03-12",
      pagado: false,
    },
  ],
  pagos: [],
} satisfies BaseDatosV1);
const movimientos = resumenDelMes(datosMes, "2026-03-10");
assert(movimientos.length === 2, "el mes separa pesos y dólares");
assert(movimientos[0]?.moneda === "ARS" && movimientos[0]?.aPagar === 125_000, "compra + impuesto del mes suman en a pagar");
assert(movimientos[0]?.aCobrar === 0, "una compra no entra en a cobrar");
assert(movimientos[1]?.moneda === "USD" && movimientos[1]?.aCobrar === 500, "la venta del mes suma en a cobrar");
assert(movimientos[1]?.aPagar === 0, "una venta no entra en a pagar");

const mesParcial = resumenDelMes(
  {
    ...datosMes,
    pagos: [
      {
        id: "mes-parcial",
        propiedadId: "p1",
        tipo: "cuota",
        numeroCuota: 1,
        monto: 40_000,
        fechaPago: "2026-03-10",
        medioPago: "Efectivo",
        nota: "",
      },
    ],
  },
  "2026-03-10",
);
assert(mesParcial[0]?.aPagar === 85_000, "el mes cuenta el pendiente de cuota más el impuesto");

const mesPago = resumenDelMes(
  {
    ...datosMes,
    pagos: [
      {
        id: "mes-pago",
        propiedadId: "p1",
        tipo: "cuota",
        numeroCuota: 1,
        monto: 100_000,
        fechaPago: "2026-03-10",
        medioPago: "Transferencia",
        nota: "",
      },
    ],
  },
  "2026-03-10",
);
assert(mesPago[0]?.moneda === "ARS" && mesPago[0]?.aPagar === 25_000, "sin cuota pendiente queda el impuesto del mes");
assert(mesPago[1]?.moneda === "USD" && mesPago[1]?.aCobrar === 500, "la venta del mes sigue en a cobrar");

const cercanos = proximosVencimientos(datosMes, "2026-03-10", 5);
assert(cercanos[0]?.numero === 1 && cercanos[0]?.sentido === "egreso", "la cuota más cercana de una compra es egreso");
assert(cercanos[1]?.propiedadId === "venta" && cercanos[1]?.sentido === "ingreso", "la cuota de una venta es ingreso");
assert(cercanos.every((item) => item.numero != null), "los próximos vencimientos son cuotas");
}
