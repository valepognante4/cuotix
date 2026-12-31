import type { NavigatorScreenParams } from "@react-navigation/native";
import type { EstadoCuenta, Moneda, TipoPago } from "../types/models";

export type PropiedadesStackParamList = {
  Lista: { filtro?: EstadoCuenta; aviso?: string } | undefined;
};

export type VencimientosStackParamList = {
  Lista: undefined;
};

export type AjustesStackParamList = {
  Panel: undefined;
};

export type TabParamList = {
  Inicio: undefined;
  Propiedades: NavigatorScreenParams<PropiedadesStackParamList> | undefined;
  Vencimientos: NavigatorScreenParams<VencimientosStackParamList> | undefined;
  Ajustes: NavigatorScreenParams<AjustesStackParamList> | undefined;
};

export type RootStackParamList = {
  Principal: NavigatorScreenParams<TabParamList> | undefined;
  PropiedadDetalle: { id: string };
  ListaInicio: { sentido: "pagar" | "cobrar"; moneda: Moneda; tipoCobro?: "venta" | "alquiler" };
  PropiedadForm: { id?: string } | undefined;
  ImpuestoForm: { propiedadId: string; impuestoId?: string };
  PagoForm: {
    propiedadId: string;
    tipo?: TipoPago;
    contratoId?: string;
    numeroCuota?: number;
    impuestoId?: string;
  };
};
