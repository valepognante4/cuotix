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
}: {
  valor: string;
  onChange: (valor: string) => void;
  limite: LimiteEntradaNumerica;
  onAviso?: (aviso: string | undefined) => void;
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
}) {
  const [enfocado, setEnfocado] = useState(false);
  const permitirComa = limite.maximoDecimales > 0;
  const visible = enfocado && limite.agruparMiles ? sinPuntosDeMiles(valor) : valor;
  const tecladoFinal = teclado ?? (permitirComa ? "decimal-pad" : "number-pad");

  return (
    <TextInput
      value={visible}
      onChangeText={(texto) => {
        onChange(limpiarEntradaNumerica(texto, permitirComa));
      }}
      placeholder={placeholder}
      placeholderTextColor={placeholderTextColor}
      keyboardType={tecladoFinal}
      selectTextOnFocus={selectTextOnFocus}
      secureTextEntry={secureTextEntry}
      maxLength={maxLengthNumerico(visible, limite)}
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
        const formateado = formatearNumeroAlSalir(valor, limite);
        if (formateado !== valor) onChange(formateado);
        onBlur?.();
        onEndEditing?.();
      }}
      style={style}
    />
  );
}
