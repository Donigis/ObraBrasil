import { BITOLAS_LONGITUDINAIS, NBR6118 } from '../core/constants.js';
import { fctmMpa } from './resistencia.js';
import { pesoProprioLaje } from './simuladorLaje.js';

/**
 * Ferramentas de projeto: carga no pilar, sondagem SPT, ancoragem, rampa acessível e índices do terreno.
 * Funções puras, em kN, m e cm.
 */

/* ---------- 6) Quanto peso chega no pilar e na fundação ---------- */

const trelicada = (modeloH, capaCm, enchimento) => ({ tipo: 'trelicada', modeloH, capaCm, enchimento });
export const LAJES_CARGA = {
  h8eps: { nome: 'Treliçada H8 com isopor', laje: trelicada('H8', 4, 'eps') },
  h8cer: { nome: 'Treliçada H8 com lajota', laje: trelicada('H8', 4, 'ceramica') },
  h12eps: { nome: 'Treliçada H12 com isopor', laje: trelicada('H12', 4, 'eps') },
  h12cer: { nome: 'Treliçada H12 com lajota', laje: trelicada('H12', 4, 'ceramica') },
  h16eps: { nome: 'Treliçada H16 com isopor', laje: trelicada('H16', 5, 'eps') },
  mac10: { nome: 'Maciça de 10 cm', laje: { tipo: 'macica', espMacicaCm: 10 } },
  mac12: { nome: 'Maciça de 12 cm', laje: { tipo: 'macica', espMacicaCm: 12 } }
};
// Carga de uso, kN/m²
export const USOS = {
  casa: { nome: 'Casa: quartos, sala e cozinha', q: 1.5 },
  servico: { nome: 'Lavanderia e área de serviço', q: 2 },
  escritorio: { nome: 'Escritório', q: 2.5 },
  garagem: { nome: 'Garagem de carros', q: 3 },
  loja: { nome: 'Loja', q: 4 }
};
// Parede pronta, com reboco dos dois lados, kN/m²
export const PAREDES = {
  furado: { nome: 'Tijolo furado, parede de 15 cm', g: 1.9 },
  concreto: { nome: 'Bloco de concreto de 14 cm', g: 2.3 },
  macico: { nome: 'Tijolo maciço, parede de 15 cm', g: 2.8 },
  drywall: { nome: 'Drywall', g: 0.5 }
};
export const COBERTURAS = {
  ceramica: { nome: 'Telhado de telha cerâmica', q: 1.2, laje: false },
  leve: { nome: 'Telhado leve (fibrocimento ou metálica)', q: 0.6, laje: false },
  lajeCeramica: { nome: 'Laje de forro + telha cerâmica', q: 1.2, laje: true },
  lajeLeve: { nome: 'Laje de forro + telhado leve', q: 0.6, laje: true }
};
const REVESTIMENTO = 1.0; // contrapiso, piso e forro
const VIGA_KN_M = 0.15 * 0.4 * NBR6118.PESO_ESP_CONCRETO;

/** Área de influência = ladoX × ladoY: metade da distância até os pilares vizinhos, de cada lado. */
export function calcularCargaPilar(f) {
  const area = f.ladoX * f.ladoY;
  const ppLaje = pesoProprioLaje(LAJES_CARGA[f.laje].laje);
  const cob = COBERTURAS[f.cobertura];
  const viga = (f.ladoX + f.ladoY) * VIGA_KN_M;
  const coluna = (f.b / 100) * (f.h / 100) * f.altura * NBR6118.PESO_ESP_CONCRETO;
  const parede = f.metrosParede * f.altura * PAREDES[f.parede].g;

  const linhas = [];
  // Na laje de forro só sobe gente para manutenção: 1,0 kN/m² e meio revestimento
  const carga = { laje: cob.laje ? area * (ppLaje + 0.5) : 0, uso: area * (cob.q + (cob.laje ? 1 : 0)), viga, parede: 0, coluna };
  linhas.push({ nome: 'Cobertura', ...carga });
  for (let i = f.andares; i >= 1; i--) {
    linhas.push({ nome: `Laje do ${i + 1}º piso`, laje: area * (ppLaje + REVESTIMENTO), uso: area * USOS[f.uso].q, viga, parede, coluna });
  }
  let soma = 0;
  for (const l of linhas) {
    l.total = l.laje + l.uso + l.viga + l.parede + l.coluna;
    soma += l.total;
    l.acumulado = soma;
  }
  // As paredes do térreo não passam pelo pilar: descem pelo baldrame direto na fundação
  const baldrame = (f.ladoX + f.ladoY) * 0.15 * 0.3 * NBR6118.PESO_ESP_CONCRETO;
  return { area, ppLaje, linhas, pilar: soma, terreo: parede + baldrame, fundacao: soma + parede + baldrame };
}

