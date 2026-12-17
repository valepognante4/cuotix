import type { ComponentProps } from "react";
import { CommonActions, NavigationContainer, DefaultTheme } from "@react-navigation/native";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { Ionicons } from "@expo/vector-icons";
import { StyleSheet } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AjustesScreen } from "../screens/AjustesScreen";
import { ImpuestoFormScreen } from "../screens/ImpuestoFormScreen";
import { PagoFormScreen } from "../screens/PagoFormScreen";
import { PropiedadDetalleScreen } from "../screens/PropiedadDetalleScreen";
import { PropiedadFormScreen } from "../screens/PropiedadFormScreen";
import { PropiedadesScreen } from "../screens/PropiedadesScreen";
import { ResumenScreen } from "../screens/ResumenScreen";
import { VencimientosScreen } from "../screens/VencimientosScreen";
import { colores, formulario } from "../theme/tema";
import { ALTO_MENU, APARTADOS, CapaRecorrido, RecorridoProvider, useRecorrido } from "../ui/recorrido";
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
    <CapaRecorrido>
      <StackPropiedades.Navigator screenOptions={opcionesSobreFoto}>
        <StackPropiedades.Screen name="Lista" component={PropiedadesScreen} options={{ title: "Propiedades" }} />
      </StackPropiedades.Navigator>
    </CapaRecorrido>
  );
}

function VencimientosNav() {
  return (
    <CapaRecorrido>
      <StackVencimientos.Navigator screenOptions={opcionesSobreFoto}>
        <StackVencimientos.Screen name="Lista" component={VencimientosScreen} options={{ title: "Vencimientos" }} />
      </StackVencimientos.Navigator>
    </CapaRecorrido>
  );
}

function AjustesNav() {
  return (
    <CapaRecorrido>
      <StackAjustes.Navigator screenOptions={opcionesSobreFoto}>
        <StackAjustes.Screen name="Panel" component={AjustesScreen} options={{ title: "Ajustes" }} />
      </StackAjustes.Navigator>
    </CapaRecorrido>
  );
}

function InicioConRecorrido(props: ComponentProps<typeof ResumenScreen>) {
  return (
    <CapaRecorrido>
      <ResumenScreen {...props} />
    </CapaRecorrido>
  );
}

function Pestanas() {
  const insets = useSafeAreaInsets();
  const recorrido = useRecorrido();
  return (
    <Tab.Navigator
      screenOptions={{
        headerShown: false,
        animation: "none",
        tabBarActiveTintColor: formulario.verde,
        tabBarInactiveTintColor: formulario.textoSuave,
        tabBarStyle: [
          estilos.barra,
          { height: ALTO_MENU + insets.bottom, paddingBottom: Math.max(insets.bottom, 8) },
        ],
        tabBarLabelStyle: estilos.etiqueta,
        tabBarItemStyle: estilos.item,
        sceneStyle: { backgroundColor: "transparent" },
      }}
      screenListeners={({ navigation, route }) => ({
        tabPress: (evento) => {
          const indice = APARTADOS.indexOf(route.name);
          if (indice < 0 || navigation.getState().index === indice) return;
          evento.preventDefault();
          const menu = navigation.getState().key;
          recorrido.pedir(indice, () => {
            navigation.dispatch({
              ...CommonActions.navigate(route.name),
              target: menu,
            });
          });
        },
      })}
    >
      <Tab.Screen
        name="Inicio"
        component={InicioConRecorrido}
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

function Principal() {
  return (
    <RecorridoProvider>
      <Pestanas />
    </RecorridoProvider>
  );
}

export function Navegacion() {
  return (
    <NavigationContainer theme={tema}>
      <Stack.Navigator screenOptions={opcionesEncabezado}>
        <Stack.Screen
          name="Principal"
          component={Principal}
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
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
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
