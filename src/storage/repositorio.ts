import AsyncStorage from "@react-native-async-storage/async-storage";
import { crearRepositorio } from "./migraciones";

export const { cargarDatos, guardarDatos, borrarDatos } = crearRepositorio(AsyncStorage);
