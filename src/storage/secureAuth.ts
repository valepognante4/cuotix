import * as Crypto from "expo-crypto";
import * as LocalAuthentication from "expo-local-authentication";
import * as SecureStore from "expo-secure-store";

const CLAVE_HASH = "cuotix.pin.hash";
const CLAVE_SAL = "cuotix.pin.sal";
const CLAVE_LARGO = "cuotix.pin.largo";
const CLAVE_BIOMETRIA = "cuotix.pin.biometria";

export type SesionSegura = {
  claveConfigurada: boolean;
  biometriaHabilitada: boolean;
  biometriaDisponible: boolean;
  largoClave: number;
};

function aHex(bytes: Uint8Array): string {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

function hashesIguales(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diferencia = 0;
  for (let indice = 0; indice < a.length; indice += 1) {
    diferencia |= a.charCodeAt(indice) ^ b.charCodeAt(indice);
  }
  return diferencia === 0;
}

async function resumenClave(clave: string, sal: string): Promise<string> {
  return Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, `${sal}:${clave}`);
}

async function borrarClave(clave: string): Promise<void> {
  try {
    await SecureStore.deleteItemAsync(clave);
  } catch {
    // La clave ya no estaba guardada.
  }
}

export function claveValida(clave: string): boolean {
  return /^\d{4,8}$/.test(clave);
}

async function biometriaDelDispositivo(): Promise<boolean> {
  const [hardware, enrolada] = await Promise.all([
    LocalAuthentication.hasHardwareAsync(),
    LocalAuthentication.isEnrolledAsync(),
  ]);
  return hardware && enrolada;
}

export async function leerSesion(): Promise<SesionSegura> {
  const [hash, biometria, largoTexto, disponible] = await Promise.all([
    SecureStore.getItemAsync(CLAVE_HASH),
    SecureStore.getItemAsync(CLAVE_BIOMETRIA),
    SecureStore.getItemAsync(CLAVE_LARGO),
    biometriaDelDispositivo(),
  ]);
  const largo = Number(largoTexto);
  return {
    claveConfigurada: Boolean(hash),
    biometriaHabilitada: biometria === "1",
    biometriaDisponible: disponible,
    largoClave: Number.isInteger(largo) && largo >= 4 && largo <= 8 ? largo : 4,
  };
}

export async function guardarClaveNueva(clave: string, biometria: boolean): Promise<void> {
  if (!claveValida(clave)) {
    throw new Error("La clave debe tener entre 4 y 8 dígitos.");
  }
  const sal = aHex(await Crypto.getRandomBytesAsync(16));
  const hash = await resumenClave(clave, sal);
  await SecureStore.setItemAsync(CLAVE_SAL, sal);
  await SecureStore.setItemAsync(CLAVE_HASH, hash);
  await SecureStore.setItemAsync(CLAVE_LARGO, String(clave.length));
  await SecureStore.setItemAsync(CLAVE_BIOMETRIA, biometria ? "1" : "0");
}

export async function verificarClave(clave: string): Promise<boolean> {
  const [sal, hash] = await Promise.all([
    SecureStore.getItemAsync(CLAVE_SAL),
    SecureStore.getItemAsync(CLAVE_HASH),
  ]);
  if (!sal || !hash) return false;
  const actual = await resumenClave(clave, sal);
  return hashesIguales(actual, hash);
}

export async function definirBiometria(activa: boolean): Promise<void> {
  await SecureStore.setItemAsync(CLAVE_BIOMETRIA, activa ? "1" : "0");
}

export async function autenticarBiometria(): Promise<LocalAuthentication.LocalAuthenticationResult> {
  return LocalAuthentication.authenticateAsync({
    promptMessage: "Desbloquear Cuotix",
    promptSubtitle: "Huella o rostro",
    cancelLabel: "Usar clave",
    disableDeviceFallback: true,
    biometricsSecurityLevel: "weak",
  });
}

export async function borrarSecreto(): Promise<void> {
  await Promise.all([
    borrarClave(CLAVE_HASH),
    borrarClave(CLAVE_SAL),
    borrarClave(CLAVE_LARGO),
    borrarClave(CLAVE_BIOMETRIA),
  ]);
}
