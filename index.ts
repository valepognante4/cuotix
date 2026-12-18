import * as SplashScreen from "expo-splash-screen";
import { registerRootComponent } from "expo";
import App from "./App";

SplashScreen.preventAutoHideAsync().catch(() => undefined);

registerRootComponent(App);
