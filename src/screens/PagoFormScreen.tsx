import { useLayoutEffect, useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { MAXIMO_CUOTAS } from "../domain/cuotas";
import { hoyISO } from "../domain/fechas";
import {
  enmascararMonto,
  fechaCortaAISO,
  fechaISOaCorta,
  formatoFecha,
  formatoMoneda,
  montoAInput,
  parseEnteroPositivo,
  parseMonto,
} from "../domain/format";
import { useDatos } from "../context/DatosContext";
import { useCartera } from "../hooks/useCartera";
import { PantallaBase } from "../components/PantallaBase";
import { Aviso, Vacio } from "../components/piezas";
import { Boton, CampoFecha, CampoTexto, SelectorOpciones } from "../components/controles";
import { MEDIOS_PAGO, TIPOS_PAGO, type TipoPago } from "../types/models";
import { colores, espacio, radio, tipo as estilosTexto } from "../theme/tema";
import type { RootStackParamList } from "../navigation/types";

type Props = NativeStackScreenProps<RootStackParamList, "PagoForm">;

export function PagoFormScreen({ navigation, route }: Props) {
  const { datos, registrarPago } = useDatos();
  const cartera = useCartera();
  const params = route.params;
  const propiedad = datos.propiedades.find((item) => item.id === params.propiedadId);
  const cuotas = cartera.porId[params.propiedadId]?.cuotas ?? [];
  const impagos = datos.impuestos.filter((item) => item.propiedadId === params.propiedadId && !item.pagado);
  const cuotaInicial = params.numeroCuota ? cuotas.find((item) => item.numero === params.numeroCuota) : undefined;
  const impuestoInicial = params.impuestoId ? impagos.find((item) => item.id === params.impuestoId) : undefined;
  const proxima = cuotas.find((item) => !item.pagada);

  const [tipo, setTipo] = useState<TipoPago>(params.tipo ?? (propiedad?.esFinanciado ? "cuota" : "impuesto"));
  const [numero, setNumero] = useState(params.numeroCuota ? String(params.numeroCuota) : proxima ? String(proxima.numero) : "");
  const [impuestoId, setImpuestoId] = useState(impuestoInicial?.id ?? impagos[0]?.id ?? "");
  const [monto, setMonto] = useState(() => {
    if (cuotaInicial && !cuotaInicial.pagada) return montoAInput(cuotaInicial.pendiente);
    if (impuestoInicial) return montoAInput(impuestoInicial.monto);
    if (!params.tipo && propiedad?.esFinanciado && proxima) return montoAInput(proxima.pendiente);
    if (impagos[0] && !propiedad?.esFinanciado) return montoAInput(impagos[0].monto);
    return "";
  });
  const [fecha, setFecha] = useState(fechaISOaCorta(hoyISO()));
  const [medio, setMedio] = useState<(typeof MEDIOS_PAGO)[number]>("Transferencia");
  const [nota, setNota] = useState("");
  const [errores, setErrores] = useState<{ numero?: string; impuesto?: string; monto?: string; fecha?: string }>({});
  const [guardando, setGuardando] = useState(false);

  useLayoutEffect(() => {
    navigation.setOptions({ title: "Registrar pago" });
  }, [navigation]);

  const numeroCuota = parseEnteroPositivo(numero, MAXIMO_CUOTAS);
  const cuota = numeroCuota ? cuotas.find((item) => item.numero === numeroCuota) : undefined;

  function elegirCuota(valor: number) {
    const elegida = cuotas.find((item) => item.numero === valor);
    setNumero(String(valor));
    if (elegida) setMonto(montoAInput(elegida.pendiente));
    setErrores((actual) => ({ ...actual, numero: undefined }));
  }

  async function guardar() {
    if (!propiedad) return;
    const siguientes: { numero?: string; impuesto?: string; monto?: string; fecha?: string } = {};
    const montoNumero = parseMonto(monto);
    const fechaISO = fechaCortaAISO(fecha);
    if (montoNumero == null || montoNumero <= 0) siguientes.monto = "Ingresá el monto, sin puntos de miles.";
    if (!fechaISO) siguientes.fecha = "Usá el formato DD/MM/AAAA.";

    if (tipo === "cuota") {
      if (!propiedad.esFinanciado || cuotas.length === 0) siguientes.numero = "Esta propiedad no tiene un plan de cuotas.";
      else if (!cuota) siguientes.numero = "Ese número de cuota no existe.";
      else if (cuota.pagada) siguientes.numero = "Esa cuota ya está paga.";
    }
    const impuesto = impagos.find((item) => item.id === impuestoId);
    if (tipo === "impuesto" && !impuesto) siguientes.impuesto = "Elegí un impuesto impago.";

    if (Object.keys(siguientes).length > 0 || montoNumero == null || !fechaISO) {
      setErrores(siguientes);
      return;
    }
    if (tipo === "cuota" && (!cuota || cuota.pagada)) return;
    if (tipo === "impuesto" && !impuesto) return;

    setGuardando(true);
    try {
      await registrarPago({
        propiedadId: propiedad.id,
        tipo,
        impuestoId: tipo === "impuesto" ? impuesto?.id : undefined,
        numeroCuota: tipo === "cuota" ? cuota?.numero : undefined,
        monto: montoNumero,
        fechaPago: fechaISO,
        medioPago: medio,
        nota: nota.trim(),
      });
      navigation.goBack();
    } finally {
      setGuardando(false);
    }
  }

  if (!propiedad) {
    return (
      <PantallaBase>
        <Vacio titulo="No encontramos esa propiedad" detalle="Volvé al listado e intentá de nuevo." />
      </PantallaBase>
    );
  }

  return (
    <KeyboardAvoidingView style={estilos.flex} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <PantallaBase>
        <Text style={estilosTexto.ayuda}>{propiedad.titulo}</Text>
        <SelectorOpciones
          etiqueta="Tipo de pago"
          valor={tipo}
          opciones={TIPOS_PAGO.map((valor) => ({ valor, etiqueta: valor === "cuota" ? "Cuota" : "Impuesto" }))}
          onChange={(valor) => {
            setTipo(valor);
            setErrores({});
            if (valor === "cuota" && proxima) {
              setNumero(String(proxima.numero));
              setMonto(montoAInput(proxima.pendiente));
            }
            if (valor === "impuesto" && impagos[0]) {
              setImpuestoId(impagos[0].id);
              setMonto(montoAInput(impagos[0].monto));
            }
          }}
        />

        {tipo === "cuota" ? (
          propiedad.esFinanciado && cuotas.length > 0 ? (
            <View style={estilos.bloque}>
              {proxima ? (
                <Pressable onPress={() => elegirCuota(proxima.numero)} style={estilos.atajo}>
                  <Text style={[estilosTexto.negrita, estilos.atajoTexto]}>
                    Próxima impaga: cuota {proxima.numero} · {formatoFecha(proxima.fechaVencimiento)}
                  </Text>
                </Pressable>
              ) : (
                <Aviso texto="Todas las cuotas del plan están pagas." />
              )}
              <CampoTexto
                etiqueta="Número de cuota"
                valor={numero}
                onChange={(valor) => {
                  const limpio = valor.replace(/\D/g, "").slice(0, 3);
                  setNumero(limpio);
                  const n = parseEnteroPositivo(limpio, MAXIMO_CUOTAS);
                  const elegida = n ? cuotas.find((item) => item.numero === n) : undefined;
                  if (elegida && !elegida.pagada) setMonto(montoAInput(elegida.pendiente));
                  setErrores((actual) => ({ ...actual, numero: undefined }));
                }}
                teclado="number-pad"
                error={errores.numero}
              />
              {cuota ? (
                <Text style={estilosTexto.ayuda}>
                  {cuota.pagada ? "Ya está paga." : `Pendiente ${formatoMoneda(cuota.pendiente, propiedad.moneda)}`} · vence{" "}
                  {formatoFecha(cuota.fechaVencimiento)}
                </Text>
              ) : null}
            </View>
          ) : (
            <Aviso tono="alerta" texto="Esta propiedad no tiene un plan de cuotas. Podés registrar un impuesto o editar la financiación." />
          )
        ) : impagos.length === 0 ? (
          <Aviso texto="No hay impuestos impagos. Agregá uno desde la propiedad." />
        ) : (
          <View style={estilos.bloque}>
            <Text style={estilosTexto.seccion}>Impuesto</Text>
            {impagos.map((item) => {
              const activo = item.id === impuestoId;
              return (
                <Pressable
                  key={item.id}
                  onPress={() => {
                    setImpuestoId(item.id);
                    setMonto(montoAInput(item.monto));
                    setErrores((actual) => ({ ...actual, impuesto: undefined }));
                  }}
                  style={[estilos.opcion, activo && estilos.opcionActiva]}
                >
                  <Text style={[estilosTexto.negrita, estilos.opcionTitulo]}>{item.concepto}</Text>
                  <Text style={estilosTexto.ayuda}>
                    {formatoFecha(item.fechaVencimiento)} · {formatoMoneda(item.monto, propiedad.moneda)}
                  </Text>
                </Pressable>
              );
            })}
            {errores.impuesto ? <Text style={[estilosTexto.texto, estilos.error]}>{errores.impuesto}</Text> : null}
          </View>
        )}

        <CampoTexto
          etiqueta={`Monto (${propiedad.moneda})`}
          valor={monto}
          onChange={(valor) => {
            setMonto(enmascararMonto(valor));
            setErrores((actual) => ({ ...actual, monto: undefined }));
          }}
          error={errores.monto}
          teclado="decimal-pad"
          placeholder="250000"
          ayuda="Sin puntos de miles. Decimal con coma."
        />
        <CampoFecha
          etiqueta="Fecha de pago"
          valor={fecha}
          onChange={(valor) => {
            setFecha(valor);
            setErrores((actual) => ({ ...actual, fecha: undefined }));
          }}
          error={errores.fecha}
        />
        <SelectorOpciones
          etiqueta="Medio de pago"
          valor={medio}
          opciones={MEDIOS_PAGO.map((valor) => ({ valor, etiqueta: valor }))}
          onChange={setMedio}
        />
        <CampoTexto etiqueta="Nota" valor={nota} onChange={setNota} placeholder="Opcional" />
        <Boton titulo="Registrar pago" onPress={() => void guardar()} cargando={guardando} />
      </PantallaBase>
    </KeyboardAvoidingView>
  );
}

const estilos = StyleSheet.create({
  flex: { flex: 1 },
  bloque: { gap: espacio.sm },
  atajo: {
    backgroundColor: colores.acentoSuave,
    borderRadius: radio.sm,
    padding: espacio.md,
  },
  atajoTexto: {
    color: colores.acentoProfundo,
    fontSize: 14,
    lineHeight: 20,
  },
  opcion: {
    borderWidth: 1,
    borderColor: colores.linea,
    backgroundColor: colores.superficie,
    borderRadius: radio.sm,
    padding: espacio.md,
    gap: 2,
  },
  opcionActiva: {
    borderColor: colores.acento,
    backgroundColor: colores.acentoSuave,
  },
  opcionTitulo: {
    color: colores.tinta,
    fontSize: 15,
    lineHeight: 20,
  },
  error: {
    color: colores.atrasado,
    fontSize: 13,
  },
});
