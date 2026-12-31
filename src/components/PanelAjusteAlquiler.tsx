import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import type { ContratoAlquiler } from "../types/models";
import {
  ajustePendienteDe,
  calcularAjusteIcl,
  calcularAjusteIclManual,
  ETIQUETA_FRECUENCIA_AJUSTE,
  montoAjustePorcentajeDe,
  type ResultadoAjusteIcl,
} from "../domain/ajusteAlquiler";
import { hoyISO } from "../domain/fechas";
import {
  formatoFecha,
  formatoMoneda,
  montoACampo,
  montoAInput,
  parseMonto,
} from "../domain/format";
import { coeficienteIcl, porcentajeDesdeCoeficiente } from "../domain/icl";
import { avisoIclVisible, consultarSerieIcl } from "../services/icl";
import { tipo } from "../theme/tema";
import { LIMITE_MONTO } from "../domain/entradaNumerica";
import { CampoFicha } from "./fichaPropiedad";

const AMBAR = "#F2B35D";
const TINTA = "#2B211C";

type Props = {
  contrato: ContratoAlquiler;
  onAplicar: (entrada: { nuevoMonto: number; fechaAjuste: string }) => Promise<void>;
  onCerrar?: () => void;
};

export function PanelAjusteAlquiler({ contrato, onAplicar, onCerrar }: Props) {
  const hoy = hoyISO();
  const pendiente = ajustePendienteDe(contrato, hoy);
  const fechaUltimo = pendiente?.fechaUltimo ?? contrato.fechaUltimoAjuste ?? contrato.fechaInicio;
  const fechaAjuste = pendiente?.fechaAjuste ?? contrato.fechaProximoAjuste ?? hoy;
  const esPorcentaje = contrato.tipoAjuste === "porcentaje";
  const frecuencia = ETIQUETA_FRECUENCIA_AJUSTE[contrato.frecuenciaAjuste ?? 0];

  const [cargando, setCargando] = useState(false);
  const [avisoRed, setAvisoRed] = useState<string | null>(null);
  const [resultado, setResultado] = useState<ResultadoAjusteIcl | null>(null);
  const [errorCalculo, setErrorCalculo] = useState<string | null>(null);
  const [modoManual, setModoManual] = useState(false);
  const [iclAnteriorCampo, setIclAnteriorCampo] = useState("");
  const [iclNuevoCampo, setIclNuevoCampo] = useState("");
  const [montoCampo, setMontoCampo] = useState("");
  const [errorIclAnterior, setErrorIclAnterior] = useState<string | undefined>();
  const [errorIclNuevo, setErrorIclNuevo] = useState<string | undefined>();
  const [errorMonto, setErrorMonto] = useState<string | undefined>();
  const [aplicando, setAplicando] = useState(false);

  const aplicarResultado = useCallback((calc: ResultadoAjusteIcl, aviso?: string | null) => {
    setResultado(calc);
    setErrorCalculo(null);
    setAvisoRed(aviso ?? null);
    setIclAnteriorCampo(montoACampo(calc.iclAnterior.valor));
    setIclNuevoCampo(montoACampo(calc.iclNuevo.valor));
    setMontoCampo(montoAInput(calc.montoSugerido));
  }, []);

  const consultar = useCallback(async (forzarRed = false) => {
    setCargando(true);
    setErrorCalculo(null);
    setAvisoRed(null);
    try {
      const consulta = await consultarSerieIcl(fechaUltimo, fechaAjuste, { forzarRed });
      if (consulta.ok || consulta.cubreRango) {
        const calc = calcularAjusteIcl({
          montoActual: contrato.montoMensual,
          fechaUltimoAjuste: fechaUltimo,
          fechaAjuste,
          serieIcl: consulta.serie,
        });
        if ("error" in calc) {
          setModoManual(true);
          setErrorCalculo(`${calc.error} Cargá los índices a mano. No se inventa un monto.`);
          setResultado(null);
          setMontoCampo("");
          setAvisoRed(consulta.ok ? null : avisoIclVisible(consulta.error, consulta.cubreRango, consulta.actualizadoEn));
          return;
        }
        aplicarResultado(
          calc,
          consulta.ok ? null : avisoIclVisible(consulta.error, consulta.cubreRango, consulta.actualizadoEn),
        );
        setModoManual(false);
        return;
      }
      setModoManual(true);
      setResultado(null);
      setMontoCampo("");
      setAvisoRed(avisoIclVisible(consulta.error, consulta.cubreRango, consulta.actualizadoEn));
      setErrorCalculo("Falta el ICL de ese período. Cargá los índices a mano. No se inventa un monto.");
    } catch (error) {
      console.warn("[icl] consulta", error);
      setModoManual(true);
      setResultado(null);
      setMontoCampo("");
      setAvisoRed("No pudimos consultar el índice. Probá de nuevo más tarde o cargalo a mano.");
      setErrorCalculo("Falta el ICL de ese período. Cargá los índices a mano. No se inventa un monto.");
    } finally {
      setCargando(false);
    }
  }, [aplicarResultado, contrato.montoMensual, fechaAjuste, fechaUltimo]);

  useEffect(() => {
    if (esPorcentaje) {
      const nuevo = montoAjustePorcentajeDe(contrato);
      if (nuevo == null) {
        setErrorCalculo("Falta el porcentaje de aumento. No se inventa un monto.");
        setMontoCampo("");
        return;
      }
      setErrorCalculo(null);
      setMontoCampo(montoAInput(nuevo));
      return;
    }
    void consultar();
  }, [consultar, contrato, esPorcentaje]);

  const recalcularManual = useCallback(() => {
    const iclAnterior = parseMonto(iclAnteriorCampo);
    const iclNuevo = parseMonto(iclNuevoCampo);
    const faltaAnterior = iclAnterior == null || !(iclAnterior > 0);
    const faltaNuevo = iclNuevo == null || !(iclNuevo > 0);
    setErrorIclAnterior(faltaAnterior ? "Ingresá el ICL, mayor a cero, con hasta 12 dígitos y 2 decimales." : undefined);
    setErrorIclNuevo(faltaNuevo ? "Ingresá el ICL, mayor a cero, con hasta 12 dígitos y 2 decimales." : undefined);
    if (faltaAnterior || faltaNuevo || iclAnterior == null || iclNuevo == null) {
      setErrorCalculo("Ingresá ambos valores del ICL.");
      return;
    }
    const calc = calcularAjusteIclManual({
      montoActual: contrato.montoMensual,
      iclAnterior,
      iclNuevo,
      fechaUltimoAjuste: fechaUltimo,
      fechaAjuste,
    });
    if ("error" in calc) {
      setErrorCalculo(calc.error);
      return;
    }
    aplicarResultado(calc, avisoRed);
    setModoManual(true);
  }, [
    aplicarResultado,
    avisoRed,
    contrato.montoMensual,
    fechaAjuste,
    fechaUltimo,
    iclAnteriorCampo,
    iclNuevoCampo,
  ]);

  const confirmar = useCallback(async () => {
    const nuevoMonto = parseMonto(montoCampo);
    if (nuevoMonto == null || !(nuevoMonto > 0)) {
      setErrorMonto("Ingresá un monto mayor a cero, con hasta 12 dígitos y 2 decimales.");
      setErrorCalculo("Revisá el monto antes de confirmar.");
      return;
    }
    setErrorMonto(undefined);
    setAplicando(true);
    try {
      await onAplicar({ nuevoMonto, fechaAjuste });
      onCerrar?.();
    } catch (error) {
      console.warn("[ajuste] guardar", error);
      setErrorCalculo("No se pudo guardar el ajuste. El monto anterior sigue igual.");
    } finally {
      setAplicando(false);
    }
  }, [fechaAjuste, montoCampo, onAplicar, onCerrar]);

  const coef =
    resultado != null ? coeficienteIcl(resultado.iclAnterior.valor, resultado.iclNuevo.valor) : null;
  const pctIcl = coef != null ? porcentajeDesdeCoeficiente(coef) : null;
  const nuevoPorcentaje = esPorcentaje ? montoAjustePorcentajeDe(contrato) : null;
  const puedeConfirmar = parseMonto(montoCampo) != null && (parseMonto(montoCampo) ?? 0) > 0;

  return (
    <View style={estilos.panel}>
      <Text style={[tipo.semi, estilos.titulo]}>
        {pendiente ? "Ajuste de alquiler pendiente" : "Ajuste de alquiler"}
      </Text>
      <Text style={[tipo.texto, estilos.detalle]}>
        {frecuencia} · del {formatoFecha(fechaUltimo)} al {formatoFecha(fechaAjuste)}.
      </Text>
      <Text style={[tipo.texto, estilos.detalle]}>
        Monto actual: {formatoMoneda(contrato.montoMensual, contrato.moneda)}
      </Text>
      {esPorcentaje && contrato.porcentajeAjuste != null ? (
        <Text style={[tipo.texto, estilos.detalle]}>
          Porcentaje fijo: {String(contrato.porcentajeAjuste).replace(".", ",")} %
        </Text>
      ) : null}
      {nuevoPorcentaje != null ? (
        <Text style={[tipo.texto, estilos.detalle]}>
          Monto nuevo: {formatoMoneda(nuevoPorcentaje, contrato.moneda)}
        </Text>
      ) : null}
      {resultado ? (
        <Text style={[tipo.texto, estilos.detalle]}>
          Monto nuevo: {formatoMoneda(resultado.montoSugerido, contrato.moneda)}
        </Text>
      ) : null}
      <Text style={[tipo.texto, estilos.detalle]}>
        Al confirmar, el nuevo monto rige desde el mes del ajuste. Los meses anteriores y los cobros
        ya registrados, incluidos los adelantados, no cambian.
      </Text>

      {!esPorcentaje ? (
        <View style={estilos.acciones}>
          <Pressable
            accessibilityRole="button"
            disabled={cargando}
            onPress={() => void consultar(true)}
            style={[estilos.boton, cargando && estilos.botonOff]}
          >
            {cargando ? (
              <ActivityIndicator color={TINTA} />
            ) : (
              <Text style={[tipo.boton, estilos.botonTexto]}>Consultar ICL</Text>
            )}
          </Pressable>
          <Pressable accessibilityRole="button" onPress={() => setModoManual(true)}>
            <Text style={[tipo.negrita, estilos.link]}>Cargar a mano</Text>
          </Pressable>
        </View>
      ) : null}

      {avisoRed ? <Text style={[tipo.texto, estilos.aviso]}>{avisoRed}</Text> : null}
      {errorCalculo ? <Text style={[tipo.texto, estilos.error]}>{errorCalculo}</Text> : null}

      {!esPorcentaje && (modoManual || resultado) ? (
        <>
          <CampoFicha
            etiqueta="ICL del último ajuste"
            icono="analytics-outline"
            teclado="decimal-pad"
            valor={iclAnteriorCampo}
            onChange={(v) => {
              setIclAnteriorCampo(v);
              setErrorIclAnterior(undefined);
            }}
            limiteNumero={LIMITE_MONTO}
            error={errorIclAnterior}
            selectTextOnFocus
            ayuda={
              resultado && !modoManual && resultado.iclAnterior.aproximado
                ? `Usamos el publicado el ${formatoFecha(resultado.iclAnterior.fechaUsada)}.`
                : undefined
            }
          />
          <CampoFicha
            etiqueta="ICL de la fecha de ajuste"
            icono="analytics-outline"
            teclado="decimal-pad"
            valor={iclNuevoCampo}
            onChange={(v) => {
              setIclNuevoCampo(v);
              setErrorIclNuevo(undefined);
            }}
            limiteNumero={LIMITE_MONTO}
            error={errorIclNuevo}
            selectTextOnFocus
            ayuda={
              resultado && !modoManual && resultado.iclNuevo.aproximado
                ? `Usamos el publicado el ${formatoFecha(resultado.iclNuevo.fechaUsada)}.`
                : undefined
            }
          />
          {modoManual ? (
            <Pressable accessibilityRole="button" onPress={recalcularManual}>
              <Text style={[tipo.negrita, estilos.link]}>Recalcular con estos ICL</Text>
            </Pressable>
          ) : null}
        </>
      ) : null}

      {puedeConfirmar ? (
        <View style={estilos.resumen}>
          {pctIcl != null ? (
            <Text style={[tipo.texto, estilos.detalle]}>
              Variación ICL: {pctIcl.toFixed(2).replace(".", ",")} %
            </Text>
          ) : null}
          <CampoFicha
            etiqueta="Nuevo monto mensual"
            icono="cash-outline"
            teclado="decimal-pad"
            valor={montoCampo}
            onChange={(v) => {
              setMontoCampo(v);
              setErrorMonto(undefined);
            }}
            limiteNumero={LIMITE_MONTO}
            error={errorMonto}
            selectTextOnFocus
            ayuda="Podés editarlo antes de confirmar."
          />
          <Pressable
            accessibilityRole="button"
            disabled={aplicando}
            onPress={() => void confirmar()}
            style={[estilos.boton, aplicando && estilos.botonOff]}
          >
            {aplicando ? (
              <ActivityIndicator color={TINTA} />
            ) : (
              <Text style={[tipo.boton, estilos.botonTexto]}>Confirmar ajuste</Text>
            )}
          </Pressable>
        </View>
      ) : null}

      {onCerrar ? (
        <Pressable accessibilityRole="button" onPress={onCerrar}>
          <Text style={[tipo.texto, estilos.cerrar]}>Cerrar</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  panel: {
    marginTop: 12,
    gap: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: "rgba(255,255,255,0.18)",
    paddingTop: 12,
  },
  titulo: { color: "#fff", fontSize: 16 },
  detalle: { color: "rgba(255,255,255,0.76)", fontSize: 13, lineHeight: 18 },
  acciones: { flexDirection: "row", alignItems: "center", gap: 16, flexWrap: "wrap" },
  boton: {
    backgroundColor: AMBAR,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    minWidth: 140,
    alignItems: "center",
  },
  botonOff: { opacity: 0.6 },
  botonTexto: { color: TINTA },
  link: { color: AMBAR, fontSize: 14 },
  aviso: { color: AMBAR, fontSize: 13, lineHeight: 18 },
  error: { color: "#FFB4A8", fontSize: 13, lineHeight: 18 },
  resumen: { gap: 10 },
  cerrar: { color: "rgba(255,255,255,0.6)", fontSize: 13, marginTop: 4 },
});
