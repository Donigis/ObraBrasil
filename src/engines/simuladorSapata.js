import { NBR6118 } from '../core/constants.js';
import { areaAco, fctmMpa } from './resistencia.js';
import { SOLOS_PRESET } from './fundacoesPilares.js';
import { classificarCarga } from './simuladorViga.js';

/**
 * Simulador de sapata isolada quadrada: o chão aguenta? a coluna fura? o ferro segura?
 * Solo: pressão admissível (NBR 6122), com ruptura perto de 3 vezes a admissível.
 * Unidades: cm, kN.
 */

export const SOLOS_SIM = [['mole', 'Mole: afunda a bota, argila molhada'], ['medio', 'Firme: comum de obra'], ['duro', 'Muito duro: só sai na picareta'], ['rochoso', 'Pedregoso / rocha alterada']];
export const FERROS_SAPATA = [['0', 'Sem ferro'], ['8-20', '8 mm a cada 20 cm'], ['8-15', '8 mm a cada 15 cm'], ['10-15', '10 mm a cada 15 cm'], ['10-12', '10 mm a cada 12 cm'], ['12.5-12', '12,5 mm a cada 12 cm']];

const FATOR_SOLO = 3;

/** params: lado, H, pilar (cm), solo, ferro ('mm-esp' | '0'), foraCm, fck; barras (opcional) = quantidade já contada */
export function limitesSapata(params) {
  const { lado: A, H, pilar: ap, fck } = params;
  const sigma = SOLOS_PRESET.find(s => s.id === params.solo).sigmaMpa * 0.1; // kN/cm²
  const d = Math.max(5, H - 5);
  const e = params.foraCm || 0;
  const aba = Math.max(0, (A - ap) / 2);

  // Chão: fora do centro, um lado aperta mais e o outro chega a levantar
  const area = A * A;
  const aperto = e <= A / 6 ? 1 + (6 * e) / A : e < A / 2 - 1 ? (2 * A) / (3 * (A / 2 - e)) : 60;
  const soloSeguro = (sigma * area) / (1.05 * aperto);
  const soloRuptura = FATOR_SOLO * soloSeguro;

  // Ferro de baixo (sapata rígida, método das bielas) ou só concreto
  const [mm, esp] = params.ferro === '0' ? [0, 0] : params.ferro.split('-').map(Number);
  const barras = mm ? params.barras || Math.floor((A - 10) / esp) + 1 : 0;
  const As = mm ? barras * areaAco(1, mm) : 0;
  const braco = Math.max(1, A - ap);
  const aco = fy => (As * fy * 8 * d) / (1.1 * braco);
  const concretoPuro = fct => (fct * A * H * H) / 6 / ((braco / 2) ** 2 / (2 * A)); // momento na face do pilar
  const fctk = (0.7 * fctmMpa(fck)) / 10;
  const dobraSeguro = As ? aco(50 / NBR6118.GAMMA_S) / NBR6118.GAMMA_F : concretoPuro(0.3 * fctk) / NBR6118.GAMMA_F;
  const dobraRuptura = Math.max(As ? aco(50) : 0, concretoPuro(fctmMpa(fck) / 10));

  // Coluna furando a sapata (punção), no contorno a uma altura útil da coluna
  const c = ap + 2 * d;
  let furoRuptura = Infinity;
  if (c < A) {
    const rho = Math.max(0.0015, Math.min(0.02, As / (A * d)));
    const tau = (0.18 * Math.min(2, 1 + Math.sqrt(20 / d)) * Math.cbrt(100 * rho * fck) * 2) / 10; // kN/cm²
    furoRuptura = (tau * 4 * c * d) / (1 - (c * c) / area);
  }
  const furoSeguro = furoRuptura / (NBR6118.GAMMA_F * NBR6118.GAMMA_C);

  const hMin = Math.max(30, Math.ceil(braco / 3 / 5) * 5); // sapata rígida: altura de pelo menos 1/3 das abas
  const falhas = [];
  if (A < 60) falhas.push('pequena');
  if (H < Math.max(30, (0.97 * braco) / 3)) falhas.push('baixa');
  if (!mm) falhas.push('sem_ferro');
  else if (As < 0.0015 * A * H * 0.97) falhas.push('ferro_minimo');
  if (e > A / 6) falhas.push('levanta');

  const seguros = { chao: soloSeguro, dobra: dobraSeguro, furo: furoSeguro };
  const rupturas = { chao: soloRuptura, dobra: dobraRuptura, furo: furoRuptura };
  const menor = o => Object.entries(o).reduce((m, x) => (x[1] < m[1] ? x : m));
  const [culpado, norma] = menor(seguros);
  const [modoRuptura, ruptura] = menor(rupturas);
  const bloqueada = falhas.length > 0;
  return {
    params, sigma, d, aba, hMin, As, barras, falhas, culpado, norma, ruptura, seguros, aperto,
    modoColapso: modoRuptura === 'chao' && e > A / 12 ? 'tomba' : modoRuptura,
    marcos: { folga: bloqueada ? 0 : 0.95 * Math.min(norma, ruptura), seguro: bloqueada ? 0 : Math.min(norma, ruptura), colapso: ruptura }
  };
}

