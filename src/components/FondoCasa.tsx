import { Image, StyleSheet, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";

const casaNoche = require("../../assets/casa-noche.jpg");

export function VeloFoto() {
  return (
    <LinearGradient
      pointerEvents="none"
      colors={["rgba(6,10,8,0.94)", "rgba(6,10,8,0.82)", "rgba(6,10,8,0.7)"]}
      locations={[0, 0.32, 1]}
      style={StyleSheet.absoluteFill}
    />
  );
}

export function FondoCasa() {
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <Image
        source={casaNoche}
        style={StyleSheet.absoluteFill}
        resizeMode="cover"
        accessible={false}
        accessibilityIgnoresInvertColors
      />
      <VeloFoto />
    </View>
  );
}
