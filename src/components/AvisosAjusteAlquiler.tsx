import { useEffect, useMemo, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import {
  ajustesPendientes,
  calcularAjusteIcl,
  ETIQUETA_FRECUENCIA_AJUSTE,
  montoAjustePorcentajeDe,
  type AjustePendiente,
  type PuntoIcl,
} from "../domain/ajusteAlquiler";
import { formatoFecha, formatoMoneda } from "../domain/format";
import { avisoIclVisible, consultarSerieIcl } from "../services/icl";
import { tipo } from "../theme/tema";
import type { BaseDatos } from "../types/models";

const AMBAR = "#F2B35D";

type Props = {
  datos: BaseDatos;
  hoy: string;
  onAbrir: (propiedadId: string) => void;
};

type LineaAviso = {
  pendiente: AjustePendiente;
  titulo: string;
  montoNuevo: number | null;
  faltaIcl: boolean;
  faltaPorcentaje: boolean;
};

export function AvisosAjusteAlquiler({ datos, hoy, onAbrir }: Props) {
  const pendientes = useMemo(() => ajustesPendientes(datos, hoy), [datos, hoy]);
  const [serie, setSerie] = useState<PuntoIcl[] | null>(null);
  const [errorIcl, setErrorIcl] = useState<string | null>(null);
  const [cargandoIcl, setCargandoIcl] = useState(false);

  const hayIcl = pendientes.some(
    (item) => item.contrato.tipoAjuste !== "porcentaje",
  );

  useEffect(() => {
    if (!hayIcl) {
      setSerie(null);
      setErrorIcl(null);
      setCargandoIcl(false);
      return;
    }
    const fechas = pendientes
      .filter((item) => item.contrato.tipoAjuste !== "porcentaje")
      .flatMap((item) => [item.fechaUltimo, item.fechaAjuste])
      .sort();
    const desde = fechas[0];
    const hasta = fechas[fechas.length - 1];
    if (!desde || !hasta) return;
    let vivo = true;
    setCargandoIcl(true);
    void consultarSerieIcl(desde, hasta)
      .then((consulta) => {
        if (!vivo) return;
        if (consulta.ok || consulta.cubreRango) {
          setSerie(consulta.serie);
          setErrorIcl(
            consulta.ok ? null : avisoIclVisible(consulta.error, consulta.cubreRango, consulta.actualizadoEn),
          );
          return;
        }
        setSerie([]);
        setErrorIcl(avisoIclVisible(consulta.error, false, consulta.actualizadoEn));
      })
      .catch((error: unknown) => {
        if (!vivo) return;
        console.warn("[icl] consulta", error);
        setSerie([]);
        setErrorIcl("No pudimos consultar el índice. Probá de nuevo más tarde o cargalo a mano.");
      })
      .finally(() => {
        if (vivo) setCargandoIcl(false);
      });
    return () => {
      vivo = false;
    };
  }, [hayIcl, pendientes]);

  const lineas: LineaAviso[] = pendientes.map((pendiente) => {
    const propiedad = datos.propiedades.find((item) => item.id === pendiente.contrato.propiedadId);
    const titulo = propiedad?.titulo ?? "Alquiler";
    if (pendiente.contrato.tipoAjuste === "porcentaje") {
      const montoNuevo = montoAjustePorcentajeDe(pendiente.contrato);
      return {
        pendiente,
        titulo,
        montoNuevo,
        faltaIcl: false,
        faltaPorcentaje: montoNuevo == null,
      };
    }
    if (!serie) {
      return { pendiente, titulo, montoNuevo: null, faltaIcl: false, faltaPorcentaje: false };
    }
    const calc = calcularAjusteIcl({
      montoActual: pendiente.contrato.montoMensual,
      fechaUltimoAjuste: pendiente.fechaUltimo,
      fechaAjuste: pendiente.fechaAjuste,
      serieIcl: serie,
    });
    if ("error" in calc) {
      return { pendiente, titulo, montoNuevo: null, faltaIcl: true, faltaPorcentaje: false };
    }
    return { pendiente, titulo, montoNuevo: calc.montoSugerido, faltaIcl: false, faltaPorcentaje: false };
  });

  if (lineas.length === 0) return null;

  return (
    <View style={estilos.caja}>
      {lineas.map((linea) => {
        const { contrato, fechaUltimo, fechaAjuste, periodos } = linea.pendiente;
        const frecuencia = ETIQUETA_FRECUENCIA_AJUSTE[contrato.frecuenciaAjuste ?? 0];
        return (
          <Pressable
            key={contrato.id}
            accessibilityRole="button"
            onPress={() => onAbrir(contrato.propiedadId)}
            style={estilos.aviso}
          >
            <Text style={[tipo.semi, estilos.titulo]}>Ajuste de alquiler · {linea.titulo}</Text>
            <Text style={[tipo.texto, estilos.detalle]}>
              {frecuencia} · del {formatoFecha(fechaUltimo)} al {formatoFecha(fechaAjuste)}
              {periodos > 1 ? ` · ${periodos} períodos pendientes` : ""}
            </Text>
            <Text style={[tipo.texto, estilos.detalle]}>
              Monto actual: {formatoMoneda(contrato.montoMensual, contrato.moneda)}
            </Text>
            {linea.montoNuevo != null ? (
              <Text style={[tipo.texto, estilos.detalle]}>
                Monto nuevo: {formatoMoneda(linea.montoNuevo, contrato.moneda)}
              </Text>
            ) : linea.faltaIcl ? (
              <Text style={[tipo.texto, estilos.alerta]}>
                Falta el ICL de ese período. No se inventa un monto: cargalo a mano en el detalle.
              </Text>
            ) : linea.faltaPorcentaje ? (
              <Text style={[tipo.texto, estilos.alerta]}>
                Falta el porcentaje de aumento. No se inventa un monto.
              </Text>
            ) : cargandoIcl ? (
              <Text style={[tipo.texto, estilos.detalle]}>Consultando el ICL…</Text>
            ) : errorIcl ? (
              <Text style={[tipo.texto, estilos.alerta]}>{errorIcl}</Text>
            ) : (
              <Text style={[tipo.texto, estilos.detalle]}>Consultando el ICL…</Text>
            )}
            {linea.montoNuevo != null && errorIcl ? (
              <Text style={[tipo.texto, estilos.alerta]}>{errorIcl}</Text>
            ) : null}
            <Text style={[tipo.negrita, estilos.link]}>Revisar y confirmar</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const estilos = StyleSheet.create({
  caja: { gap: 10, marginBottom: 14 },
  aviso: {
    backgroundColor: "rgba(242,179,93,0.16)",
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "rgba(242,179,93,0.45)",
    padding: 14,
    gap: 4,
  },
  titulo: { color: "#fff", fontSize: 15 },
  detalle: { color: "rgba(255,255,255,0.8)", fontSize: 13, lineHeight: 18 },
  alerta: { color: AMBAR, fontSize: 13, lineHeight: 18 },
  link: { color: AMBAR, fontSize: 14, marginTop: 4 },
});
