import { writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { Resvg } from "@resvg/resvg-js";

const raiz = join(dirname(fileURLToPath(import.meta.url)), "..");
const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" viewBox="0 0 96 96">
  <g transform="translate(10.56 10.56) scale(0.7488)">
    <path d="M 76.21 68.36 A 32 32 0 1 1 76.21 31.64" stroke="#FFFFFF" stroke-width="12" stroke-linecap="round" fill="none"/>
    <path d="M 38 49 L 50 36 L 62 49" stroke="#FFFFFF" stroke-width="5" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
    <circle cx="50" cy="58" r="4.2" fill="#FFFFFF"/>
  </g>
</svg>`;

const png = new Resvg(svg, { fitTo: { mode: "original" } }).render().asPng();
await writeFile(join(raiz, "assets", "notification-icon.png"), png);
console.log("notification-icon.png", png.length);
