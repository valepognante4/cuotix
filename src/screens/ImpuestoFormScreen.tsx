import { useLayoutEffect, useState } from "react";
import { Alert, KeyboardAvoidingView, Platform, StyleSheet } from "react-native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { enmascararMonto, fechaCortaAISO, fechaISOaCorta, montoAInput, parseMonto } from "../domain/format";
import { hoyISO } from "../domain/fechas";
import { useDatos } from "../context/DatosContext";
import { PantallaBase } from "../components/PantallaBase";
import { Boton, CampoFecha, CampoTexto, SelectorOpciones } from "../components/controles";
import { Aviso, Vacio } from "../components/piezas";
import { CONCEPTOS_IMPUESTO } from "../types/models";
import type { RootStackParamList } from "../navigation/types";

type Props = NativeStackScreenProps<RootStackParamList, "ImpuestoForm">;

const CONOCIDOS = CONCEPTOS_IMPUESTO.filter((item) => item !== "Otro");

export function ImpuestoFormScreen({ navigation, route }: Props) {
  const { datos, agregarImpuesto, actualizarImpuesto, eliminarImpuesto } = useDatos();
  const { propiedadId, impuestoId } = route.params;
  const propiedad = datos.propiedades.find((item) => item.id === propiedadId);
  const existente = impuestoId ? datos.impuestos.find((item) => item.id === impuestoId) : undefined;
  const [concepto, setConcepto] = useState(existente?.concepto ?? "Municipal");
  const [monto, setMonto] = useState(existente ? montoAInput(existente.monto) : "");
  const [fecha, setFecha] = useState(existente ? fechaISOaCorta(existente.fechaVencimiento) : fechaISOaCorta(hoyISO()));
  const [errores, setErrores] = useState<{ concepto?: string; monto?: string; fecha?: string }>({});
  const [guardando, setGuardando] = useState(false);

  useLayoutEffect(() => {
    navigation.setOptions({ title: existente ? "Editar impuesto" : "Nuevo impuesto" });
  }, [navigation, existente]);

  const chip = CONOCIDOS.find((item) => item === concepto) ?? "Otro";

  async function guardar() {
    const siguientes: { concepto?: string; monto?: string; fecha?: string } = {};
    if (!concepto.trim()) siguientes.concepto = "Ingresá el concepto.";
    const montoNumero = parseMonto(monto);
    if (montoNumero == null || montoNumero <= 0) siguientes.monto = "Ingresá el monto, sin puntos de miles.";
    const fechaISO = fechaCortaAISO(fecha);
    if (!fechaISO) siguientes.fecha = "Usá el formato DD/MM/AAAA.";
    if (Object.keys(siguientes).length > 0 || montoNumero == null || !fechaISO) {
      setErrores(siguientes);
      return;
    }
    setGuardando(true);
    try {
      const entrada = {
        propiedadId,
        concepto: concepto.trim(),
        monto: montoNumero,
        fechaVencimiento: fechaISO,
      };
      if (existente) await actualizarImpuesto({ ...entrada, id: existente.id });
      else await agregarImpuesto(entrada);
      navigation.goBack();
    } finally {
      setGuardando(false);
    }
  }

  function confirmarEliminar() {
    if (!existente) return;
    Alert.alert("Eliminar impuesto", "Si tenía un pago registrado, ese pago también se elimina.", [
      { text: "Cancelar", style: "cancel" },
      {
        text: "Eliminar",
        style: "destructive",
        onPress: () => {
          void eliminarImpuesto(existente.id).then(() => navigation.goBack());
        },
      },
    ]);
  }

  if (!propiedad || (impuestoId && !existente)) {
    return (
      <PantallaBase>
        <Vacio titulo="No encontramos ese impuesto" detalle="Volvé a la propiedad e intentá de nuevo." />
      </PantallaBase>
    );
  }

  return (
    <KeyboardAvoidingView style={estilos.flex} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <PantallaBase>
        {existente?.pagado ? (
          <Aviso texto="Este impuesto ya está pago. Si fue un error, eliminá el pago desde el detalle de la propiedad." />
        ) : null}
        <SelectorOpciones
          etiqueta="Concepto"
          valor={chip}
          opciones={CONCEPTOS_IMPUESTO.map((valor) => ({ valor, etiqueta: valor }))}
          onChange={(valor) => {
            setConcepto(valor === "Otro" ? "" : valor);
            setErrores((actual) => ({ ...actual, concepto: undefined }));
          }}
        />
        <CampoTexto
          etiqueta={chip === "Otro" ? "Detalle del concepto" : "Concepto"}
          valor={concepto}
          onChange={(valor) => {
            setConcepto(valor);
            setErrores((actual) => ({ ...actual, concepto: undefined }));
          }}
          error={errores.concepto}
          placeholder="Municipal, rentas, expensas…"
        />
        <CampoTexto
          etiqueta={`Monto (${propiedad.moneda})`}
          valor={monto}
          onChange={(valor) => {
            setMonto(enmascararMonto(valor));
            setErrores((actual) => ({ ...actual, monto: undefined }));
          }}
          error={errores.monto}
          teclado="decimal-pad"
          placeholder="25000"
          ayuda="Sin puntos de miles. Decimal con coma."
        />
        <CampoFecha
          etiqueta="Vencimiento"
          valor={fecha}
          onChange={(valor) => {
            setFecha(valor);
            setErrores((actual) => ({ ...actual, fecha: undefined }));
          }}
          error={errores.fecha}
        />
        {existente?.pagado ? null : (
          <Boton titulo={existente ? "Guardar impuesto" : "Agregar impuesto"} onPress={() => void guardar()} cargando={guardando} />
        )}
        {existente ? <Boton titulo="Eliminar impuesto" variante="peligro" onPress={confirmarEliminar} /> : null}
      </PantallaBase>
    </KeyboardAvoidingView>
  );
}

const estilos = StyleSheet.create({
  flex: { flex: 1 },
});
