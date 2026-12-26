import { NBR6118 } from '../core/constants.js';
import { PERFIS_TRELICADA } from './lajes.js';
import { areaAco, fctmMpa } from './resistencia.js';
import { pesoProprioLaje } from './simuladorLaje.js';

/**
 * "Ferro de fora a fora, cruzando os trilhos": ajuda ou não?
 * A laje é calculada como uma grelha: 9 trilhos (vigotas) lado a lado, ligados pela capa, pela malha e pelas
 * nervuras de travamento. O ferro cruzado só reparte o peso entre trilhos vizinhos; quem vence o vão é o ferro
 * que corre no comprimento do trilho.
 * Unidades internas: kN e cm; cargas de entrada em kN/m² (espalhado), kN/m (parede) ou kN (ponto).
 */

export const N_TRILHOS = 9;
export const CENTRO = 4;
const S = 42; // distância entre trilhos, cm
const CONCRETO = 25;
const ECS = (0.85 * 5600 * Math.sqrt(CONCRETO)) / 10; // kN/cm²
const PISO_E_USO = 2.5; // kN/m², o mesmo do simulador de laje
const FYD = 50 / NBR6118.GAMMA_S;

export const PESOS_TRAVAMENTO = {
  parede: { nome: 'Parede em cima de um trilho só', un: 'kg por metro', max: 1500, passo: 10, padrao: 170, titulo: 'Peso da parede (por metro)' },
  ponto: { nome: 'Peso num ponto só (caixa d’água, pilarete)', un: 'kg', max: 3000, passo: 50, padrao: 600, titulo: 'Peso no ponto' },
  espalhado: { nome: 'Peso espalhado por igual (gente, piso)', un: 'kg por m²', max: 1200, passo: 25, padrao: 250, titulo: 'Peso espalhado (por m²)' }
};

export const FERRO_NO_TRILHO = [[0, 'Nenhum a mais'], [8, '1 barra de 8 mm em cada trilho'], [10, '1 barra de 10 mm em cada trilho'], [12.5, '1 barra de 12,5 mm em cada trilho']];

/** NBR 6118: travessa a partir de 4 m de vão, e pelo menos duas acima de 6 m. */
export const travessasDaNorma = vao => (vao > 6 ? 2 : vao > 4 ? 1 : 0);

const inerciaFissurada = (b, d, As) => {
  const n = 21000 / ECS;
  const x = (-n * As + Math.sqrt((n * As) ** 2 + 2 * b * n * As * d)) / b;
  return (b * x ** 3) / 3 + n * As * (d - x) ** 2;
};

// A = D2ᵀ·D2: rigidez à dobra entre trilhos vizinhos, com as pontas livres
const A = Array.from({ length: N_TRILHOS }, () => new Array(N_TRILHOS).fill(0));
for (let i = 1; i < N_TRILHOS - 1; i++) {
  const v = [[i - 1, 1], [i, -2], [i + 1, 1]];
  for (const [a, ca] of v) for (const [b, cb] of v) A[a][b] += ca * cb;
}

function resolver(kL, kT, carga) {
  const n = N_TRILHOS;
  const M = A.map((linha, i) => linha.map((v, j) => v * kT + (i === j ? kL : 0)).concat(carga[i]));
  for (let c = 0; c < n; c++) {
    for (let l = c + 1; l < n; l++) {
      const f = M[l][c] / M[c][c];
      if (f) for (let k = c; k <= n; k++) M[l][k] -= f * M[c][k];
    }
  }
  const w = new Array(n);
  for (let l = n - 1; l >= 0; l--) {
    let s = M[l][n];
    for (let k = l + 1; k < n; k++) s -= M[l][k] * w[k];
    w[l] = s / M[l][l];
  }
  return w;
}

