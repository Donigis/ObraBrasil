import { classificarCarga } from './simuladorViga.js';

/**
 * Simulador de muro segurando terra (arrimo). Empuxo de Rankine, com e sem água atrás do muro.
 * Exigido: 2,0 contra tombar e 1,5 contra escorregar. Cai quando o fator chega a 1.
 * Tudo por metro de muro, em kN e m. O medidor usa a ALTURA DE TERRA, que é o que se vê na obra.
 */

export const TIPOS_MURO = [
  ['bloco', 'Muro comum de bloco, com coluninhas'],
  ['pedra', 'Muro pesado (pedra ou concreto ciclópico)'],
  ['L', 'Concreto armado em L, com a base para dentro da terra']
];
export const TERRAS = {
  areia: { nome: 'Arenosa ou bem compactada', fi: 32, peso: 18 },
  comum: { nome: 'Comum (mistura de barro e areia)', fi: 28, peso: 18 },
  barro: { nome: 'Barro mole', fi: 22, peso: 17 }
};
export const PESO_ATRAS = [[0, 'Nada, só a terra'], [5, 'Quintal ou carro estacionado'], [15, 'Casa perto do muro']];

const rad = g => (g * Math.PI) / 180;
const AGUA = 10;
export const ALTURA_MAX = 4.5;

/** Fatores de segurança para uma altura de terra h. */
function fatores(p, h) {
  const { fi, peso } = TERRAS[p.terra];
  const ka = Math.tan(rad(45 - fi / 2)) ** 2;
  // Sem dreno, a água da chuva enche atrás do muro e empurra junto com a terra
  const pesoEmp = p.dreno ? peso : peso - AGUA + 1;
  const Ea = 0.5 * ka * pesoEmp * h * h;
  const Es = ka * p.atras * h;
  const Ew = p.dreno ? 0 : 0.5 * AGUA * h * h;
  const E = Ea + Es + Ew;
  const Mtomba = ((Ea + Ew) * h) / 3 + (Es * h) / 2;

  const B = p.base / 100;
  let W = 0;
  let Mseg = 0;
  const soma = (w, x) => { W += w; Mseg += w * x; };
  let quebra = Infinity;

  if (p.tipo === 'bloco') {
    // Baldrame de 30 x 30 + parede de 15 cm com coluninhas de concreto a cada 2,5 m
    soma(0.15 * h * 16, 0.15);
    soma(0.3 * 0.3 * 24, 0.15);
    quebra = (3.4 + 0.15 * h * 16 * 0.05) / Mtomba; // momento que parede + coluninhas aguentam no pé
  } else if (p.tipo === 'pedra') {
    const topo = Math.min(B, 0.4);
    soma(topo * h * 22, B - topo / 2); // parte reta, encostada na terra
    soma(((B - topo) * h * 22) / 2, ((B - topo) * 2) / 3); // parte inclinada, na frente
  } else {
    const t = Math.max(0.15, 0.08 * h);
    const ponta = Math.min(0.25 * B, B - t - 0.05);
    const talao = Math.max(0, B - ponta - t);
    soma(t * h * 25, ponta + t / 2);
    soma(B * 0.25 * 25, B / 2);
    soma(talao * h * peso + talao * p.atras, B - talao / 2); // a própria terra em cima da base segura o muro
  }
  const sub = p.dreno ? 1 : 0.85; // água embaixo alivia o peso
  const atrito = Math.tan(rad(0.85 * fi)); // concreto lançado direto na terra firme
  const enterrado = p.tipo === 'bloco' ? 6 : 2.5; // terra firme na frente do pé, kN (o baldrame fica todo enterrado)
  const tomba = (Mseg * sub + (p.tipo === 'bloco' ? 1.3 : 0)) / Math.max(1e-6, Mtomba);
  const desliza = (W * sub * atrito + enterrado) / Math.max(1e-6, E);
  return { tomba, desliza, quebra, E, agua: Ew / Math.max(1e-6, E) };
}

// Quanto do permitido cada modo já gastou (1 = chegou no permitido)
const usos = f => ({ tomba: 2 / f.tomba, desliza: 1.5 / f.desliza, quebra: 2 / f.quebra });
const pior = o => Object.entries(o).reduce((m, x) => (x[1] > m[1] ? x : m));

