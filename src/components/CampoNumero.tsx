import { useState } from "react";
import {
  TextInput,
  type KeyboardTypeOptions,
  type StyleProp,
  type TextStyle,
} from "react-native";
import {
  formatearNumeroAlSalir,
  limpiarEntradaNumerica,
  maxLengthNumerico,
  sinPuntosDeMiles,
  type LimiteEntradaNumerica,
} from "../domain/entradaNumerica";

export function CampoNumero({
  valor,
  onChange,
  limite,
  placeholder,
  placeholderTextColor,
  teclado,
  selectTextOnFocus = false,
  secureTextEntry = false,
  cursorColor,
  selectionColor,
  style,
  onFocus,
  onBlur,
  onEndEditing,
  limpiar,
  onAviso,
  avisoSiInvalido,
  formatearAlSalir = true,
}: {
  valor: string;
  onChange: (valor: string) => void;
  limite: LimiteEntradaNumerica;
  placeholder?: string;
  placeholderTextColor?: string;
  teclado?: KeyboardTypeOptions;
  selectTextOnFocus?: boolean;
  secureTextEntry?: boolean;
  cursorColor?: string;
  selectionColor?: string;
  style?: StyleProp<TextStyle>;
  onFocus?: () => void;
  onBlur?: () => void;
  onEndEditing?: () => void;
  limpiar?: (texto: string) => string;
  onAviso?: (aviso: string | undefined) => void;
  avisoSiInvalido?: (texto: string) => string | undefined;
  formatearAlSalir?: boolean;
}) {
  const [enfocado, setEnfocado] = useState(false);
  const permitirComa = limite.maximoDecimales > 0;
  const visible = enfocado && limite.agruparMiles ? sinPuntosDeMiles(valor) : valor;
  const tecladoFinal = teclado ?? (permitirComa ? "decimal-pad" : "number-pad");
  const soloDigitos = /^\d*$/.test(visible);
  const maxLength = limpiar
    ? visible.length === 0 || !soloDigitos
      ? Math.max(24, visible.length)
      : maxLengthNumerico(visible, limite)
    : maxLengthNumerico(visible, limite);

  return (
    <TextInput
      value={visible}
      onChangeText={(texto) => {
        const siguiente = limpiar ? limpiar(texto) : limpiarEntradaNumerica(texto, permitirComa);
        onChange(siguiente);
        if (!limpiar) return;
        if (!texto.trim()) onAviso?.(undefined);
        else onAviso?.(avisoSiInvalido?.(siguiente) ?? (!siguiente ? "Revisá el valor pegado." : undefined));
      }}
      placeholder={placeholder}
      placeholderTextColor={placeholderTextColor}
      keyboardType={tecladoFinal}
      selectTextOnFocus={selectTextOnFocus}
      secureTextEntry={secureTextEntry}
      maxLength={maxLength}
      autoCorrect={false}
      cursorColor={cursorColor}
      selectionColor={selectionColor}
      onFocus={() => {
        setEnfocado(true);
        if (limite.agruparMiles) {
          const sinMiles = sinPuntosDeMiles(valor);
          if (sinMiles !== valor) onChange(sinMiles);
        }
        onFocus?.();
      }}
      onBlur={() => {
        setEnfocado(false);
        if (formatearAlSalir) {
          const formateado = formatearNumeroAlSalir(valor, limite);
          if (formateado !== valor) onChange(formateado);
        }
        onBlur?.();
        onEndEditing?.();
      }}
      style={style}
    />
  );
}
