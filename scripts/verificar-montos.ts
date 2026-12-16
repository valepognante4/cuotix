import { evaluarCaracteristicas } from "../src/domain/caracteristicas";
import { montoAInput, parseMonto } from "../src/domain/format";

function assert(condicion: unknown, mensaje: string): void {
  if (!condicion) throw new Error(mensaje);
}

const casos: Array<[string, number]> = [
  ["150000", 150000],
  ["150000,50", 150000.5],
  ["150.000", 150000],
  ["150.000,50", 150000.5],
];

for (const [texto, esperado] of casos) {
  assert(parseMonto(texto) === esperado, `${texto} debería ser ${esperado} y fue ${parseMonto(texto)}`);
}

assert(parseMonto(montoAInput(150000)) === 150000, "editar 150000 sin cambios tiene que conservar el entero");
assert(parseMonto(montoAInput(150000.5)) === 150000.5, "editar 150000,50 sin cambios tiene que conservar los centavos");
assert(montoAInput(150000) === "150.000", "el entero se muestra con punto de miles");
assert(montoAInput(150000.5) === "150.000,50", "los centavos se muestran con coma");
assert(parseMonto("0") === 0, "la entrega en cero sigue siendo cero");

const terreno = evaluarCaracteristicas({
  tipoInmueble: "terreno",
  dormitorios: "3",
  banos: "2",
  ambientes: "4",
  superficieTotal: "300",
  superficieCubierta: "",
  cochera: false,
});
assert(Object.keys(terreno.errores).length === 0, "un terreno con números en memoria no debería marcar error");
assert(terreno.datos.dormitorios === undefined, "un terreno no guarda dormitorios");
assert(terreno.datos.banos === undefined, "un terreno no guarda baños");
assert(terreno.datos.ambientes === undefined, "un terreno no guarda ambientes");
assert(terreno.datos.superficieTotal === 300, "un terreno sí guarda la superficie");
assert(terreno.datos.tipoInmueble === "terreno", "el tipo terreno se conserva");

const sinTipo = evaluarCaracteristicas({
  tipoInmueble: undefined,
  dormitorios: "",
  banos: "",
  ambientes: "",
  superficieTotal: "",
  superficieCubierta: "",
  cochera: false,
});
assert(sinTipo.datos.tipoInmueble === undefined, "una propiedad vieja queda sin tipo seleccionado");
assert(sinTipo.datos.dormitorios === undefined, "sin datos de dormitorios no se inventa un valor");
assert(sinTipo.datos.cochera === undefined, "la cochera apagada no se escribe");

const casa = evaluarCaracteristicas({
  tipoInmueble: "casa",
  dormitorios: "3",
  banos: "1",
  ambientes: "4",
  superficieTotal: "120,5",
  superficieCubierta: "",
  cochera: true,
});
assert(casa.datos.dormitorios === 3 && casa.datos.banos === 1 && casa.datos.ambientes === 4, "una casa guarda los ambientes");
assert(casa.datos.superficieTotal === 120.5, "la superficie acepta coma decimal");
assert(casa.datos.cochera === true, "la cochera marcada se guarda");

console.log("Montos y características: OK");