/** params: modeloH, capaCm, vao (m), malha (bool), travessas (0 a 3), extraMm, peso ('parede' | 'ponto' | 'espalhado') */
export function limitesTravamento(params) {
  const perfil = PERFIS_TRELICADA[params.modeloH];
  const capa = params.capaCm || perfil.capaMinCm;
  const alt = perfil.hEnchCm + capa;
  const L = params.vao * 100;
  const pp = pesoProprioLaje({ tipo: 'trelicada', modeloH: params.modeloH, enchimento: 'eps', capaCm: capa });

  // Resistência de cada trilho: a mesma regra de vão do simulador de laje, mais o ferro extra
  const d = alt - 2.5;
  const M0 = (pp + PISO_E_USO) * (S / 100) * (perfil.vaoMaxM ** 2 / 8) * 100; // kN·cm
  const As0 = (M0 * NBR6118.GAMMA_F) / (FYD * 0.9 * d);
  const AsX = params.extraMm ? areaAco(1, params.extraMm) : 0;
  const Madm = (M0 * (As0 + AsX)) / As0;
  const EIL = ECS * inerciaFissurada(S, d, As0 + AsX);

  // Ligação entre trilhos por cm de comprimento: rigidez e momento que ela consegue passar
  const bruta = (ECS * capa ** 3) / 12;
  const comMalha = params.malha || params.travessas > 0;
  const ligaCapa = comMalha
    ? { D: 0.25 * bruta, M: 0.0092 * 60 * 0.9 * (capa / 2) } // tela Q92 no meio da capa
    : { D: 0.15 * bruta, M: (0.35 * (fctmMpa(CONCRETO) / 10) * capa * capa) / 6 }; // só concreto: trinca ao lado do trilho
  const AsT = 2 * areaAco(1, 6.3);
  const posicoes = Array.from({ length: params.travessas }, (_, i) => (i + 1) / (params.travessas + 1));
  const ligaTravessa = { EI: ECS * inerciaFissurada(10, d, AsT), M: AsT * 50 * 0.9 * d };
  const senos = posicoes.map(x => Math.sin(Math.PI * x));

  const base = { params, pp, perfil, alt, L, Madm, Mrup: 1.6 * Madm, EIL, ligaCapa, ligaTravessa, senos, comMalha, posicoes, falhas: [] };
  const ate = (chave, alvo) => {
    if (calcular(base, 0)[chave] > alvo) return 0;
    let lo = 0;
    let hi = 60;
    for (let i = 0; i < 26; i++) {
      const c = (lo + hi) / 2;
      if (calcular(base, c)[chave] > alvo) hi = c;
      else lo = c;
    }
    return lo;
  };
  base.marcos = { folga: ate('uso', 0.95), seguro: ate('uso', 1), colapso: Math.max(0.02, ate('ruptura', 1)) };
  return base;
}

/** Esforço em cada trilho para a carga c (unidade conforme params.peso). */
function calcular(lim, c) {
  const { L, EIL, params } = lim;
  const kL = EIL * (Math.PI / L) ** 4;
  const espalhada = ((lim.pp + (params.peso === 'espalhado' ? c : PISO_E_USO)) * S) / 1e4; // kN/cm em cada trilho
  const Mbase = (espalhada * L * L) / 8;

  let fracao = new Array(N_TRILHOS).fill(0);
  let Mlocal = 0;
  let Mharm = 0;
  if (params.peso !== 'espalhado' && c > 0) {
    // Primeiro harmônico da carga: é a parte que os vizinhos conseguem dividir
    const p = params.peso === 'parede' ? (4 / Math.PI) * (c / 100) : (2 * c) / L;
    const Mtotal = params.peso === 'parede' ? ((c / 100) * L * L) / 8 : (c * L) / 4;
    Mharm = Math.min(Mtotal, p * (L / Math.PI) ** 2);
    Mlocal = Mtotal - Mharm;
    const carga = new Array(N_TRILHOS).fill(0);
    carga[CENTRO] = p;
    // A ligação vai cedendo quando passa do que aguenta: ajusta a rigidez até equilibrar
    let fc = 1;
    let ft = 1;
    for (let it = 0; it < 14; it++) {
      const D = fc * lim.ligaCapa.D + (2 / L) * ft * lim.ligaTravessa.EI * lim.senos.reduce((s, x) => s + x * x, 0);
      const w = resolver(kL, D / S ** 3, carga);
      fracao = w.map(v => (v * kL) / p);
      let curv = 0;
      for (let i = 1; i < N_TRILHOS - 1; i++) curv = Math.max(curv, Math.abs(w[i - 1] - 2 * w[i] + w[i + 1]) / (S * S));
      const exC = (lim.ligaCapa.D * curv) / lim.ligaCapa.M;
      const exT = lim.senos.length ? (lim.ligaTravessa.EI * curv * Math.max(...lim.senos)) / lim.ligaTravessa.M : 0;
      // Capa sem malha não escorrega: depois de trincar, quase não passa mais nada
      const novoC = exC > 1 ? (lim.comMalha ? 1 / exC : Math.max(0.02, 1 / exC ** 3)) : 1;
      const novoT = exT > 1 ? 1 / exT : 1;
      if (Math.abs(novoC - fc) + Math.abs(novoT - ft) < 0.005) break;
      fc = (fc + novoC) / 2;
      ft = (ft + novoT) / 2;
    }
  }
  const M = fracao.map((f, i) => Mbase + f * Mharm + (i === CENTRO ? Mlocal : 0));
  const usos = M.map(m => m / lim.Madm);
  const totalExtra = Mharm + Mlocal;
  return {
    usos,
    uso: Math.max(...usos),
    ruptura: Math.max(...M) / lim.Mrup,
    // quanto do peso concentrado vai para cada trilho (soma 1)
    parte: fracao.map((f, i) => (totalExtra ? (f * Mharm + (i === CENTRO ? Mlocal : 0)) / totalExtra : 0))
  };
}