export function situacaoSapata(lim, N) {
  const pressao = (N * 1.05 * lim.aperto) / (lim.params.lado ** 2);
  return {
    estado: classificarCarga(N, lim.marcos),
    N,
    pressaoKgCm2: pressao * 100,
    usoSolo: Math.min(4, N / lim.seguros.chao),
    usoDobra: Math.min(4, N / lim.seguros.dobra),
    usoFuro: Math.min(4, N / lim.seguros.furo),
    ruptura: N / lim.ruptura,
    modoColapso: lim.modoColapso
  };
}

export function sapataCerta(p, N) {
  for (let lado = 60; lado <= 300; lado += 5) {
    const H = Math.max(35, Math.ceil((lado - p.pilar) / 3 / 5) * 5); // 35 cm para o ferro da coluna ancorar
    for (const [ferro] of FERROS_SAPATA.slice(1)) {
      const novo = { lado, H, ferro, foraCm: 0 };
      if (situacaoSapata(limitesSapata({ ...p, ...novo }), N).estado === 'ok') return novo;
    }
  }
  return null;
}

/** Lado da sapata para cada chão e cada peso: base da tabela da tela. */
export function tabelaSapatas(p, pesosKn) {
  return SOLOS_SIM.map(([solo, nome]) => ({ nome, lados: pesosKn.map(N => sapataCerta({ ...p, solo }, N)?.lado || null) }));
}

export function explicarSapata(sit, lim) {
  const { falhas, params: p } = lim;
  const chao = `O chão está levando ${sit.pressaoKgCm2.toFixed(1).replace('.', ',')} kg por cm² e o permitido nele é ${(lim.sigma * 100).toFixed(1).replace('.', ',')}.`;
  if (sit.estado === 'colapso') {
    const porque = {
      chao: `${chao} A terra cede, a sapata afunda e a casa trinca na diagonal e desce junto.`,
      tomba: 'O peso está fora do centro. Um lado afunda, o outro levanta e a coluna tomba junto.',
      furo: 'A sapata é baixa demais: a coluna fura o concreto e desce como um prego, arrancando um cone embaixo dela.',
      dobra: `${falhas.includes('sem_ferro') ? 'Sem ferro embaixo' : 'Com pouco ferro embaixo'}, as abas dobram para cima e a sapata racha rente à coluna.`
    };
    return { titulo: 'VAI CEDER', texto: porque[sit.modoColapso] };
  }
  if (sit.estado === 'risco') {
    const motivos = {
      pequena: 'Sapata pequena demais. O mínimo da norma é 60 × 60 cm.',
      baixa: `Sapata baixa demais para esse tamanho: as abas dobram e a coluna pode furar. Use pelo menos ${lim.hMin} cm de altura.`,
      sem_ferro: 'Sapata sem ferro embaixo. O chão empurra as abas para cima e o concreto sozinho racha.',
      ferro_minimo: 'Pouco ferro para esse tamanho de sapata (abaixo do mínimo). Junte mais as barras ou use mais grossas.',
      levanta: 'A coluna está tão fora do centro que um lado da sapata perde o contato com o chão. Centralize ou ligue com uma viga de equilíbrio.'
    };
    if (sit.usoSolo > 1 && !falhas.includes('levanta')) return { titulo: 'REPROVADA', texto: `${chao} Vai afundar aos poucos e trincar a casa. Aumente o lado da sapata.` };
    for (const codigo of Object.keys(motivos)) if (falhas.includes(codigo)) return { titulo: 'REPROVADA', texto: motivos[codigo] };
    return { titulo: 'REPROVADA', texto: lim.culpado === 'furo' ? 'A coluna pode furar a sapata. Aumente a altura dela.' : 'Pouco ferro embaixo para esse peso. Use barras mais grossas ou mais juntas.' };
  }
  if (sit.estado === 'limite') return { titulo: 'NO LIMITE', texto: `${chao} Passa, mas sem sobra. Não suba outro andar em cima dela.` };
  return { titulo: 'CERTO', texto: `${chao} A sapata espalha o peso e não afunda. ${p.foraCm > 0 ? '' : 'Faça 5 cm de concreto magro no fundo da vala antes do ferro.'}`.trim() };
}