/* ---------- 7) Sondagem SPT: chão para sapata e capacidade de broca ---------- */

// Décourt-Quaresma: C (kPa) na ponta; alfa e beta para estaca escavada sem lama
export const SOLOS_SPT = {
  argila: { nome: 'Argila', C: 120, alfa: 0.85, beta: 0.8 },
  silteArg: { nome: 'Silte argiloso', C: 200, alfa: 0.6, beta: 0.65 },
  silteAre: { nome: 'Silte arenoso', C: 250, alfa: 0.6, beta: 0.65 },
  areia: { nome: 'Areia', C: 400, alfa: 0.5, beta: 0.5 }
};
const TENSAO_CONCRETO = 5000; // kPa: limite de serviço em estaca escavada com pouca ferragem
const media = v => v.reduce((s, x) => s + x, 0) / v.length;

export const lerSpt = texto => String(texto).split(/[^\d]+/).filter(Boolean).map(Number).filter(n => n <= 100).slice(0, 40);

/** Capacidade de uma estaca com comp metros (inteiro). null quando a sondagem não chega um metro abaixo da ponta. */
export function capacidadeEstaca({ golpes, comp, diamCm, soloFuste, soloPonta }) {
  if (comp < 2 || comp + 1 > golpes.length) return null;
  const D = diamCm / 100;
  const Ap = (Math.PI * D * D) / 4;
  const lateral = SOLOS_SPT[soloFuste];
  const ponta = SOLOS_SPT[soloPonta];
  const Np = media([golpes[comp - 2], golpes[comp - 1], golpes[comp]]);
  const Rp = ponta.alfa * ponta.C * Np * Ap;
  // O primeiro metro é terra mexida: não conta no atrito
  let Rl = 0;
  for (let z = 2; z <= comp; z++) Rl += lateral.beta * 10 * (Math.min(15, Math.max(3, golpes[z - 1])) / 3 + 1) * Math.PI * D;
  const criterios = {
    'Global 2,0 (NBR 6122)': (Rl + Rp) / 2,
    'Décourt: 1,3 no atrito e 4 na ponta': Rl / 1.3 + Rp / 4,
    'Escavada: ponta com até 20% da carga': 1.25 * Rl,
    'Concreto da estaca (5 MPa)': TENSAO_CONCRETO * Ap
  };
  const [governa, adm] = Object.entries(criterios).reduce((m, c) => (c[1] < m[1] ? c : m));
  return { comp, Np, Rp, Rl, criterios, governa, adm };
}

export function calcularSondagem(f) {
  const golpes = lerSpt(f.golpes);
  const estacas = [];
  for (let comp = 2; comp <= golpes.length - 1; comp++) {
    estacas.push(capacidadeEstaca({ golpes, comp, diamCm: f.diam, soloFuste: f.soloFuste, soloPonta: f.soloPonta }));
  }
  // Sapata: média dos golpes no apoio e nos 2 m seguintes; regra N/50 (MPa), usada entre 5 e 20 golpes
  const bulbo = golpes.slice(Math.max(0, Math.round(f.apoio) - 1), Math.round(f.apoio) + 2);
  const N = bulbo.length ? media(bulbo) : 0;
  const sapata = { N, golpes: bulbo.length, viavel: N >= 5, sigmaMpa: Math.min(20, N) / 50 };
  const escolhida = estacas.find(e => e.comp === Math.round(f.comp)) || null;
  return { golpes, sapata, estacas, escolhida, quantas: escolhida ? Math.ceil(f.carga / escolhida.adm - 1e-9) : null };
}

/* ---------- 8) Ancoragem e emenda (NBR 6118, 9.4 e 9.5) ---------- */

