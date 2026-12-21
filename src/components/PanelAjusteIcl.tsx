import { useCallback, useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import type { ContratoAlquiler } from "../types/models";
import {
  calcularAjusteIcl,
  calcularAjusteIclManual,
  type ResultadoAjusteIcl,
} from "../domain/ajusteAlquiler";
import { hoyISO } from "../domain/fechas";
import {
  enmascararMonto,
  formatoFecha,
  formatoMoneda,
  montoACampo,
  montoAInput,
  parseMonto,
} from "../domain/format";
import { coeficienteIcl, porcentajeDesdeCoeficiente } from "../domain/icl";
import { consultarSerieIcl } from "../services/icl";
import { tipo } from "../theme/tema";
import { CampoFicha } from "./fichaPropiedad";

const AMBAR = "#F2B35D";
const TINTA = "#2B211C";

type Props = {
  contrato: ContratoAlquiler;
  onAplicar: (entrada: { nuevoMonto: number; fechaAjuste: string }) => Promise<void>;
  onCerrar: () => void;
};

export function PanelAjusteIcl({ contrato, onAplicar, onCerrar }: Props) {
  const hoy = hoyISO();
  const fechaUltimo = contrato.fechaUltimoAjuste ?? contrato.fechaInicio;
  const fechaAjuste =
    contrato.fechaProximoAjuste && contrato.fechaProximoAjuste <= hoy
      ? contrato.fechaProximoAjuste
      : contrato.fechaProximoAjuste && contrato.fechaProximoAjuste > hoy
        ? contrato.fechaProximoAjuste
        : hoy;

  const [cargando, setCargando] = useState(false);
  const [avisoRed, setAvisoRed] = useState<string | null>(null);
  const [resultado, setResultado] = useState<ResultadoAjusteIcl | null>(null);
  const [errorCalculo, setErrorCalculo] = useState<string | null>(null);
  const [modoManual, setModoManual] = useState(false);
  const [iclAnteriorCampo, setIclAnteriorCampo] = useState("");
  const [iclNuevoCampo, setIclNuevoCampo] = useState("");
  const [montoCampo, setMontoCampo] = useState("");
  const [aplicando, setAplicando] = useState(false);

  const aplicarResultado = useCallback((calc: ResultadoAjusteIcl, aviso?: string | null) => {
    setResultado(calc);
    setErrorCalculo(null);
    setAvisoRed(aviso ?? null);
    setIclAnteriorCampo(montoACampo(calc.iclAnterior.valor));
    setIclNuevoCampo(montoACampo(calc.iclNuevo.valor));
    setMontoCampo(montoAInput(calc.montoSugerido));
  }, []);

  const consultar = useCallback(async () => {
    setCargando(true);
    setErrorCalculo(null);
    setAvisoRed(null);
    try {
      const consulta = await consultarSerieIcl(fechaUltimo, fechaAjuste > hoy ? fechaAjuste : hoy);
      if (consulta.ok || consulta.cubreRango) {
        const calc = calcularAjusteIcl({
          montoActual: contrato.montoMensual,
          fechaUltimoAjuste: fechaUltimo,
          fechaAjuste: fechaAjuste > hoy ? hoy : fechaAjuste,
          serieIcl: consulta.serie,
        });
        if ("error" in calc) {
          setModoManual(true);
          setErrorCalculo(calc.error);
          setResultado(null);
          setAvisoRed(consulta.ok ? null : consulta.error);
          return;
        }
        aplicarResultado(calc, consulta.ok ? null : `${consulta.error} Usamos la caché local.`);
        setModoManual(false);
        return;
      }
      setModoManual(true);
      setResultado(null);
      setAvisoRed(consulta.error);
      setErrorCalculo("No hay ICL en caché para ese rango. Cargá los índices a mano.");
    } finally {
      setCargando(false);
    }
  }, [aplicarResultado, contrato.montoMensual, fechaAjuste, fechaUltimo, hoy]);

  const recalcularManual = useCallback(() => {
    const iclAnterior = parseMonto(iclAnteriorCampo);
    const iclNuevo = parseMonto(iclNuevoCampo);
    if (iclAnterior == null || iclNuevo == null) {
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
      setErrorCalculo("Revisá el monto sugerido antes de aplicar.");
      return;
    }
    setAplicando(true);
    try {
      await onAplicar({
        nuevoMonto,
        fechaAjuste: fechaAjuste > hoy ? hoy : fechaAjuste,
      });
      onCerrar();
    } finally {
      setAplicando(false);
    }
  }, [fechaAjuste, hoy, montoCampo, onAplicar, onCerrar]);

  const coef =
    resultado != null ? coeficienteIcl(resultado.iclAnterior.valor, resultado.iclNuevo.valor) : null;
  const pct = coef != null ? porcentajeDesdeCoeficiente(coef) : null;

  return (
    <View style={estilos.panel}>
      <Text style={[tipo.semi, estilos.titulo]}>Ajuste por ICL</Text>
      <Text style={[tipo.texto, estilos.detalle]}>
        Del {formatoFecha(fechaUltimo)} al {formatoFecha(fechaAjuste > hoy ? hoy : fechaAjuste)}. No
        modifica cuotas ya cobradas ni vencidas.
      </Text>

      <View style={estilos.acciones}>
        <Pressable
          accessibilityRole="button"
          disabled={cargando}
          onPress={() => void consultar()}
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

      {avisoRed ? <Text style={[tipo.texto, estilos.aviso]}>{avisoRed}</Text> : null}
      {errorCalculo ? <Text style={[tipo.texto, estilos.error]}>{errorCalculo}</Text> : null}

      {modoManual || resultado ? (
        <>
          <CampoFicha
            etiqueta="ICL del último ajuste"
            icono="analytics-outline"
            teclado="decimal-pad"
            valor={iclAnteriorCampo}
            onChange={(v) => setIclAnteriorCampo(enmascararMonto(v))}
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
            onChange={(v) => setIclNuevoCampo(enmascararMonto(v))}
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

      {resultado ? (
        <View style={estilos.resumen}>
          <Text style={[tipo.texto, estilos.detalle]}>
            Monto actual: {formatoMoneda(contrato.montoMensual, contrato.moneda)}
          </Text>
          {pct != null ? (
            <Text style={[tipo.texto, estilos.detalle]}>Variación ICL: {pct.toFixed(2).replace(".", ",")} %</Text>
          ) : null}
          <CampoFicha
            etiqueta="Nuevo monto mensual"
            icono="cash-outline"
            teclado="decimal-pad"
            valor={montoCampo}
            onChange={(v) => setMontoCampo(enmascararMonto(v))}
            selectTextOnFocus
            ayuda="Podés editarlo antes de aplicar."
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
              <Text style={[tipo.boton, estilos.botonTexto]}>Aplicar ajuste</Text>
            )}
          </Pressable>
        </View>
      ) : null}

      <Pressable accessibilityRole="button" onPress={onCerrar}>
        <Text style={[tipo.texto, estilos.cerrar]}>Cerrar</Text>
      </Pressable>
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
