import { StyleSheet, Text } from "react-native";
import type {
  BaseDatos,
  FrecuenciaAjusteAlquiler,
  Moneda,
  Propiedad,
  TipoAjusteAlquiler,
} from "../types/models";
import { FRECUENCIAS_AJUSTE_ALQUILER, MONEDAS } from "../types/models";
import { alquilerDe } from "../domain/alquileres";
import {
  ETIQUETA_FRECUENCIA_AJUSTE,
  ETIQUETA_TIPO_AJUSTE,
  proximaFechaAjuste,
} from "../domain/ajusteAlquiler";
import { armarCuotas } from "../domain/cuotas";
import { hoyISO } from "../domain/fechas";
import {
  enmascararMonto,
  fechaCortaAISO,
  fechaISOaCorta,
  montoACampo,
  montoAInput,
  parseEnteroPositivo,
  parseMonto,
} from "../domain/format";
import { tipo } from "../theme/tema";
import { CampoFechaFicha, CampoFicha, ChipsFicha, TarjetaFicha } from "./fichaPropiedad";

export function alquilerInicial(datos: BaseDatos, propiedad?: Propiedad) {
  const contrato = alquilerDe(datos, propiedad);
  const persona = datos.personas.find((p) => p.id === contrato?.personaId);
  const primera = propiedad && !contrato ? armarCuotas(propiedad, datos.pagos)[0] : undefined;
  const inicio = contrato?.fechaInicio ?? primera?.fechaVencimiento ?? propiedad?.fechaInicio ?? hoyISO();
  const monto = contrato?.montoMensual ?? propiedad?.montoCuota;
  const frecuenciaAjuste = (contrato?.frecuenciaAjuste ?? 0) as FrecuenciaAjusteAlquiler;
  return {
    nombre: persona?.nombre ?? "",
    moneda: contrato?.moneda ?? propiedad?.moneda ?? "ARS",
    telefono: persona?.telefono ?? "",
    dni: persona?.dni ?? "",
    mensual: monto ? montoAInput(monto) : "",
    dia: String(contrato?.diaVencimiento ?? Number((propiedad?.fechaInicio ?? inicio).slice(-2))),
    inicio: fechaISOaCorta(inicio),
    fin: contrato?.fechaFin ? fechaISOaCorta(contrato.fechaFin) : "",
    deposito: contrato?.depositoGarantia != null ? montoAInput(contrato.depositoGarantia) : "",
    frecuenciaAjuste,
    tipoAjuste: (contrato?.tipoAjuste ?? "icl") as TipoAjusteAlquiler,
    porcentajeAjuste: contrato?.porcentajeAjuste != null ? montoACampo(contrato.porcentajeAjuste) : "",
    fechaUltimoAjuste: contrato?.fechaUltimoAjuste ?? inicio,
    inicioOriginal: fechaISOaCorta(inicio),
  };
}

type Campos = ReturnType<typeof alquilerInicial>;

