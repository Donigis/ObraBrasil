import { NBR6118, BITOLAS_ACO } from '../core/constants.js';

/**
 * Resistência de seções de concreto armado (NBR 6118) — funções puras.
 * Usadas pelo motor FlexViga, pelo motor de Lajes e pelo Simulador Visual, para que
 * a tabela, os alertas e a animação contem sempre a mesma história.
 * Unidades: cm, cm², kN, kN·cm, MPa nas resistências de entrada e m nos vãos.
 */

const ES = 21000; // módulo do aço, kN/cm²
const EPS_CU = 0.0035; // encurtamento último do concreto

// continua = vão que passa por cima de um pilar numa ponta (2 vãos iguais): 9/128 no vão e 1/8 no apoio
export const COEF_MOMENTO = {
  biapoiada: [{ face: 'inf', c: 1 / 8 }],
  continua: [{ face: 'inf', c: 9 / 128 }, { face: 'sup', c: 1 / 8 }],
  engastada: [{ face: 'inf', c: 1 / 24 }, { face: 'sup', c: 1 / 12 }],
  balanco: [{ face: 'sup', c: 1 / 2 }]
};

/** Cortante máximo = coeficiente × q × L. */
export const COEF_CORTANTE = { biapoiada: 1 / 2, continua: 5 / 8, engastada: 1 / 2, balanco: 1 };

const COEF_FLECHA = { biapoiada: 5 / 384, continua: 1 / 185, engastada: 1 / 384, balanco: 1 / 8 };

export function areaAco(qtd, mm) {
  const b = BITOLAS_ACO.find(item => item.mm === mm);
  return qtd * (b ? b.areaCm2 : (Math.PI * (mm / 10) ** 2) / 4);
}

export function fctmMpa(fck) {
  return 0.3 * Math.pow(fck, 2 / 3);
}

/** Quantas barras cabem lado a lado deixando a brita passar (NBR 6118, 18.3.2.2). */
export function barrasPorCamada({ bw, cobrimento, phiEstriboMm, phiMm, dMaxBritaCm }) {
  const phi = phiMm / 10;
  const util = bw - 2 * cobrimento - 2 * (phiEstriboMm / 10);
  const ah = Math.max(2.0, phi, 1.2 * dMaxBritaCm);
  return Math.max(1, Math.floor((util + ah) / (phi + ah)));
}

/** Altura útil real: distância da borda comprimida até o centro das barras, contando as camadas. */
export function alturaUtilReal({ h, cobrimento, phiEstriboMm, phiMm, qtd, porCamada, dMaxBritaCm }) {
  const phi = phiMm / 10;
  const passo = phi + Math.max(2.0, phi, 0.5 * dMaxBritaCm);
  let soma = 0;
  for (let i = 0; i < qtd; i++) soma += Math.floor(i / Math.max(1, porCamada)) * passo;
  const recuo = qtd > 0 ? soma / qtd : 0;
  return Math.max(3, h - cobrimento - phiEstriboMm / 10 - phi / 2 - recuo);
}

/**
 * Momento que a seção aguenta com o ferro que foi realmente colocado.
 * xdMax = 0,45 no cálculo de norma: acima disso, pôr mais ferro não conta.
 */
