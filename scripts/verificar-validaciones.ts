import assert from "node:assert/strict";
import { evaluarCaracteristicas } from "../src/domain/caracteristicas";
import {
  enmascararEntero,
  enmascararMonto,
  enmascararMontoVisible,
  enmascararPorcentaje,
  enmascararSuperficie,
  parseEnteroPositivo,
  parseMonto,
} from "../src/domain/format";
import {
  errorCubiertaMayorQueTotal,
  errorDni,
  errorFinAntesDeInicio,
  errorNombre,
  errorSuperficie,
  errorTelefono,
  errorTextoLibre,
  errorTituloDireccion,
  filtrarDni,
  limpiarDni,
  limpiarTelefono,
  filtrarEntero,
  filtrarEnteroHasta,
  filtrarNombre,
  filtrarTextoLibre,
  filtrarTextoLibreVisible,
  filtrarTituloDireccion,
  filtrarTituloDireccionVisible,
  MAX_DIRECCION,
  MAX_NOTAS,
  MAX_PORCENTAJE,
  MAX_TITULO,
  parseSuperficie,
} from "../src/domain/validaciones";
import { erroresFichaPropiedad, type CamposFichaPropiedad } from "../src/domain/validacionesFicha";

assert.equal(parseMonto("999.999.999.999,99"), 999_999_999_999.99);
assert.equal(parseMonto("1.000.000.000.000"), null, "13 dígitos enteros se rechazan");
assert.equal(parseMonto("10,555"), null, "más de 2 decimales se rechazan");
assert.equal(parseMonto("10.5"), null, "el punto no es decimal");
assert.equal(parseMonto("0"), 0);
assert.equal(enmascararMonto("1234567890123"), "123.456.789.012");
assert.equal(enmascararMonto("10,555"), "10,55");
assert.equal(enmascararMonto("abc12,3x4"), "12,34");
assert.equal(enmascararPorcentaje("1000,5"), "1.000,5");
assert.equal(enmascararPorcentaje("10001"), "1.000");
assert.equal(enmascararEntero("0123", 3), "123");
assert.equal(enmascararSuperficie("12345678,999"), "1.234.567,99");
assert.equal(filtrarEntero("1a2b3c", 2), "12");
assert.equal(parseSuperficie("1.234.567,89"), 1234567.89);
assert.equal(parseSuperficie("12.345.678"), null);

assert.equal(filtrarNombre("Ana María O'Higgins-Pérez 12"), "Ana María O'Higgins-Pérez ");
assert.equal(filtrarNombre("A".repeat(90)).length, 80);
assert.equal(errorNombre("Ana María"), undefined);
assert.equal(errorNombre("O'Higgins"), undefined);
assert.equal(errorNombre("Ana 2"), "Usá solo letras, espacios, apóstrofo y guion.");
assert.equal(filtrarDni("12.345.6789"), "123456789");
assert.equal(limpiarDni("12.345.678"), "12345678");
assert.equal(limpiarTelefono("+54 3571 123456"), "3571123456");
assert.equal(limpiarTelefono("3571-123456"), "3571123456");
assert.equal(limpiarTelefono("03571 123456"), "03571123456");
assert.equal(limpiarTelefono("+54 3571 1234567"), "35711234567");
assert.equal(filtrarEnteroHasta("601", 600, 3), "60");
assert.equal(filtrarEnteroHasta("32", 31, 2), "3");
assert.equal(enmascararMontoVisible("1234567890123", "1.234.567.890.123"), "1.234.567.890.123");
assert.equal(filtrarTituloDireccionVisible("Casa vieja @@@ extra larga", "Casa vieja @@@ extra larga", 10), "Casa vieja  extra larga");
assert.equal(filtrarTextoLibreVisible("nota vieja <con> emoji 😀 y más texto", "nota vieja <con> emoji 😀 y más texto", 10, true), "nota vieja con emoji  y más texto");

assert.equal(filtrarTituloDireccion("Casa 12, B° Norte / 3º @😀", MAX_TITULO), "Casa 12, B° Norte / 3º ");
assert.equal(filtrarTituloDireccion("A".repeat(70), MAX_TITULO).length, 60);
assert.equal(filtrarTituloDireccion("Calle 1".padEnd(120, "x"), MAX_DIRECCION).length, 100);
assert.equal(filtrarTituloDireccion("Pegado @@@ Casa", MAX_TITULO), "Pegado  Casa");
assert.equal(
  errorTituloDireccion("Casa Munro", { obligatorio: true, maximo: MAX_TITULO, etiqueta: "un título" }),
  undefined,
);
assert.equal(
  errorTituloDireccion("1234", { obligatorio: true, maximo: MAX_TITULO, etiqueta: "un título" }),
  "Tiene que incluir al menos una letra.",
);
assert.equal(
  errorTituloDireccion("Casa @", { obligatorio: true, maximo: MAX_TITULO, etiqueta: "un título" }),
  "Usá letras, números, espacios y . , - / ° º.",
);
assert.equal(
  errorTextoLibre("a".repeat(MAX_NOTAS + 1), { maximo: MAX_NOTAS, etiqueta: "las notas", multilinea: true }),
  `Usá hasta ${MAX_NOTAS} caracteres.`,
);
assert.equal(filtrarTextoLibre("línea 1\nlínea 2 😀 <x>", MAX_NOTAS, true), "línea 1\nlínea 2  x");
assert.equal(
  errorTextoLibre("Casa 😀", { obligatorio: true, maximo: MAX_NOTAS, etiqueta: "las notas", multilinea: true }),
  "Usá texto y puntuación común, sin emojis ni < > { } | \\.",
);

