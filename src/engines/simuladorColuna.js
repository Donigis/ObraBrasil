import { NBR6118 } from '../core/constants.js';
import { areaAco } from './resistencia.js';
import { classificarCarga } from './simuladorViga.js';

/**
 * Simulador de coluna (pilar): verifica a coluna que a pessoa montou e diz quanto peso ela segura,
 * onde quebra e como quebra. NBR 6118: momento mínimo + 2ª ordem pelo pilar-padrão com curvatura aproximada.
 * Unidades: cm, cm², kN, kN·cm.
 */

const ES = 21000;
const ESTRIBO_MM = 5;
const COBRIMENTO = 3; // pilar em área urbana (CAA II)

export const CARGAS_COLUNA = [
  ['telhado', 'Só o telhado', 3000],
  ['laje', 'Uma laje e o telhado', 12000],
  ['sobrado', 'Sobrado (2 lajes e telhado)', 22000],
  ['tres', '3 andares', 33000]
];

export const ESTADOS_TOPO = { preso: 1, solto: 2 }; // multiplica a altura: topo solto entorta como se fosse o dobro

/** Momento que a seção segura junto com a força N. Devolve -1 quando nem a força sozinha cabe. */
export function momentoComForca({ larg, alt, camadas, fcMpa, fyMpa, N }) {
  const fc = (NBR6118.ALPHA_C * fcMpa) / 10;
  const fy = fyMpa / 10;
  const eps = (x, y) => (x <= alt ? (0.0035 * (x - y)) / x : (0.002 * (x - y)) / (x - (3 / 7) * alt));
  const forca = x => {
    const a = Math.min(alt, NBR6118.LAMBDA * x);
    let F = fc * larg * a;
    let M = F * (alt / 2 - a / 2);
    for (const { y, As } of camadas) {
      let s = Math.max(-fy, Math.min(fy, eps(x, y) * ES));
      if (y < a) s -= fc; // o ferro ocupa o lugar do concreto
      F += As * s;
      M += As * s * (alt / 2 - y);
    }
    return { F, M };
  };
  let lo = 1e-3;
  let hi = 60 * alt;
  if (forca(hi).F < N) return -1;
  for (let i = 0; i < 55; i++) {
    const x = (lo + hi) / 2;
    if (forca(x).F > N) hi = x;
    else lo = x;
  }
  return Math.max(0, forca((lo + hi) / 2).M);
}

/** Posição das barras: metade em cada face comprida, com os cantos sempre ocupados. */
function camadasPorDirecao({ b, h, qtd, phi, As1 }) {
  const dl = COBRIMENTO + ESTRIBO_MM / 10 + phi / 20;
  if (qtd < 2) return { dl, fraca: [], forte: [] };
  const porFace = qtd / 2;
  const fraca = [{ y: dl, As: porFace * As1 }, { y: b - dl, As: porFace * As1 }];
  const forte = Array.from({ length: porFace }, (_, i) => ({
    y: porFace === 1 ? h / 2 : dl + (i * (h - 2 * dl)) / (porFace - 1),
    As: 2 * As1
  }));
  return { dl, fraca, forte };
}

/** Maior força (kN) em que o momento pedido ainda cabe na seção. */
function forcaLimite({ alt, larg, camadas, le, eCarga, fcMpa, fyMpa, gama }) {
  const lambda = (le * Math.sqrt(12)) / alt;
  const Ac = alt * larg;
  const e1 = Math.max(1.5 + 0.03 * alt, eCarga);
  const lambda1 = Math.min(90, Math.max(35, 25 + (12.5 * eCarga) / alt));
  const excentricidade = Nd => {
    if (lambda <= lambda1) return { e1, e2: 0 };
    const nu = Nd / ((Ac * fcMpa) / 10);
    return { e1, e2: ((le * le) / 10) * Math.min(0.005 / alt, 0.005 / (alt * (nu + 0.5))) };
  };
  const cabe = N => {
    const Nd = N * gama;
    const { e2 } = excentricidade(Nd);
    return momentoComForca({ larg, alt, camadas, fcMpa, fyMpa, N: Nd }) >= Nd * (e1 + e2);
  };
  let lo = 0;
  let hi = ((Ac * fcMpa) / 10 + camadas.reduce((s, c) => s + c.As, 0) * 50) / gama;
  for (let i = 0; i < 40; i++) {
    const N = (lo + hi) / 2;
    if (cabe(N)) lo = N;
    else hi = N;
  }
  return { N: lo, lambda, ...excentricidade(lo * gama) };
}