export function resistenciaFlexao({ bw, bf = bw, hf = 0, d, dL, As, AsL = 0, fcMpa, fyMpa, xdMax = null }) {
  if (As <= 0) return { M: 0, x: 0, xd: 0, limitado: false };

  const fc = (NBR6118.ALPHA_C * fcMpa) / 10;
  const fy = fyMpa / 10;
  const temMesa = hf > 0 && bf > bw;
  const tensao = eps => Math.max(-fy, Math.min(fy, eps * ES));
  const sigmaS = x => tensao((EPS_CU * (d - x)) / x);
  const sigmaSL = x => tensao((EPS_CU * (x - dL)) / x);

  const concreto = x => {
    const a = NBR6118.LAMBDA * x;
    if (!temMesa || a <= hf) {
      const F = fc * (temMesa ? bf : bw) * a;
      return { F, M: F * (d - a / 2) };
    }
    const F1 = fc * bf * hf;
    const F2 = fc * bw * (a - hf);
    return { F: F1 + F2, M: F1 * (d - hf / 2) + F2 * (d - (a + hf) / 2) };
  };

  // Equilíbrio de forças: a resultante cresce com x, então a bisseção sempre converge
  let lo = 1e-3;
  let hi = 3 * d;
  for (let i = 0; i < 60; i++) {
    const x = (lo + hi) / 2;
    if (concreto(x).F + AsL * sigmaSL(x) - As * sigmaS(x) > 0) hi = x;
    else lo = x;
  }
  let x = (lo + hi) / 2;
  const xdReal = x / d;
  const limitado = xdMax !== null && xdReal > xdMax;
  if (limitado) x = xdMax * d;

  return {
    M: Math.max(0, concreto(x).M + AsL * sigmaSL(x) * (d - dL)),
    x,
    xd: xdReal,
    limitado
  };
}

/** Força cortante que a viga aguenta (Modelo I). rompimento = true tira os coeficientes de segurança. */
export function resistenciaCortante({ bw, d, fck, phiEstriboMm, sEstriboCm, rompimento = false }) {
  const gc = rompimento ? 1 : NBR6118.GAMMA_C;
  const gs = rompimento ? 1 : NBR6118.GAMMA_S;
  const fywk = phiEstriboMm === 5 ? 600 : 500;
  const fyw = Math.min(fywk / gs, rompimento ? 500 : 435) / 10;
  const VR2 = 0.27 * (1 - fck / 250) * (fck / gc / 10) * bw * d;
  const Vc = 0.6 * ((0.7 * fctmMpa(fck)) / gc / 10) * bw * d;
  const Vsw = sEstriboCm > 0 ? (areaAco(2, phiEstriboMm) / sEstriboCm) * 0.9 * d * fyw : 0;
  return { VR2, Vc, Vsw, V: Math.min(VR2, Vc + Vsw) };
}

/** Quanto a viga desce: Branson com a inércia fissurada do ferro real + fluência (×2,3). */
export function calcularFlecha({ bw, h, d, As, L, apoio, fck, qTotal, fator = 1 }) {
  const Ecs = (0.85 * 5600 * Math.sqrt(fck)) / 10; // kN/cm²
  const Ic = (bw * h ** 3) / 12;
  const n = ES / Ecs;
  let I2 = 0.04 * Ic; // sem ferro a viga praticamente não tem rigidez depois de trincar
  if (As > 0) {
    const a = bw / 2;
    const b = n * As;
    const x = (-b + Math.sqrt(b * b + 4 * a * b * d)) / (2 * a);
    I2 = (bw * x ** 3) / 3 + n * As * (d - x) ** 2;
  }

  const cMax = Math.max(...COEF_MOMENTO[apoio].map(s => s.c));
  const Ma = cMax * qTotal * L * L * 100 * fator;
  const Mr = (1.5 * (fctmMpa(fck) / 10) * Ic) / (h / 2);
  let Ieq = Ic;
  if (Ma > Mr) {
    const k = (Mr / Ma) ** 3;
    Ieq = Math.min(Ic, k * Ic + (1 - k) * I2);
  }

  const Lcm = L * 100;
  const imediata = (COEF_FLECHA[apoio] * fator * (qTotal / 100) * Lcm ** 4) / (Ecs * Ieq);
  return {
    imediata,
    total: imediata * 2.3,
    limite: apoio === 'balanco' ? Lcm / 125 : Lcm / 250
  };
}

/** Carga total (kN/m) em que a flecha chega a "vezes" o limite da norma. */
export function cargaParaFlecha(params, vezes = 1) {
  let lo = 0;
  let hi = 2000;
  for (let i = 0; i < 50; i++) {
    const q = (lo + hi) / 2;
    const f = calcularFlecha({ ...params, qTotal: q });
    if (f.total > vezes * f.limite) hi = q;
    else lo = q;
  }
  return (lo + hi) / 2;
}