assert.equal(errorFinAntesDeInicio("01/08/2026", "31/07/2026"), "La fecha de fin no puede ser anterior al inicio.");
assert.equal(errorFinAntesDeInicio("01/08/2026", "01/08/2026"), undefined);
assert.equal(errorSuperficie("0", "Superficie total")?.includes("mayor a 0"), true);
assert.equal(errorCubiertaMayorQueTotal("80", "90"), "La superficie cubierta no puede superar la total.");
assert.equal(errorCubiertaMayorQueTotal("90", "80"), undefined);

const casa = evaluarCaracteristicas({
  tipoInmueble: "casa",
  dormitorios: "100",
  banos: "2",
  ambientes: "4",
  superficieTotal: "80",
  superficieCubierta: "90",
  cochera: false,
});
assert.equal(casa.errores.dormitorios, "Ingresá dormitorios entre 0 y 99.");
assert.equal(casa.errores.superficieCubierta, "La superficie cubierta no puede superar la total.");

const casaOk = evaluarCaracteristicas({
  tipoInmueble: "casa",
  dormitorios: "0",
  banos: "1",
  ambientes: "2",
  superficieTotal: "120,5",
  superficieCubierta: "90",
  cochera: false,
});
assert.equal(Object.keys(casaOk.errores).length, 0);
assert.equal(casaOk.datos.dormitorios, 0);

assert.ok(errorNombre("Juan 3"));
assert.equal(errorNombre("Juan Pérez"), undefined);
assert.equal(errorTelefono("11 4444 5555"), undefined);
assert.equal(errorTelefono("3571123456"), undefined);
assert.equal(errorTelefono("357112345"), "Sin 0 ni 15. Ej.: 3571 123456");
assert.equal(errorTelefono("0357112345"), "Sin 0 ni 15. Ej.: 3571 123456");
assert.equal(errorTelefono("1535711234"), "Sin 0 ni 15. Ej.: 3571 123456");
assert.equal(errorTelefono(""), "Ingresá el teléfono.");
assert.equal(errorTelefono("", false), undefined);
assert.equal(errorDni("30111222"), undefined);
assert.equal(errorDni("3011122"), undefined);
assert.equal(errorDni("301112"), "Ingresá un DNI de 7 u 8 dígitos.");
assert.equal(errorDni(""), "Ingresá un DNI de 7 u 8 dígitos.");
assert.equal(errorDni("", false), undefined);
assert.equal(parseEnteroPositivo("32", 31), null);
assert.equal(parseEnteroPositivo("10", 31), 10);
assert.equal(parseEnteroPositivo("600", 600), 600);
assert.equal(parseEnteroPositivo("601", 600), null);
assert.equal(parseMonto("250.000,50"), 250000.5);
assert.equal(parseMonto("10,5") != null && (parseMonto("10,5") ?? 0) <= MAX_PORCENTAJE, true);

const fichaBase: CamposFichaPropiedad = {
  titulo: "Casa Munro",
  direccion: "Av. Mitre 123",
  tipoInmueble: "casa",
  tipoOperacion: "compra",
  contraparte: "Ana Pérez",
  estadoPropiedad: "en_financiacion",
  moneda: "ARS",
  precio: "150.000",
  entrega: "20.000",
  esFinanciado: true,
  cantidad: "12",
  cuotasYaPagadas: "",
  montoCuota: "10.000",
  fecha: "30/12/2026",
  notas: "Escribano listo.",
  dormitorios: "2",
  banos: "1",
  ambientes: "3",
  superficieTotal: "80",
  superficieCubierta: "70",
  cochera: false,
};

assert.equal(Object.keys(erroresFichaPropiedad(fichaBase, { exigirObligatorios: true, esAlquiler: false })).length, 0);
assert.equal(
  erroresFichaPropiedad({ ...fichaBase, titulo: "1234" }, { exigirObligatorios: true, esAlquiler: false }).titulo,
  "Tiene que incluir al menos una letra.",
);
assert.equal(
  erroresFichaPropiedad({ ...fichaBase, entrega: "200.000" }, { exigirObligatorios: true, esAlquiler: false }).entrega,
  "La entrega no puede superar el precio.",
);
assert.equal(
  erroresFichaPropiedad(
    { ...fichaBase, superficieCubierta: "90" },
    { exigirObligatorios: true, esAlquiler: false },
  ).superficieCubierta,
  "La superficie cubierta no puede superar la total.",
);
assert.equal(
  erroresFichaPropiedad({ ...fichaBase, cantidad: "601" }, { exigirObligatorios: true, esAlquiler: false }).cantidad,
  "Ingresá entre 1 y 600 cuotas.",
);
assert.equal(
  erroresFichaPropiedad({ ...fichaBase, titulo: "Casa @@@" }, { exigirObligatorios: false, esAlquiler: false }).titulo,
  "Usá letras, números, espacios y . , - / ° º.",
);
assert.equal(
  erroresFichaPropiedad({ ...fichaBase, titulo: "" }, { exigirObligatorios: false, esAlquiler: true }).titulo,
  undefined,
);

console.log("verificar-validaciones: ok");
