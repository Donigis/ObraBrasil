/** Lê um campo numérico: vazio mantém o valor atual e número fora da faixa vai para o limite do campo. */
export function lerNumero(el, atual) {
  const v = Number(el.value);
  if (el.value === '' || !Number.isFinite(v)) return atual;
  const min = el.min === undefined || el.min === '' ? -Infinity : Number(el.min);
  const max = el.max === undefined || el.max === '' ? Infinity : Number(el.max);
  return Math.min(max, Math.max(min, v));
}
