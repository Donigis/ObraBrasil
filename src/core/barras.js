const BARRA_M = 12;
const EMENDA_M = 0.6;

/**
 * Quantas barras de 12 m comprar para cortar `pecas` ferros iguais de `compM` metros.
 * Conta a sobra do corte: de uma barra de 12 m sai só UM ferro de 6,40 m, não quase dois.
 * Ferro maior que 12 m leva emenda.
 */
export function barrasPorCorte(pecas, compM) {
  if (!(pecas > 0) || !(compM > 0)) return 0;
  if (compM > BARRA_M) {
    const emendas = Math.ceil(compM / BARRA_M) - 1;
    return Math.ceil((pecas * (compM + emendas * EMENDA_M)) / BARRA_M);
  }
  return Math.ceil(pecas / Math.floor(BARRA_M / compM + 1e-9));
}