// Momento de lajes apoiadas nos 4 lados (tabela de Bares, caso 1): µx para ly/lx de 1,00 a 2,00
const BARES_MUY_MAX = 4.27; // momento no outro sentido: quase não muda com o formato, usa o maior
const BARES_MUX = [4.23, 4.62, 5.0, 5.38, 5.75, 6.1, 6.44, 6.77, 7.1, 7.41, 7.72, 7.99, 8.26, 8.5, 8.74, 8.95, 9.16, 9.35, 9.54, 9.73, 9.91];

/**
 * Limites de carga de uma laje maciça (kN/m², já com o peso dela), por faixa de 1 m.
 * O ferro vai nos dois sentidos; ferro2 descreve o do lado maior quando ele é diferente.
 * cura = 1 aos 28 dias; antes disso o concreto e a aderência do ferro ainda são menores.
 */
export function limitesLajeMacica({ lx, ly, espCm, phiMm, espacamentoCm, ferro2 = null, fck, cura = 1 }) {
  const menor = Math.min(lx, ly || lx);
  const maior = Math.max(lx, ly || lx);
  const lambda = maior / menor;
  const coef = lambda > 2 ? 0.125 : BARES_MUX[Math.ceil((lambda - 1) / 0.05 - 1e-9)] / 100;

  const cobrimento = 2.5;
  const fckj = Math.max(5, fck * cura);
  const d = espCm - cobrimento - phiMm / 20;
  const AsReal = (areaAco(1, phiMm) * 100) / espacamentoCm;
  const As = AsReal * Math.pow(cura, 2 / 3);
  const base = { bw: 100, d, dL: cobrimento, As };

  const deNorma = { fcMpa: fckj / NBR6118.GAMMA_C, fyMpa: 500 / NBR6118.GAMMA_S, xdMax: NBR6118.XD_LIMITE_DUCTIL };
  const calc = resistenciaFlexao({ ...base, ...deNorma });
  let norma2 = Infinity; // laje comprida (lado maior > 2x o menor) trabalha num sentido só
  if (lambda <= 2) {
    const { mm, esp } = ferro2 || { mm: phiMm, esp: espacamentoCm };
    const As2 = ((areaAco(1, mm) * 100) / esp) * Math.pow(cura, 2 / 3);
    const d2 = espCm - cobrimento - phiMm / 10 - mm / 20; // essa barra fica por cima da outra
    const M2 = resistenciaFlexao({ ...base, ...deNorma, d: d2, As: As2 }).M;
    norma2 = M2 / 100 / ((BARES_MUY_MAX / 100) * menor * menor) / NBR6118.GAMMA_F;
  }
  const rup = resistenciaFlexao({ ...base, fcMpa: fckj, fyMpa: 500 });
  const Mcr = (1.2 * fctmMpa(fckj) / 10) * (100 * espCm * espCm) / 6;

  // Cortante sem estribo (NBR 6118, 19.4.1)
  const fctk = (0.7 * fctmMpa(fckj)) / 10;
  const k = Math.max(1, 1.6 - d / 100) * (1.2 + 40 * Math.min(0.02, As / (100 * d)));
  const VR1k = 0.25 * fctk * k * 100 * d;

  const porMomento = M => M / 100 / (coef * menor * menor);
  const porCortante = V => V / (menor / 2);
  const flecha = { bw: 100, h: espCm, d, As: AsReal, L: menor, apoio: 'biapoiada', fck: fckj, fator: coef / 0.125 };

  return {
    vaoCalculo: menor,
    norma: Math.min(porMomento(calc.M) / NBR6118.GAMMA_F, porCortante(VR1k / NBR6118.GAMMA_C) / NBR6118.GAMMA_F),
    norma2,
    ruptura: Math.min(porMomento(Math.max(rup.M, Mcr)), porCortante(VR1k)),
    flecha1: cargaParaFlecha(flecha, 1),
    flecha15: cargaParaFlecha(flecha, 1.5),
    flechaEm: q => calcularFlecha({ ...flecha, qTotal: q }),
    ferroMinimoOk: AsReal >= 0.0015 * 100 * espCm,
    AsReal
  };
}