export const EMENDADAS = { 20: 1.2, 25: 1.4, 33: 1.6, 50: 1.8, 100: 2.0 };
const de5em5 = cm => Math.ceil(cm / 5 - 1e-9) * 5;

export function calcularAncoragem(f) {
  const fctd = (0.7 * fctmMpa(f.fck)) / NBR6118.GAMMA_C;
  const fbd = 2.25 * (f.aderencia === 'ma' ? 0.7 : 1) * fctd; // MPa, barra nervurada até 32 mm
  const fyd = 500 / NBR6118.GAMMA_S;
  const linhas = BITOLAS_LONGITUDINAIS.map(b => {
    const phi = b.mm / 10;
    const lb = Math.max(25 * phi, ((phi / 4) * fyd) / fbd);
    const minimo = Math.max(0.3 * lb, 10 * phi, 10);
    const reta = Math.max(minimo, lb);
    const gancho = Math.max(minimo, 0.7 * lb);
    const a0t = EMENDADAS[f.emendadas] || 2;
    return {
      mm: b.mm,
      pol: b.pol,
      lb,
      reta: de5em5(reta),
      gancho: de5em5(gancho),
      emenda: de5em5(Math.max(0.3 * a0t * lb, 15 * phi, 20, a0t * lb)),
      emendaPilar: de5em5(Math.max(0.6 * lb, 15 * phi, 20, lb))
    };
  });
  return { fctd, fbd, vezes: linhas[2].lb / (linhas[2].mm / 10), linhas };
}

/* ---------- 9) Rampa acessível (NBR 9050) ---------- */

export const CLASSES_RAMPA = [
  { pct: 5, texto: '5% (1:20)', hMax: 1.5, segMax: Infinity },
  { pct: 6.25, texto: '6,25% (1:16)', hMax: 1.0, segMax: Infinity },
  { pct: 8.33, texto: '8,33% (1:12)', hMax: 0.8, segMax: 15 }
];
const PATAMAR = 1.2;

export function calcularRampa({ desnivelCm, espaco }) {
  const H = desnivelCm / 100;
  const opcoes = CLASSES_RAMPA.map(c => {
    const segmentos = Math.max(1, Math.ceil(H / c.hMax - 1e-9));
    const inclinado = c.pct === 8.33 ? H * 12 : H / (c.pct / 100);
    const descansos = (segmentos - 1) * PATAMAR;
    const total = inclinado + descansos + 2 * PATAMAR; // com a área plana do começo e do fim
    return { ...c, segmentos, inclinado, descansos, total, valida: segmentos <= c.segMax, cabe: total <= espaco + 1e-9, cadaCm: (H / segmentos) * 100 };
  });
  const cabem = opcoes.filter(o => o.valida && o.cabe);
  const melhor = cabem[0] || null; // a mais suave que cabe
  return { H, opcoes, melhor, minimo: opcoes[2], reta: Math.max(0, espaco - 2 * PATAMAR) };
}

/* ---------- 10) O que dá para construir no terreno ---------- */

export function calcularTerreno(f) {
  const area = f.frente * f.fundo;
  const largUtil = Math.max(0, f.frente - f.recEsq - f.recDir);
  const compUtil = Math.max(0, f.fundo - f.recFrente - f.recFundo);
  const limites = {
    'Taxa de ocupação': (area * f.to) / 100,
    'Recuos': largUtil * compUtil,
    'Área permeável': area * (1 - f.tp / 100)
  };
  const [governaTerreo, terreo] = Object.entries(limites).reduce((m, l) => (l[1] < m[1] ? l : m));
  const porAndares = terreo * f.andares;
  const porCA = area * f.ca;
  const total = Math.min(porAndares, porCA);
  return {
    area,
    largUtil,
    compUtil,
    limites,
    terreo,
    governaTerreo,
    total,
    governaTotal: porCA < porAndares ? 'Coeficiente de aproveitamento' : 'Número de andares',
    porCA,
    permeavel: (area * f.tp) / 100,
    projeto: f.projTerreo > 0
      ? { to: (f.projTerreo / area) * 100, ca: f.projTotal / area, terreoOk: f.projTerreo <= terreo + 0.005, totalOk: f.projTotal <= porCA + 0.005 }
      : null
  };
}
