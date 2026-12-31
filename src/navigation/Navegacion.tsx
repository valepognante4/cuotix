import { useEffect, useRef, type ComponentProps } from "react";
import {
  CommonActions,
  NavigationContainer,
  DefaultTheme,
  useNavigationContainerRef,
} from "@react-navigation/native";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { Ionicons } from "@expo/vector-icons";
import { StyleSheet, Text } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useNotificaciones } from "../context/NotificacionesContext";
import { AjustesScreen } from "../screens/AjustesScreen";
import { ImpuestoFormScreen } from "../screens/ImpuestoFormScreen";
import { PagoFormScreen } from "../screens/PagoFormScreen";
import { PropiedadDetalleScreen } from "../screens/PropiedadDetalleScreen";
import { PropiedadFormScreen } from "../screens/PropiedadFormScreen";
import { PropiedadesScreen } from "../screens/PropiedadesScreen";
import { ListaInicioScreen } from "../screens/ListaInicioScreen";
import { ResumenScreen } from "../screens/ResumenScreen";
import { VencimientosScreen } from "../screens/VencimientosScreen";
import { colores, estiloTituloBarra, tipo } from "../theme/tema";

function TituloBarra({ children, color }: { children: string; color: string }) {
  return (
    <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.55} style={estiloTituloBarra(color)}>
      {children}
    </Text>
  );
}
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

function opcionesEncabezado() {
  return {
    headerStyle: { backgroundColor: colores.fondo },
    headerShadowVisible: false,
    headerTintColor: colores.tinta,
    headerTitle: ({ children }: { children: string }) => <TituloBarra color={colores.tinta}>{children}</TituloBarra>,
    headerBackButtonDisplayMode: "minimal" as const,
    contentStyle: { backgroundColor: colores.fondo },
    statusBarTranslucent: true,
  };
}

function opcionesSobreFoto() {
  return {
    headerTransparent: true,
    headerStyle: { backgroundColor: "transparent" },
    headerShadowVisible: false,
    headerTintColor: "#FFFFFF",
    headerTitle: ({ children }: { children: string }) => <TituloBarra color="#FFFFFF">{children}</TituloBarra>,
    headerBackButtonDisplayMode: "minimal" as const,
    contentStyle: { backgroundColor: "transparent" },
    statusBarTranslucent: true,
    statusBarStyle: "light" as const,
  };
}

function PropiedadesNav() {
  return (
    <CapaRecorrido>
      <StackPropiedades.Navigator screenOptions={opcionesSobreFoto()}>
        <StackPropiedades.Screen name="Lista" component={PropiedadesScreen} options={{ headerShown: false }} />
      </StackPropiedades.Navigator>
    </CapaRecorrido>
  );
}

function VencimientosNav() {
  return (
    <CapaRecorrido>
      <StackVencimientos.Navigator screenOptions={opcionesSobreFoto()}>
        <StackVencimientos.Screen name="Lista" component={VencimientosScreen} options={{ headerShown: false }} />
      </StackVencimientos.Navigator>
    </CapaRecorrido>
  );
}

function AjustesNav() {
  return (
    <CapaRecorrido>
      <StackAjustes.Navigator screenOptions={opcionesSobreFoto()}>
        <StackAjustes.Screen name="Panel" component={AjustesScreen} options={{ headerShown: false }} />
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
        tabBarActiveTintColor: "#F2B35D",
        tabBarInactiveTintColor: "rgba(255,255,255,0.66)",
        tabBarStyle: [
          estilos.barra,
          { height: ALTO_MENU + insets.bottom, paddingBottom: Math.max(insets.bottom, 8) },
        ],
        tabBarLabel: ({ color, children }) => (
          <Text
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.35}
            style={[tipo.menu, estilos.etiqueta, { color }]}
          >
            {children}
          </Text>
        ),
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
          tabBarIcon: ({ color, size, focused }) => (
            <Ionicons name={focused ? "home" : "home-outline"} color={color} size={size} />
          ),
        }}
      />
      <Tab.Screen
        name="Propiedades"
        component={PropiedadesNav}
        options={{
          tabBarIcon: ({ color, size, focused }) => (
            <Ionicons name={focused ? "business" : "business-outline"} color={color} size={size} />
          ),
        }}
      />
      <Tab.Screen
        name="Vencimientos"
        component={VencimientosNav}
        options={{
          tabBarIcon: ({ color, size, focused }) => (
            <Ionicons name={focused ? "calendar" : "calendar-outline"} color={color} size={size} />
          ),
        }}
      />
      <Tab.Screen
        name="Ajustes"
        component={AjustesNav}
        options={{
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
  const navegacion = useNavigationContainerRef<RootStackParamList>();
  const { propiedadPendiente, consumirPendiente } = useNotificaciones();
  const listo = useRef(false);
  const pendienteRef = useRef(propiedadPendiente);
  pendienteRef.current = propiedadPendiente;

  const abrirPendiente = () => {
    const id = pendienteRef.current;
    if (!id || !listo.current || !navegacion.isReady()) return;
    navegacion.navigate("PropiedadDetalle", { id });
    consumirPendiente();
  };

  useEffect(() => {
    abrirPendiente();
  }, [propiedadPendiente, consumirPendiente, navegacion]);

  return (
    <NavigationContainer
      ref={navegacion}
      theme={tema}
      onReady={() => {
        listo.current = true;
        abrirPendiente();
      }}
    >
      <Stack.Navigator screenOptions={opcionesEncabezado()}>
        <Stack.Screen
          name="Principal"
          component={Principal}
          options={{ headerShown: false, statusBarTranslucent: true }}
        />
        <Stack.Screen
          name="PropiedadDetalle"
          component={PropiedadDetalleScreen}
          options={{ headerShown: false, statusBarStyle: "light", statusBarTranslucent: true }}
        />
        <Stack.Screen
          name="ListaInicio"
          component={ListaInicioScreen}
          options={{ headerShown: false, statusBarStyle: "light", statusBarTranslucent: true }}
        />
        <Stack.Screen
          name="PropiedadForm"
          component={PropiedadFormScreen}
          options={{
            headerShown: false,
            presentation: "modal",
            statusBarStyle: "light",
            statusBarTranslucent: true,
          }}
        />
        <Stack.Screen
          name="ImpuestoForm"
          component={ImpuestoFormScreen}
          options={{
            headerShown: false,
            presentation: "modal",
            statusBarStyle: "light",
            statusBarTranslucent: true,
          }}
        />
        <Stack.Screen
          name="PagoForm"
          component={PagoFormScreen}
          options={{
            headerShown: false,
            presentation: "modal",
            statusBarStyle: "light",
            statusBarTranslucent: true,
          }}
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
    backgroundColor: "rgba(16,18,20,0.96)",
    borderTopColor: "rgba(255,255,255,0.14)",
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  etiqueta: {
    height: 16,
  },
  item: {
    paddingTop: 4,
    paddingHorizontal: 2,
  },
});