export function validarAlquiler(campos: Campos) {
  const errores: Partial<Record<keyof Campos, string>> = {};
  const nombre = campos.nombre.trim();
  const telefono = campos.telefono.trim();
  const dni = campos.dni.replace(/[.\s]/g, "");
  const montoMensual = parseMonto(campos.mensual);
  const diaVencimiento = parseEnteroPositivo(campos.dia, 31);
  const fechaInicio = fechaCortaAISO(campos.inicio);
  const fechaFin = campos.fin ? fechaCortaAISO(campos.fin) : undefined;
  const depositoGarantia = campos.deposito ? parseMonto(campos.deposito) : undefined;
  const frecuenciaAjuste = campos.frecuenciaAjuste;
  const conAjuste = frecuenciaAjuste > 0;
  let porcentajeAjuste: number | undefined;
  if (conAjuste && campos.tipoAjuste === "porcentaje") {
    const pct = parseMonto(campos.porcentajeAjuste);
    if (pct == null || pct < 0) errores.porcentajeAjuste = "Ingresá un porcentaje válido (podés usar 0).";
    else porcentajeAjuste = pct;
  }
  if (!nombre) errores.nombre = "Ingresá el nombre del inquilino.";
  if (!/^[\d +()-]+$/.test(telefono) || telefono.replace(/\D/g, "").length < 6) errores.telefono = "Revisá el teléfono.";
  if (!/^\d{7,8}$/.test(dni)) errores.dni = "Ingresá un DNI de 7 u 8 dígitos.";
  if (!montoMensual) errores.mensual = "Ingresá un monto mensual mayor a cero.";
  if (!diaVencimiento) errores.dia = "Elegí un día del 1 al 31.";
  if (!fechaInicio) errores.inicio = "Ingresá una fecha de inicio válida.";
  if (fechaFin === null || (fechaInicio && fechaFin && fechaFin < fechaInicio)) errores.fin = "Revisá la fecha de fin.";
  if (depositoGarantia === null) errores.deposito = "Ingresá un depósito válido.";

  const tipoAjuste = conAjuste ? campos.tipoAjuste : undefined;
  const inicioCambio = Boolean(fechaInicio && campos.inicio !== campos.inicioOriginal);
  const fechaUltimoAjuste =
    fechaInicio && !inicioCambio && campos.fechaUltimoAjuste
      ? campos.fechaUltimoAjuste
      : fechaInicio ?? undefined;
  const fechaProximoAjuste =
    conAjuste && fechaUltimoAjuste
      ? proximaFechaAjuste(fechaUltimoAjuste, frecuenciaAjuste, diaVencimiento ?? undefined) ?? undefined
      : undefined;

  const resultado =
    !Object.keys(errores).length &&
    fechaInicio &&
    diaVencimiento &&
    montoMensual &&
    fechaFin !== null &&
    depositoGarantia !== null
      ? {
          persona: { nombre, telefono, dni },
          fechaInicio,
          alquiler: {
            montoMensual,
            diaVencimiento,
            fechaFin,
            depositoGarantia,
            frecuenciaAjuste,
            ...(conAjuste
              ? {
                  tipoAjuste,
                  ...(tipoAjuste === "porcentaje" ? { porcentajeAjuste } : {}),
                  fechaUltimoAjuste,
                  fechaProximoAjuste,
                }
              : { fechaUltimoAjuste }),
          },
        }
      : null;
  return { errores, resultado };
}