/** params: b, h (cm), L (m), topo, fck, qtd, mm, sEstribo (0 = sem), foraCm (peso fora do centro, na largura menor) */
export function limitesColuna(params) {
  const b = Math.min(params.b, params.h);
  const h = Math.max(params.b, params.h);
  const { L, fck, qtd, mm, sEstribo: s } = params;
  const Ac = b * h;
  const As1 = areaAco(1, mm);
  const As = qtd * As1;
  const le = L * 100 * ESTADOS_TOPO[params.topo || 'preso'];
  const gamaN = b < 19 ? 1.95 - 0.05 * Math.max(b, 10) : 1;
  const pesoProprio = (Ac / 10000) * L * NBR6118.PESO_ESP_CONCRETO;
  const sMax = Math.floor(Math.min(20, b, (12 * mm) / 10) + 1e-9);

  const lados = (camadas, gama, fcMpa, fyMpa) => {
    const comum = { le, fcMpa, fyMpa, gama };
    const fraca = forcaLimite({ ...comum, alt: b, larg: h, camadas: camadas.fraca, eCarga: params.foraCm || 0 });
    const forte = forcaLimite({ ...comum, alt: h, larg: b, camadas: camadas.forte, eCarga: 0 });
    return fraca.N <= forte.N ? fraca : forte;
  };

  const camadas = camadasPorDirecao({ b, h, qtd, phi: mm, As1 });
  const norma = lados(camadas, NBR6118.GAMMA_F * gamaN, fck / NBR6118.GAMMA_C, 500 / NBR6118.GAMMA_S);

  // Na ruptura, ferro comprido entre estribos entorta para fora e para de ajudar
  const seguraFerro = s > 0 ? Math.min(1, (sMax / s) ** 2) : 0;
  const reais = camadasPorDirecao({ b, h, qtd, phi: mm, As1: As1 * seguraFerro });
  const rup = lados(reais, 1, fck, 500);
  const Ecs = (0.85 * 5600 * Math.sqrt(fck)) / 10;
  const euler = (Math.PI ** 2 * 0.4 * Ecs * (h * b ** 3)) / 12 / (le * le);
  const ruptura = Math.min(rup.N * (s > 0 ? 1 : 0.85), euler);

  const falhas = [];
  if (b < 14) falhas.push('fina');
  else if (Ac < 360) falhas.push('pequena');
  if (norma.lambda > 90) falhas.push('esbelta');
  if (qtd === 0) falhas.push('sem_ferro');
  else if (qtd < 4) falhas.push('poucas_barras');
  else if (mm < 10) falhas.push('ferro_fino');
  else if (As < 0.004 * Ac) falhas.push('ferro_minimo');
  if (As > 0.04 * Ac) falhas.push('ferro_demais');
  if (qtd > 0 && s === 0) falhas.push('sem_estribo');
  else if (qtd > 0 && s > sMax) falhas.push('estribo_longe');

  // As,mín = 0,15 Nd/fyd também limita a carga
  const fyd = 50 / NBR6118.GAMMA_S;
  const nMinimo = (As * fyd) / (0.15 * NBR6118.GAMMA_F * gamaN);
  const nNorma = Math.min(norma.N, nMinimo > 0 ? nMinimo : norma.N, 0.95 * ruptura);

  let modoColapso = 'esmagamento';
  if ((params.foraCm || 0) > 2 && rup.e1 > rup.e2) modoColapso = 'lado';
  if (qtd > 0 && seguraFerro < 0.7) modoColapso = 'gaiola';
  if (euler < rup.N || (rup.lambda > 70 && rup.e2 > rup.e1)) modoColapso = 'flambagem';

  const bloqueada = falhas.length > 0;
  const externa = N => Math.max(0, N - pesoProprio);
  const total = { folga: bloqueada ? 0 : 0.95 * nNorma, seguro: bloqueada ? 0 : nNorma, colapso: ruptura };
  // Barras longe do canto precisam de gancho próprio (regra dos 20 diâmetros do estribo)
  const vaoBarras = qtd > 4 ? (h - 2 * camadas.dl) / (qtd / 2 - 1) : 0;

  return {
    params, b, h, Ac, As, le, gamaN, pesoProprio, sMax, falhas, modoColapso, total,
    lambda: norma.lambda, norma: nNorma, ruptura,
    ferroMinimo: 0.004 * Ac,
    precisaGancho: qtd > 4 && vaoBarras > 20 * (ESTRIBO_MM / 10) * 0.999 && qtd / 2 > 2,
    marcos: { folga: externa(total.folga), seguro: externa(total.seguro), colapso: externa(total.colapso) }
  };
}

export function situacaoColuna(lim, nExterna) {
  const N = nExterna + lim.pesoProprio;
  return {
    estado: classificarCarga(N, lim.total),
    nExterna,
    N,
    uso: Math.min(4, N / lim.norma),
    ruptura: N / lim.ruptura,
    modoColapso: lim.modoColapso
  };
}

const FERROS = [[4, 10], [4, 12.5], [6, 10], [6, 12.5], [4, 16], [8, 12.5], [6, 16], [8, 16], [10, 16], [12, 16]];
const TAMANHOS = [[15, 25], [15, 30], [20, 20], [20, 25], [20, 30], [20, 40], [25, 40], [30, 30], [30, 40], [30, 50], [40, 40], [40, 60]];

/** Menor ferro que deixa a coluna verde sem mudar o tamanho. */
export function ferroCertoColuna(params, nExterna) {
  for (const [qtd, mm] of FERROS) {
    const p = { ...params, qtd, mm };
    const sEstribo = Math.max(5, limitesColuna({ ...p, sEstribo: 5 }).sMax);
    const lim = limitesColuna({ ...p, sEstribo });
    if (situacaoColuna(lim, nExterna).estado === 'ok') return { qtd, mm, sEstribo };
  }
  return null;
}

