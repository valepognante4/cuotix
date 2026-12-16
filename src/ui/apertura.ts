type Aviso = () => void;

let lista = false;
const espera: Aviso[] = [];

export function marcarAperturaLista(): void {
  if (lista) return;
  lista = true;
  const pendientes = espera.splice(0);
  pendientes.forEach((aviso) => aviso());
}

export function alTerminarApertura(aviso: Aviso): () => void {
  if (lista) {
    aviso();
    return () => {};
  }
  espera.push(aviso);
  return () => {
    const indice = espera.indexOf(aviso);
    if (indice >= 0) espera.splice(indice, 1);
  };
}
