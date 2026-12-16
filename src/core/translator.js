import { BITOLAS_ACO, TRACO_RESUMO_FCK } from './constants.js';

/**
 * Traduz termos de engenharia (Modo Técnico) para linguagem direta de canteiro (Modo Pedreiro).
 */

export function formatBitola(mm, mode) {
  const b = BITOLAS_ACO.find(item => item.mm === mm);
  if (!b) return `${mm} mm`;
  return mode === 'pedreiro'
    ? `ferro ${b.mm}mm (${b.pol})`
    : `Ø${b.mm.toFixed(1)} mm (${b.tipo})`;
}

export function formatBarras(qtd, mm, areaEfCm2, mode) {
  const b = BITOLAS_ACO.find(item => item.mm === mm);
  if (mode === 'pedreiro') {
    return `${qtd} barras de ${b ? `${b.mm}mm (${b.pol})` : `${mm}mm`}`;
  }
  return `${qtd} Ø${mm.toFixed(1)} (As,ef = ${areaEfCm2.toFixed(2)} cm²)`;
}

export function describeFck(fck, mode) {
  const info = TRACO_RESUMO_FCK[fck] || TRACO_RESUMO_FCK[25];
  if (mode === 'pedreiro') {
    return {
      titulo: info.tituloPedreiro,
      detalhe: `Traço na betoneira: ${info.latas18L}`
    };
  }
  return {
    titulo: `Concreto C${fck} (fck = ${fck} MPa | fcd = ${(fck / 1.4).toFixed(2)} MPa)`,
    detalhe: `Consumo estimado em obra: ~${info.consumoSacosM3} sacos de 50kg por m³`
  };
}

export function labelFor(mode, pedreiroText, tecnicoText) {
  return mode === 'pedreiro' ? pedreiroText : tecnicoText;
}

export function fmtNum(n, dec = 2) {
  if (!Number.isFinite(n)) return '—';
  return n.toLocaleString('pt-BR', {
    minimumFractionDigits: dec,
    maximumFractionDigits: dec
  });
}