/** Menor coluna comum que fica verde, já com o ferro certo. */
export function colunaCerta(params, nExterna) {
  for (const [b, h] of TAMANHOS) {
    const ferro = ferroCertoColuna({ ...params, b, h }, nExterna);
    // Acima de 2% de ferro, sai mais barato e mais fácil de concretar aumentar a coluna
    if (ferro && ferro.qtd * areaAco(1, ferro.mm) <= 0.02 * b * h) return { b, h, ...ferro };
  }
  return null;
}

/** Quanto cada tamanho comum segura, por altura: base da tabela da tela. */
export function tabelaColunas(params, alturas) {
  return [[15, 25], [15, 30], [20, 20], [20, 30], [20, 40], [30, 30], [30, 40]].map(([b, h]) => {
    const mm = b * h >= 1200 ? 12.5 : 10;
    const qtd = h >= 40 || (b * h * 0.004 > 4 * areaAco(1, mm)) ? 6 : 4;
    const pesos = alturas.map(L => {
      const p = { ...params, b, h, L, qtd, mm, foraCm: 0, topo: 'preso' };
      const lim = limitesColuna({ ...p, sEstribo: limitesColuna({ ...p, sEstribo: 5 }).sMax });
      return { seguroKg: lim.marcos.seguro * 100, sEstribo: lim.sMax };
    });
    return { b, h, qtd, mm, pesos };
  });
}

export function explicarColuna(sit, lim) {
  const { falhas, params: p } = lim;
  const solto = p.topo === 'solto';

  if (sit.estado === 'colapso') {
    const porque = {
      flambagem: solto
        ? 'Alta e fina, com a ponta de cima solta. Ela verga para o lado, quebra perto do pé e tomba.'
        : 'Alta demais para a largura. Ela verga para o lado e parte no MEIO da altura, de uma vez. Mais largura resolve, mais ferro quase não ajuda.',
      esmagamento: 'O concreto não segurou o aperto. Ele esfarela perto do PÉ ou da CABEÇA da coluna e tudo que está em cima desce.',
      gaiola: `${falhas.includes('sem_estribo') ? 'Sem estribo' : 'Com os estribos longe um do outro'}, os ferros abrem para fora entre um estribo e outro, a casca do concreto solta e a coluna desaba.`,
      lado: 'O peso está puxando para um lado. Um lado da coluna esfarela, o outro abre trincas deitadas e ela dobra.'
    };
    return { titulo: 'VAI DESABAR', texto: porque[sit.modoColapso] };
  }

  if (sit.estado === 'risco') {
    const motivos = {
      fina: `Coluna com ${lim.b} cm de largura. A norma não aceita menos de 14 cm: qualquer falha de concretagem já tira a força dela.`,
      pequena: `Coluna pequena demais: ${lim.b}×${lim.h} dá ${Math.round(lim.Ac)} cm² e o mínimo é 360 cm² (15×25, por exemplo).`,
      esbelta: solto
        ? 'Com a ponta de cima solta, ela fica alta e fina demais e pode vergar. Prenda o topo com uma viga ou engrosse a coluna.'
        : 'Alta e fina demais: pode vergar para o lado. Aumente a largura menor ou ponha uma viga no meio da altura.',
      sem_ferro: 'Coluna sem ferro. Qualquer empurrão de lado, vento ou peso fora do centro quebra ela sem avisar.',
      poucas_barras: 'Coluna precisa de pelo menos 4 ferros, um em cada canto.',
      ferro_fino: 'Ferro fino demais. Em coluna o mínimo da norma é 10 mm.',
      ferro_minimo: 'Pouco ferro para o tamanho da coluna (abaixo do mínimo da norma).',
      ferro_demais: 'Ferro demais para o tamanho: não sobra espaço para o concreto e, na emenda, dobra. Aumente a coluna.',
      sem_estribo: 'Coluna sem estribo. Os ferros abrem para fora com o peso e ela desaba de uma vez.',
      estribo_longe: `Estribos longe demais. Com ferro de ${String(p.mm).replace('.', ',')} mm nesta coluna, o máximo é um a cada ${lim.sMax} cm.`
    };
    for (const codigo of Object.keys(motivos)) if (falhas.includes(codigo)) return { titulo: 'REPROVADA', texto: motivos[codigo] };
    return { titulo: 'REPROVADA', texto: sit.modoColapso === 'flambagem'
      ? 'Peso demais para uma coluna tão alta e fina. Está de pé, mas já gastou a margem de segurança. Aumente a largura.'
      : 'Peso demais para essa coluna. Está de pé, mas já gastou a margem de segurança. Aumente o tamanho ou o ferro.' };
  }

  if (sit.estado === 'limite') return { titulo: 'NO LIMITE', texto: 'Passa na conta, mas sem sobra nenhuma. Não suba mais um andar nem ponha caixa d’água em cima dela.' };
  return { titulo: 'CERTO', texto: 'O concreto segura o aperto, os ferros seguram os cantos e os estribos não deixam nada abrir.' };
}
