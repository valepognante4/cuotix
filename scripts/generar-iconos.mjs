import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { Resvg } from "@resvg/resvg-js";

const raiz = join(dirname(fileURLToPath(import.meta.url)), "..");
const destino = join(raiz, "assets");
const FONDO = "#1F1A16";
const AMBAR = "#F2B35D";
const VENTANA = "#FFE3A8";

const MARCA = `
  <path d="M 76.21 68.36 A 32 32 0 1 1 76.21 31.64" stroke="${AMBAR}" stroke-width="12" stroke-linecap="round" fill="none"/>
  <path d="M 38 49 L 50 36 L 62 49" stroke="${AMBAR}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
  <circle cx="50" cy="58" r="4.2" fill="${VENTANA}"/>
`;

const MARCA_MONO = `
  <path d="M 76.21 68.36 A 32 32 0 1 1 76.21 31.64" stroke="#FFFFFF" stroke-width="12" stroke-linecap="round" fill="none"/>
  <path d="M 38 49 L 50 36 L 62 49" stroke="#FFFFFF" stroke-width="5" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
  <circle cx="50" cy="58" r="4.2" fill="#FFFFFF"/>
`;

function svg({ size, background, scale, mono = false }) {
  const logo = Math.round(size * scale);
  const origen = (size - logo) / 2;
  const fondo = background
    ? `<rect width="${size}" height="${size}" fill="${background}"/>`
    : "";
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
  ${fondo}
  <g transform="translate(${origen} ${origen}) scale(${logo / 100})">
    ${mono ? MARCA_MONO : MARCA}
  </g>
</svg>`;
}

async function png(nombre, markup, fondo) {
  const imagen = new Resvg(markup, {
    fitTo: { mode: "original" },
    ...(fondo ? { background: fondo } : {}),
  }).render();
  await writeFile(join(destino, nombre), imagen.asPng());
  console.log(`  ${nombre}`);
}

await mkdir(destino, { recursive: true });

const logoFuente = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" fill="none">
  ${MARCA}
</svg>`;
await writeFile(join(destino, "logo.svg"), logoFuente);

console.log("Generando íconos desde el SVG de Cuotix:");
await png("icon.png", svg({ size: 1024, background: FONDO, scale: 0.72 }), FONDO);
await png("adaptive-icon.png", svg({ size: 1024, background: null, scale: 0.66 }));
await png("android-icon-foreground.png", svg({ size: 1024, background: null, scale: 0.66 }));
await png("android-icon-monochrome.png", svg({ size: 1024, background: null, scale: 0.66, mono: true }));
await png(
  "android-icon-background.png",
  `<?xml version="1.0" encoding="UTF-8"?><svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024"><rect width="1024" height="1024" fill="${FONDO}"/></svg>`,
  FONDO,
);
await png("splash-icon.png", svg({ size: 1024, background: null, scale: 0.82 }));
await png("favicon.png", svg({ size: 48, background: FONDO, scale: 0.78 }), FONDO);
await png("notification-icon.png", svg({ size: 96, background: null, scale: 0.78, mono: true }));

const generado = await readFile(join(destino, "icon.png"));
if (generado.length < 1000) {
  throw new Error("icon.png quedó vacío.");
}
console.log("Listo.");
