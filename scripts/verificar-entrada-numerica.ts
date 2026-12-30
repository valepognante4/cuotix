import assert from "node:assert/strict";
import {
  formatearNumeroAlSalir,
  limpiarEntradaNumerica,
  LIMITE_MONTO,
  LIMITE_SUPERFICIE,
  maxLengthNumerico,
  sinPuntosDeMiles,
} from "../src/domain/entradaNumerica";

assert.equal(limpiarEntradaNumerica("12a3,4,5", true), "123,45");
assert.equal(limpiarEntradaNumerica("12.345", true), "12345");
assert.equal(limpiarEntradaNumerica("12.5", true), "12,5");
assert.equal(sinPuntosDeMiles("5.000.000"), "5000000");
assert.equal(maxLengthNumerico("5000000", LIMITE_MONTO), 12);
assert.equal(maxLengthNumerico("5000000,5", LIMITE_MONTO), 10);
assert.equal(maxLengthNumerico("1234567", LIMITE_SUPERFICIE), 7);
assert.equal(maxLengthNumerico("1234567,8", LIMITE_SUPERFICIE), 10);
assert.equal(maxLengthNumerico("1234567890123", LIMITE_MONTO), 13);
assert.equal(formatearNumeroAlSalir("5000000", LIMITE_MONTO), "5.000.000");
assert.equal(formatearNumeroAlSalir("5000000,5", LIMITE_MONTO), "5.000.000,5");
assert.equal(formatearNumeroAlSalir("1234567890123", LIMITE_MONTO), "1.234.567.890.123");

console.log("verificar-entrada-numerica: ok");
