import { NavigationContainer, DefaultTheme } from "@react-navigation/native";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { Ionicons } from "@expo/vector-icons";
import { StyleSheet } from "react-native";
import { AjustesScreen } from "../screens/AjustesScreen";
import { ImpuestoFormScreen } from "../screens/ImpuestoFormScreen";
import { PagoFormScreen } from "../screens/PagoFormScreen";
import { PropiedadDetalleScreen } from "../screens/PropiedadDetalleScreen";
import { PropiedadFormScreen } from "../screens/PropiedadFormScreen";
import { PropiedadesScreen } from "../screens/PropiedadesScreen";
import { ResumenScreen } from "../screens/ResumenScreen";
import { VencimientosScreen } from "../screens/VencimientosScreen";
import { colores, formulario } from "../theme/tema";
import type {
  AjustesStackParamList,
  PropiedadesStackParamList,
  RootStackParamList,
  TabParamList,
  VencimientosStackParamList,
} from "./types";

const Stack = createNativeStackNavigator<RootStackParamList>();
const Tab = createBottomTabNavigator<TabParamList>();
const StackPropiedades = createNativeStackNavigator<PropiedadesStackParamList>();
const StackVencimientos = createNativeStackNavigator<VencimientosStackParamList>();
const StackAjustes = createNativeStackNavigator<AjustesStackParamList>();

const tema = {
  ...DefaultTheme,
  colors: {
    ...DefaultTheme.colors,
    background: colores.fondo,
    card: colores.fondo,
    text: colores.tinta,
    border: colores.linea,
    primary: colores.acento,
    notification: colores.atrasado,
  },
};

const opcionesEncabezado = {
  headerStyle: { backgroundColor: colores.fondo },
  headerShadowVisible: false,
  headerTintColor: colores.tinta,
  headerTitleStyle: { fontWeight: "700" as const, fontSize: 17 },
  headerBackButtonDisplayMode: "minimal" as const,
  contentStyle: { backgroundColor: colores.fondo },
  statusBarTranslucent: true,
};

const opcionesSobreFoto = {
  headerTransparent: true,
  headerStyle: { backgroundColor: "transparent" },
  headerShadowVisible: false,
  headerTintColor: "#FFFFFF",
  headerTitleStyle: { fontWeight: "700" as const, fontSize: 17, color: "#FFFFFF" },
  headerBackButtonDisplayMode: "minimal" as const,
  contentStyle: { backgroundColor: "transparent" },
  statusBarTranslucent: true,
  statusBarStyle: "light" as const,
};

function PropiedadesNav() {
  return (
    <StackPropiedades.Navigator screenOptions={opcionesSobreFoto}>
      <StackPropiedades.Screen name="Lista" component={PropiedadesScreen} options={{ title: "Propiedades" }} />
    </StackPropiedades.Navigator>
  );
}

function VencimientosNav() {
  return (
    <StackVencimientos.Navigator screenOptions={opcionesSobreFoto}>
      <StackVencimientos.Screen name="Lista" component={VencimientosScreen} options={{ title: "Vencimientos" }} />
    </StackVencimientos.Navigator>
  );
}

function AjustesNav() {
  return (
    <StackAjustes.Navigator screenOptions={opcionesSobreFoto}>
      <StackAjustes.Screen name="Panel" component={AjustesScreen} options={{ title: "Ajustes" }} />
    </StackAjustes.Navigator>
  );
}

function Pestanas() {
  return (
    <Tab.Navigator
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: formulario.verde,
        tabBarInactiveTintColor: formulario.textoSuave,
        tabBarStyle: estilos.barra,
        tabBarLabelStyle: estilos.etiqueta,
        tabBarItemStyle: estilos.item,
        sceneStyle: { backgroundColor: colores.fondo },
      }}
    >
      <Tab.Screen
        name="Inicio"
        component={ResumenScreen}
        options={{
          tabBarLabel: "Inicio",
          tabBarIcon: ({ color, size, focused }) => (
            <Ionicons name={focused ? "home" : "home-outline"} color={color} size={size} />
          ),
        }}
      />
      <Tab.Screen
        name="Propiedades"
        component={PropiedadesNav}
        options={{
          tabBarLabel: "Propiedades",
          tabBarIcon: ({ color, size, focused }) => (
            <Ionicons name={focused ? "business" : "business-outline"} color={color} size={size} />
          ),
        }}
      />
      <Tab.Screen
        name="Vencimientos"
        component={VencimientosNav}
        options={{
          tabBarLabel: "Vencimientos",
          tabBarIcon: ({ color, size, focused }) => (
            <Ionicons name={focused ? "calendar" : "calendar-outline"} color={color} size={size} />
          ),
        }}
      />
      <Tab.Screen
        name="Ajustes"
        component={AjustesNav}
        options={{
          tabBarLabel: "Ajustes",
          tabBarIcon: ({ color, size, focused }) => (
            <Ionicons name={focused ? "settings" : "settings-outline"} color={color} size={size} />
          ),
        }}
      />
    </Tab.Navigator>
  );
}

export function Navegacion() {
  return (
    <NavigationContainer theme={tema}>
      <Stack.Navigator screenOptions={opcionesEncabezado}>
        <Stack.Screen
          name="Principal"
          component={Pestanas}
          options={{ headerShown: false, statusBarTranslucent: true }}
        />
        <Stack.Screen name="PropiedadDetalle" component={PropiedadDetalleScreen} options={{ title: "Propiedad", ...opcionesSobreFoto }} />
        <Stack.Screen
          name="PropiedadForm"
          component={PropiedadFormScreen}
          options={{ headerShown: false, presentation: "modal" }}
        />
        <Stack.Screen
          name="ImpuestoForm"
          component={ImpuestoFormScreen}
          options={{ title: "Impuesto", presentation: "modal" }}
        />
        <Stack.Screen
          name="PagoForm"
          component={PagoFormScreen}
          options={{ title: "Registrar pago", presentation: "modal" }}
        />
      </Stack.Navigator>
    </NavigationContainer>
  );
}

const estilos = StyleSheet.create({
  barra: {
    backgroundColor: formulario.tarjeta,
    borderTopColor: formulario.borde,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  etiqueta: {
    fontSize: 11,
    fontWeight: "600",
  },
  item: {
    paddingTop: 4,
  },
});
