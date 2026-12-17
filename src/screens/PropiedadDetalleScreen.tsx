import { useLayoutEffect, useState } from "react";
import { Alert, Image, Pressable, StyleSheet, Text, View } from "react-native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { formatoFecha, formatoMoneda, montoAInput, textoPlazo, ETIQUETA_INMUEBLE, ETIQUETA_OPERACION } from "../domain/format";
import type { CuotaProgramada } from "../domain/cuotas";
import { useDatos } from "../context/DatosContext";
import { useCartera } from "../hooks/useCartera";
import { PantallaBase } from "../components/PantallaBase";
import { Boton } from "../components/controles";
import { Aviso, BadgeEstadoCuenta, BadgeEstadoPropiedad, FilaDato, Tarjeta, Vacio } from "../components/piezas";
import { uriDeFoto } from "../storage/fotos";
import { colores, espacio, radio, tipo, vidrioBorde, vidrioFondo } from "../theme/tema";
import type { Moneda, Propiedad } from "../types/models";
import type { RootStackParamList } from "../navigation/types";

type Props = NativeStackScreenProps<RootStackParamList, "PropiedadDetalle">;

export function PropiedadDetalleScreen({ navigation, route }: Props) {
  const { datos, eliminarPropiedad, eliminarPago } = useDatos();
  const cartera = useCartera();
  const propiedad = datos.propiedades.find((item) => item.id === route.params.id);
  const resumen = propiedad ? cartera.porId[propiedad.id] : undefined;
  const [verCuotas, setVerCuotas] = useState(false);
  const [verPagos, setVerPagos] = useState(false);

  useLayoutEffect(() => {
    navigation.setOptions({
      title: propiedad?.titulo || "Propiedad",
      headerRight: () =>
        propiedad ? (
          <Pressable
            onPress={() => navigation.navigate("PropiedadForm", { id: propiedad.id })}
            hitSlop={8}
            style={estilos.header}
          >
            <Text style={[tipo.boton, estilos.headerTexto]}>Editar</Text>
          </Pressable>
        ) : null,
    });
  }, [navigation, propiedad]);

  if (!propiedad || !resumen) {
    return (
      <PantallaBase conCasa>
        <Vacio vidrio titulo="No encontramos esa propiedad" detalle="Puede haber sido eliminada." />
      </PantallaBase>
    );
  }

  const impuestos = datos.impuestos
    .filter((item) => item.propiedadId === propiedad.id)
    .sort((a, b) => Number(a.pagado) - Number(b.pagado) || a.fechaVencimiento.localeCompare(b.fechaVencimiento));
  const pagos = datos.pagos
    .filter((item) => item.propiedadId === propiedad.id)
    .sort((a, b) => b.fechaPago.localeCompare(a.fechaPago));
  const impagas = resumen.cuotas.filter((cuota) => !cuota.pagada);
  const cuotasVisibles = verCuotas ? resumen.cuotas : impagas.slice(0, 6);
  const pagosVisibles = verPagos ? pagos : pagos.slice(0, 6);
  const fotoUri = uriDeFoto(propiedad.foto);

  function confirmarEliminar() {
    Alert.alert(
      "Eliminar propiedad",
      "También se eliminan sus impuestos y pagos. Esta acción no se puede deshacer.",
      [
        { text: "Cancelar", style: "cancel" },
        {
          text: "Eliminar",
          style: "destructive",
          onPress: () => {
            if (!propiedad) return;
            void eliminarPropiedad(propiedad.id).then(() => navigation.popToTop());
          },
        },
      ],
    );
  }

  return (
    <PantallaBase
      conCasa
      pie={
        <View style={estilos.pie}>
          <View style={estilos.flex}>
            <Boton
              titulo="Impuesto"
              variante="secundario"
              onPress={() => navigation.navigate("ImpuestoForm", { propiedadId: propiedad.id })}
            />
          </View>
          <View style={estilos.flex}>
            <Boton
              titulo="Registrar pago"
              onPress={() => navigation.navigate("PagoForm", { propiedadId: propiedad.id })}
            />
          </View>
        </View>
      }
    >
      {fotoUri ? <Image source={{ uri: fotoUri }} style={estilos.foto} /> : null}
      <View style={estilos.caja}>
      <Text style={tipo.ayuda}>{propiedad.direccion}</Text>
      <Text style={[tipo.negrita, estilos.operacion]}>
        {ETIQUETA_OPERACION[propiedad.tipoOperacion]}
        {propiedad.tipoInmueble ? ` · ${ETIQUETA_INMUEBLE[propiedad.tipoInmueble]}` : ""} · {propiedad.moneda}
      </Text>
      <Caracteristicas propiedad={propiedad} />
      <View style={estilos.estados}>
        <View style={estilos.flex}>
          <Text style={tipo.seccion}>Propiedad</Text>
          <BadgeEstadoPropiedad estado={propiedad.estadoPropiedad} />
        </View>
        <View style={estilos.flex}>
          <Text style={tipo.seccion}>Cuenta</Text>
          <BadgeEstadoCuenta estado={resumen.estado} />
        </View>
      </View>
      </View>

      {resumen.planIncompleto ? (
        <Aviso tono="alerta" texto="Falta el plan de cuotas: cantidad, monto o próximo vencimiento." />
      ) : null}
      {Math.abs(resumen.diferenciaPlan) > 1 ? (
        <Aviso
          texto={`El plan de cuotas (${formatoMoneda(resumen.totalEsperadoCuotas, propiedad.moneda)}) no coincide con precio menos entrega (${formatoMoneda(resumen.montoFinanciado, propiedad.moneda)}). El saldo usa el plan de cuotas.`}
        />
      ) : null}

      <Tarjeta vidrio>
        <FilaDato etiqueta="Precio" valor={formatoMoneda(propiedad.precioTotal, propiedad.moneda)} />
        <FilaDato etiqueta="Entrega inicial" valor={formatoMoneda(propiedad.entregaInicial, propiedad.moneda)} />
        <FilaDato etiqueta="Financiado" valor={propiedad.esFinanciado ? "Sí" : "No"} />
        {propiedad.esFinanciado && resumen.cuotasTotales > 0 ? (
          <>
            <FilaDato etiqueta="Cuotas pagas" valor={`${resumen.cuotasPagadas} de ${resumen.cuotasTotales}`} />
            <FilaDato
              etiqueta="Monto de cuota"
              valor={formatoMoneda(propiedad.montoCuota ?? 0, propiedad.moneda)}
            />
            <FilaDato
              etiqueta="Saldo de cuotas"
              valor={formatoMoneda(resumen.saldoCuotas, propiedad.moneda)}
              destacado
            />
          </>
        ) : null}
        <FilaDato etiqueta="Impuestos impagos" valor={formatoMoneda(resumen.impuestosImpagos, propiedad.moneda)} />
      </Tarjeta>

      {propiedad.notas.trim() ? (
        <Tarjeta vidrio>
          <Text style={tipo.seccion}>Notas</Text>
          <Text style={tipo.cuerpo}>{propiedad.notas}</Text>
        </Tarjeta>
      ) : null}

      {propiedad.esFinanciado ? (
        <View style={estilos.bloque}>
          <Text style={tipo.seccion}>Cuotas</Text>
          {resumen.cuotasTotales === 0 ? (
            <Text style={tipo.ayuda}>Editá la propiedad para definir cantidad, monto y próximo vencimiento de cuota.</Text>
          ) : cuotasVisibles.length === 0 ? (
            <Text style={tipo.ayuda}>Todas las cuotas están pagas.</Text>
          ) : (
            cuotasVisibles.map((cuota) => (
              <FilaCuota
                key={cuota.numero}
                cuota={cuota}
                moneda={propiedad.moneda}
                hoy={cartera.hoy}
                onPagar={() =>
                  navigation.navigate("PagoForm", {
                    propiedadId: propiedad.id,
                    tipo: "cuota",
                    numeroCuota: cuota.numero,
                  })
                }
              />
            ))
          )}
          {resumen.cuotasTotales > 0 && (impagas.length > 6 || resumen.cuotasPagadas > 0) ? (
            <Pressable onPress={() => setVerCuotas((valor) => !valor)}>
              <Text style={[tipo.negrita, estilos.link]}>{verCuotas ? "Ver solo pendientes" : "Ver cronograma completo"}</Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}

      <View style={estilos.bloque}>
        <Text style={tipo.seccion}>Impuestos</Text>
        {impuestos.length === 0 ? (
          <Text style={tipo.ayuda}>Todavía no hay impuestos cargados.</Text>
        ) : (
          impuestos.map((impuesto) => (
            <Pressable
              key={impuesto.id}
              onPress={() => navigation.navigate("ImpuestoForm", { propiedadId: propiedad.id, impuestoId: impuesto.id })}
              style={estilos.item}
            >
              <View style={estilos.flex}>
                <Text style={[tipo.negrita, estilos.itemTitulo]}>{impuesto.concepto}</Text>
                <Text style={tipo.ayuda}>
                  {impuesto.pagado ? "Pago" : textoPlazo(impuesto.fechaVencimiento, cartera.hoy)} ·{" "}
                  {formatoFecha(impuesto.fechaVencimiento)}
                </Text>
              </View>
              <Text style={[tipo.numero, estilos.itemMonto]}>{formatoMoneda(impuesto.monto, propiedad.moneda)}</Text>
            </Pressable>
          ))
        )}
      </View>

      <View style={estilos.bloque}>
        <Text style={tipo.seccion}>Pagos</Text>
        {pagos.length === 0 ? (
          <Text style={tipo.ayuda}>Cuando registres un pago, queda en este historial.</Text>
        ) : (
          pagosVisibles.map((pago) => (
            <View key={pago.id} style={estilos.item}>
              <View style={estilos.flex}>
                <Text style={[tipo.negrita, estilos.itemTitulo]}>
                  {pago.tipo === "cuota" ? `Cuota ${pago.numeroCuota ?? "—"}` : "Impuesto"} · {pago.medioPago}
                </Text>
                <Text style={tipo.ayuda}>
                  {formatoFecha(pago.fechaPago)}
                  {pago.nota ? ` · ${pago.nota}` : ""}
                </Text>
              </View>
              <View style={estilos.lado}>
                <Text style={[tipo.numero, estilos.itemMonto]}>{formatoMoneda(pago.monto, propiedad.moneda)}</Text>
                <Pressable
                  onPress={() =>
                    Alert.alert("Eliminar pago", "Si era un impuesto, vuelve a figurar como impago.", [
                      { text: "Cancelar", style: "cancel" },
                      { text: "Eliminar", style: "destructive", onPress: () => void eliminarPago(pago.id) },
                    ])
                  }
                >
                  <Text style={[tipo.negrita, estilos.peligro]}>Eliminar</Text>
                </Pressable>
              </View>
            </View>
          ))
        )}
        {pagos.length > 6 ? (
          <Pressable onPress={() => setVerPagos((valor) => !valor)}>
            <Text style={[tipo.negrita, estilos.link]}>{verPagos ? "Ver menos" : "Ver todos los pagos"}</Text>
          </Pressable>
        ) : null}
      </View>

      <Boton titulo="Eliminar propiedad" variante="peligro" onPress={confirmarEliminar} />
    </PantallaBase>
  );
}

function Caracteristicas({ propiedad }: { propiedad: Propiedad }) {
  const partes = [
    propiedad.dormitorios != null ? `${propiedad.dormitorios} dorm.` : null,
    propiedad.banos != null ? `${propiedad.banos} baños` : null,
    propiedad.ambientes != null ? `${propiedad.ambientes} amb.` : null,
    propiedad.superficieTotal != null ? `${montoAInput(propiedad.superficieTotal)} m² totales` : null,
    propiedad.superficieCubierta != null ? `${montoAInput(propiedad.superficieCubierta)} m² cubiertos` : null,
    propiedad.cochera ? "Cochera" : null,
  ].filter((item): item is string => Boolean(item));
  if (partes.length === 0) return null;
  return <Text style={tipo.ayuda}>{partes.join(" · ")}</Text>;
}

function FilaCuota({
  cuota,
  moneda,
  hoy,
  onPagar,
}: {
  cuota: CuotaProgramada;
  moneda: Moneda;
  hoy: string;
  onPagar: () => void;
}) {
  return (
    <View style={estilos.item}>
      <View style={estilos.flex}>
        <Text style={[tipo.negrita, estilos.itemTitulo]}>Cuota {cuota.numero}</Text>
        <Text style={tipo.ayuda}>
          {cuota.pagada ? "Paga" : textoPlazo(cuota.fechaVencimiento, hoy)} · {formatoFecha(cuota.fechaVencimiento)}
        </Text>
        {!cuota.pagada && cuota.montoPagado > 0 ? (
          <Text style={[tipo.semi, estilos.parcial]}>Pago parcial {formatoMoneda(cuota.montoPagado, moneda)}</Text>
        ) : null}
      </View>
      <View style={estilos.lado}>
        <Text style={[tipo.numero, estilos.itemMonto]}>
          {formatoMoneda(cuota.pagada ? cuota.monto : cuota.pendiente, moneda)}
        </Text>
        {!cuota.pagada ? (
          <Pressable onPress={onPagar}>
            <Text style={[tipo.negrita, estilos.link]}>Pagar</Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  foto: {
    width: "100%",
    height: 180,
    borderRadius: radio.md,
    backgroundColor: colores.superficie,
  },
  header: { paddingHorizontal: 4 },
  headerTexto: { color: "#FFFFFF", fontSize: 16, lineHeight: 20 },
  caja: {
    backgroundColor: vidrioFondo,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: vidrioBorde,
    padding: 16,
    gap: espacio.sm,
  },
  operacion: { color: colores.tinta, fontSize: 15, lineHeight: 20 },
  estados: { flexDirection: "row", gap: espacio.lg },
  flex: { flex: 1, gap: espacio.sm },
  bloque: {
    gap: espacio.sm,
    backgroundColor: vidrioFondo,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: vidrioBorde,
    padding: 16,
  },
  item: {
    flexDirection: "row",
    gap: espacio.md,
    backgroundColor: "rgba(255,255,255,0.72)",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.9)",
    padding: espacio.md,
  },
  itemTitulo: { color: colores.tinta, fontSize: 15, lineHeight: 20 },
  itemMonto: { color: colores.tinta, fontSize: 14, lineHeight: 18, textAlign: "right", flexShrink: 1 },
  lado: { alignItems: "flex-end", gap: 4 },
  link: { color: colores.acento, fontSize: 14, lineHeight: 18 },
  peligro: { color: colores.atrasado, fontSize: 13, lineHeight: 18 },
  parcial: { color: colores.porVencer, fontSize: 12, lineHeight: 16 },
  pie: { flexDirection: "row", gap: espacio.sm },
});