/** params: tipo, terra, dreno, base (cm), atras (kN/m²) */
export function limitesMuro(p) {
  const ate = teste => {
    let lo = 0.05;
    let hi = 8;
    if (!teste(lo)) return 0;
    for (let i = 0; i < 40; i++) {
      const h = (lo + hi) / 2;
      if (teste(h)) lo = h;
      else hi = h;
    }
    return lo;
  };
  const maiorUso = h => pior(usos(fatores(p, h)))[1];
  const menorFator = h => { const f = fatores(p, h); return Math.min(f.tomba, f.desliza, f.quebra); };
  const colapso = ate(h => menorFator(h) > 1);
  const marcos = { folga: ate(h => maiorUso(h) <= 0.92), seguro: ate(h => maiorUso(h) <= 1), colapso: Math.max(0.1, colapso) };
  const f = fatores(p, marcos.colapso);
  const modoColapso = Object.entries({ tomba: f.tomba, desliza: f.desliza, quebra: f.quebra }).reduce((m, x) => (x[1] < m[1] ? x : m))[0];
  return { params: p, marcos, modoColapso, falhas: [] };
}

export function situacaoMuro(lim, h) {
  const f = fatores(lim.params, Math.max(0.05, h));
  const [culpado, uso] = pior(usos(f));
  return {
    estado: classificarCarga(h, lim.marcos),
    h, ...f, culpado,
    uso: Math.min(4, uso),
    ruptura: 1 / Math.min(f.tomba, f.desliza, f.quebra),
    modoColapso: lim.modoColapso
  };
}

export function muroCerto(p, h) {
  const tipos = p.tipo === 'bloco' ? ['pedra', 'L'] : [p.tipo];
  for (const tipo of tipos) {
    for (let base = 40; base <= 350; base += 5) {
      const novo = { tipo, base, dreno: true };
      if (situacaoMuro(limitesMuro({ ...p, ...novo }), h).estado === 'ok') return novo;
    }
  }
  return null;
}

export function explicarMuro(sit, lim) {
  const { params: p } = lim;
  const m = v => `${v.toFixed(2).replace('.', ',')} m`;
  const agua = !p.dreno ? ` Mais da metade do empurrão é água presa: o dreno sozinho já alivia muito.` : '';
  if (sit.estado === 'colapso') {
    const porque = {
      tomba: p.tipo === 'bloco' ? 'Muro de bloco foi feito para fechar, não para segurar terra. Ele é leve e fino: gira no pé e tomba de uma vez.' : 'A terra empurra mais do que o peso do muro segura. Ele gira no pé da frente e tomba.',
      desliza: 'O muro não tomba, mas escorrega para a frente inteiro, empurrado pela terra.',
      quebra: 'Muro de bloco foi feito para fechar, não para segurar terra. Ele parte no pé, sem avisar.'
    };
    return { titulo: 'VAI CAIR', texto: porque[sit.modoColapso] + agua };
  }
  if (sit.estado === 'risco') {
    const porque = {
      tomba: p.tipo === 'bloco' ? `Bloco comum segura no máximo uns ${m(lim.marcos.seguro)} de terra nesta situação. Acima disso precisa ser muro de arrimo.` : 'Muro leve ou estreito para essa altura de terra. Está de pé, mas a primeira chuva forte pode tombar.',
      desliza: 'O pé do muro segura pouco: ele pode ir escorregando para a frente. Alargue a base ou enterre mais.',
      quebra: `Bloco comum segura no máximo uns ${m(lim.marcos.seguro)} de terra nesta situação. Acima disso precisa ser muro de arrimo.`
    };
    return { titulo: 'REPROVADO', texto: porque[sit.culpado] + agua };
  }
  if (sit.estado === 'limite') return { titulo: 'NO LIMITE', texto: 'Passa na conta, mas sem sobra. Não ponha aterro, carro nem construção a mais atrás dele.' };
  return { titulo: 'CERTO', texto: p.dreno ? 'O muro segura a terra com folga e a água sai pelo dreno.' : 'Segura com folga, mesmo com a água presa. Ainda assim, faça o dreno: ele evita umidade e trinca.' };
}
