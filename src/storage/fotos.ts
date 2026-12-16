import { randomUUID } from "expo-crypto";
import { Directory, File, Paths } from "expo-file-system";

const CARPETA = "fotos";
const NOMBRE = /^[0-9a-f-]{36}\.(jpg|jpeg|png|webp|heic)$/i;

function carpetaFotos(): Directory {
  const carpeta = new Directory(Paths.document, CARPETA);
  if (!carpeta.exists) carpeta.create({ idempotent: true, intermediates: true });
  return carpeta;
}

export function esFotoGuardada(valor: string | undefined): valor is string {
  if (!valor || valor.includes("..") || valor.includes("\\")) return false;
  const nombre = valor.startsWith(`${CARPETA}/`) ? valor.slice(CARPETA.length + 1) : "";
  return NOMBRE.test(nombre);
}

export function uriDeFoto(relativa: string | undefined): string | null {
  try {
    if (!esFotoGuardada(relativa)) return null;
    const archivo = new File(Paths.document, relativa);
    return archivo.exists ? archivo.uri : null;
  } catch {
    return null;
  }
}

export async function copiarFoto(uriOrigen: string): Promise<string> {
  const origen = new File(uriOrigen);
  const cruda = origen.extension?.replace(/^\./, "").toLowerCase() ?? "";
  const extension = cruda === "jpeg" || cruda === "png" || cruda === "webp" || cruda === "heic" ? cruda : "jpg";
  const nombre = `${randomUUID()}.${extension}`;
  const destino = new File(carpetaFotos(), nombre);
  await origen.copy(destino);
  return `${CARPETA}/${nombre}`;
}

export function borrarFoto(relativa: string | undefined): void {
  if (!esFotoGuardada(relativa)) return;
  try {
    const archivo = new File(Paths.document, relativa);
    if (archivo.exists) archivo.delete();
  } catch {
    // El archivo ya no estaba.
  }
}

export function borrarCarpetaFotos(): void {
  try {
    const carpeta = new Directory(Paths.document, CARPETA);
    if (carpeta.exists) carpeta.delete();
  } catch {
    // La carpeta ya no estaba.
  }
}