export function FichaAlquiler({
  campos,
  onChange,
  validar,
}: {
  campos: Campos;
  onChange: (valor: Campos) => void;
  validar: boolean;
}) {
  const errores = validar ? validarAlquiler(campos).errores : {};
  const cambiar = (clave: Exclude<keyof Campos, "moneda" | "frecuenciaAjuste" | "tipoAjuste">) => (valor: string) =>
    onChange({ ...campos, [clave]: valor });
  const conAjuste = campos.frecuenciaAjuste > 0;

  return (
    <>
      <TarjetaFicha titulo="Inquilino">
        <CampoFicha
          etiqueta="Nombre y apellido"
          icono="person-outline"
          valor={campos.nombre}
          onChange={cambiar("nombre")}
          error={errores.nombre}
        />
        <CampoFicha
          etiqueta="Teléfono"
          icono="call-outline"
          teclado="phone-pad"
          valor={campos.telefono}
          onChange={cambiar("telefono")}
          error={errores.telefono}
        />
        <CampoFicha
          etiqueta="DNI"
          icono="card-outline"
          teclado="number-pad"
          valor={campos.dni}
          onChange={cambiar("dni")}
          error={errores.dni}
        />
      </TarjetaFicha>
      <TarjetaFicha titulo="Alquiler">
        <ChipsFicha
          etiqueta="Moneda"
          valor={campos.moneda}
          opciones={MONEDAS.map((valor) => ({ valor, etiqueta: valor }))}
          onChange={(moneda: Moneda) => onChange({ ...campos, moneda })}
        />
        <CampoFicha
          etiqueta="Monto mensual"
          icono="cash-outline"
          teclado="decimal-pad"
          valor={campos.mensual}
          onChange={(v) => cambiar("mensual")(enmascararMonto(v))}
          error={errores.mensual}
          placeholder="0"
          selectTextOnFocus
        />
        <CampoFicha
          etiqueta="Día de vencimiento mensual"
          icono="calendar-outline"
          teclado="number-pad"
          valor={campos.dia}
          onChange={cambiar("dia")}
          error={errores.dia}
          ayuda="Si el mes es más corto, vence el último día."
        />
        <CampoFechaFicha etiqueta="Fecha de inicio" valor={campos.inicio} onChange={cambiar("inicio")} error={errores.inicio} />
        <CampoFechaFicha
          etiqueta="Fecha de fin (opcional)"
          valor={campos.fin}
          onChange={cambiar("fin")}
          error={errores.fin}
          ayuda="Sin fecha de fin, siempre se generan los próximos 12 vencimientos."
        />
        <CampoFicha
          etiqueta="Depósito en garantía (opcional)"
          icono="wallet-outline"
          teclado="decimal-pad"
          valor={campos.deposito}
          onChange={(v) => cambiar("deposito")(enmascararMonto(v))}
          error={errores.deposito}
          placeholder="0"
          selectTextOnFocus
        />
        <ChipsFicha
          etiqueta="Ajuste de alquiler"
          valor={String(campos.frecuenciaAjuste)}
          opciones={FRECUENCIAS_AJUSTE_ALQUILER.map((valor) => ({
            valor: String(valor),
            etiqueta: ETIQUETA_FRECUENCIA_AJUSTE[valor],
          }))}
          onChange={(valor) => {
            const frecuenciaAjuste = Number(valor) as FrecuenciaAjusteAlquiler;
            onChange({ ...campos, frecuenciaAjuste });
          }}
        />
        {conAjuste ? (
          <>
            <ChipsFicha
              etiqueta="Tipo de ajuste"
              valor={campos.tipoAjuste === "manual" ? "icl" : campos.tipoAjuste}
              opciones={[
                { valor: "icl" as const, etiqueta: ETIQUETA_TIPO_AJUSTE.icl },
                { valor: "porcentaje" as const, etiqueta: ETIQUETA_TIPO_AJUSTE.porcentaje },
              ]}
              onChange={(tipoAjuste: TipoAjusteAlquiler) => onChange({ ...campos, tipoAjuste })}
            />
            {campos.tipoAjuste === "porcentaje" ? (
              <CampoFicha
                etiqueta="Porcentaje de aumento"
                icono="trending-up-outline"
                teclado="decimal-pad"
                valor={campos.porcentajeAjuste}
                onChange={(v) => cambiar("porcentajeAjuste")(enmascararMonto(v))}
                error={errores.porcentajeAjuste}
                placeholder="0"
                selectTextOnFocus
                ayuda="Ej.: 10 para un 10 %. Cuando llegue la fecha, Inicio y el detalle piden confirmar el nuevo monto."
              />
            ) : (
              <Text style={[tipo.texto, estilos.ayuda]}>
                Cuando llegue la fecha, Inicio y el detalle muestran el ajuste. Si falta el ICL, se
                puede cargar a mano. No se tocan meses anteriores ni cobros ya registrados.
              </Text>
            )}
          </>
        ) : null}
        <Text style={[tipo.texto, estilos.ayuda]}>El depósito no se suma al alquiler mensual.</Text>
      </TarjetaFicha>
    </>
  );
}

const estilos = StyleSheet.create({
  ayuda: { color: "rgba(255,255,255,0.76)", fontSize: 13, lineHeight: 18 },
});