export function situacaoTravamento(lim, c) {
  const r = calcular(lim, c);
  const { folga, seguro, colapso } = lim.marcos;
  let estado = 'ok';
  if (c >= colapso) estado = 'colapso';
  else if (c > seguro * 1.003 || r.uso > 1.01) estado = 'risco';
  else if (c > folga * 1.003) estado = 'limite';
  return { ...r, estado, carga: c, modo: lim.params.peso };
}

export function explicarTravamento(sit, lim) {
  const { params: p } = lim;
  const pct = Math.round(sit.parte[CENTRO] * 100);
  const cruzado = p.malha || p.travessas > 0;
  const reparte = p.peso !== 'espalhado';
  const divide = reparte
    ? (p.travessas > 0 ? `A travessa divide o peso: o trilho de baixo fica com uns ${pct}% e os vizinhos pegam o resto.`
      : p.malha ? `A malha divide o peso: o trilho de baixo fica com uns ${pct}% e os vizinhos pegam o resto.`
        : `Sem ferro cruzando, o trilho de baixo pega uns ${pct}% do peso praticamente sozinho.`)
    : (cruzado ? 'Com o peso espalhado, todos os trilhos já trabalham iguais. O ferro cruzado não faz a laje aguentar mais aqui, só evita trinca.'
      : 'Com o peso espalhado, todos os trilhos trabalham iguais.');

  if (sit.estado === 'colapso') {
    return { titulo: 'VAI CAIR', texto: reparte
      ? `${divide} Ele parte no meio ${p.travessas > 0 || p.malha ? 'e os vizinhos já estão no limite' : 'e a parede desce junto'}.`
      : 'Peso demais para o vão. Todos os trilhos cedem juntos, e ferro cruzado não evita isso. Precisa de laje mais alta, ferro no comprimento do trilho ou uma viga no meio.' };
  }
  if (sit.estado === 'risco') {
    return { titulo: 'REPROVADA', texto: reparte
      ? `${divide} ${cruzado ? 'Mesmo assim passou do permitido: ponha ferro a mais ao longo dos trilhos, dois trilhos juntos ou uma viga embaixo.' : 'Passou do permitido. Faça a travessa ou ponha dois trilhos juntos embaixo da parede.'}`
      : `${divide} Para aguentar mais, ponha ferro no comprimento do trilho ou use uma laje mais alta.` };
  }
  if (sit.estado === 'limite') return { titulo: 'NO LIMITE', texto: `${divide} Passa, mas sem sobra.` };
  return { titulo: 'CERTO', texto: `${divide} Aguenta com folga.` };
}

/** Solução mais simples que deixa verde: primeiro a travessa, depois ferro no trilho, depois laje mais alta. */
export function travamentoCerto(p, c) {
  const minimo = Math.max(travessasDaNorma(p.vao), p.peso === 'espalhado' ? 0 : 1);
  const modelos = Object.keys(PERFIS_TRELICADA).slice(Object.keys(PERFIS_TRELICADA).indexOf(p.modeloH));
  for (const modeloH of modelos) {
    for (const extraMm of [0, 8, 10, 12.5]) {
      for (let travessas = minimo; travessas <= (p.peso === 'espalhado' ? minimo : 3); travessas++) {
        const mudanca = { modeloH, capaCm: PERFIS_TRELICADA[modeloH].capaMinCm, extraMm, travessas, malha: true };
        if (situacaoTravamento(limitesTravamento({ ...p, ...mudanca }), c).estado === 'ok') return mudanca;
      }
    }
  }
  return null;
}
