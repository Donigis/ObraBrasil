import { classificarCarga } from './simuladorViga.js';

/**
 * Simulador de telhado de madeira: cada peça (ripa ou telha, caibro, terça, tesoura) é verificada em separado
 * e a mais fraca manda. Calibrado com as tabelas do IPT de vão máximo de caibros e terças.
 * Cargas em kN/m² (1 kN = 100 kg), medidas em planta; seções em cm; vãos em m.
 */

// adm = tensão admissível na flexão (MPa); E = módulo de elasticidade (MPa), com nós e umidade de obra
export const MADEIRAS = {
  pinus: { nome: 'Pinus ou eucalipto comum', adm: 8.5, E: 7500 },
  A: { nome: 'Peroba-rosa, amendoim, canafístula', adm: 12.5, E: 9500 },
  B: { nome: 'Garapa, angelim, cupiúba', adm: 14.5, E: 11300 },
  C: { nome: 'Anjico-preto, guaratã (mais duras)', adm: 18, E: 14500 }
};

// peso = telha molhada; vaoTelha = maior distância entre terças quando a telha vai direto nelas (sem caibro)
export const TELHAS = {
  romana: { nome: 'Romana, portuguesa ou francesa', peso: 0.58, seca: 0.48, galga: 0.36, minPct: 30 },
  colonial: { nome: 'Colonial ou paulista', peso: 0.83, seca: 0.69, galga: 0.4, minPct: 25 },
  fibrocimento: { nome: 'Fibrocimento 6 mm', peso: 0.24, seca: 0.18, vaoTelha: 1.69, minPct: 10 },
  metalica: { nome: 'Metálica simples', peso: 0.06, seca: 0.05, vaoTelha: 2.0, minPct: 8 },
  sanduiche: { nome: 'Sanduíche (termoacústica)', peso: 0.12, seca: 0.11, vaoTelha: 2.5, minPct: 8 }
};

export const RIPAS = [['1x5', '1 × 5 cm'], ['1.5x5', '1,5 × 5 cm'], ['2.5x5', 'Sarrafo 2,5 × 5 cm']];
export const CAIBROS = [['5x5', '5 × 5 cm'], ['5x6', '5 × 6 cm'], ['5x7', '5 × 7 cm'], ['6x8', '6 × 8 cm']];
export const TERCAS = [['6x8', '6 × 8 cm'], ['6x12', '6 × 12 cm'], ['6x16', '6 × 16 cm'], ['6x20', '6 × 20 cm']];
export const APOIOS_TELHADO = [
  ['tesoura', 'Tesoura completa, com a linha embaixo'],
  ['semlinha', 'Só as pernas, sem a linha (erro comum)'],
  ['parede', 'Terças apoiadas nas paredes ou em pontaletes']
];

const USO = 0.25; // sobrecarga mínima de cobertura, sempre contada
const PESSOA = 1.0; // uma pessoa (kN) em cima do caibro ou da terça
const RUPTURA = 2.5; // a madeira quebra perto de 2,5 vezes a tensão admissível
const MOMENTANEA = 1.2; // carga rápida (pessoa) aceita 20% a mais
const FLUENCIA = 1.45; // com os anos a madeira continua cedendo
const PAREDE_EMPURRAO = 6.0; // empurrão (kN por metro) que derruba uma parede com cinta, travada por outra parede a cada 4 m
const VENTO = 0.67; // temporal de ~120 km/h puxando o telhado para cima

const secao = id => id.split('x').map(Number); // [largura, altura]

/** Peça apoiada nas pontas: devolve o uso para uma carga q (kN/m²), dividido em resistência e flecha. */
function pecaFletida({ nome, b, h, L, faixa, madeira, proprio, comPessoa, kM = 1 / 8, kF = 5 / 384, limFlecha = 200, empena = 1 }) {
  const W = (b * h * h) / 6;
  const I = (b * h ** 3) / 12;
  const { adm, E } = MADEIRAS[madeira];
  const Lcm = L * 100;
  const tensao = M => (M * 100 / W) * 10; // kN·m -> MPa
  const espalhada = q => tensao(kM * ((q + USO) * faixa + proprio) * L * L) / adm;
  const pessoa = q => (comPessoa ? tensao(kM * (q * faixa + proprio) * L * L + (PESSOA * L) / 4) / (adm * MOMENTANEA) : 0);
  const flecha = q => {
    const w = q * faixa + proprio;
    const cm = empena * ((kF * ((w * FLUENCIA + USO * faixa) / 100) * Lcm ** 4) / ((E / 10) * I));
    return { cm, limite: Lcm / limFlecha };
  };
  const resist = q => Math.max(espalhada(q), pessoa(q));
  return {
    nome,
    vao: L,
    uso: q => Math.max(resist(q), flecha(q).cm / flecha(q).limite),
    usoFlecha: q => flecha(q).cm / flecha(q).limite,
    flechaCm: q => flecha(q).cm,
    ruptura: q => resist(q) / RUPTURA
  };
}

/** Maior q em que f(q) <= alvo (f cresce com q). */
function cargaAte(f, alvo) {
  if (f(0) > alvo) return 0;
  let lo = 0;
  let hi = 40;
  for (let i = 0; i < 45; i++) {
    const q = (lo + hi) / 2;
    if (f(q) > alvo) hi = q;
    else lo = q;
  }
  return lo;
}

/**
 * params: telha, madeira, ripa, caibro, terca, espCaibros (m), espTercas (m), vaoTerca (m, entre tesouras),
 *         vao (m, parede a parede), inclinacao (%), apoio, amarrado, tempo ('normal' | 'temporal')
 * Os marcos são o peso em cima do madeiramento (telha + o que mais puserem), em kN/m².
 */
export function limitesTelhado(p) {
  const telha = TELHAS[p.telha];
  const comCaibro = !telha.vaoTelha;
  const [bc, hc] = secao(p.caibro);
  const [bt, ht] = secao(p.terca);
  const dens = 9; // kN/m³
  const trama = comCaibro ? ((bc * hc) / 10000 / p.espCaibros) * dens + 0.03 : 0;
  const pecas = {};

  if (comCaibro) {
    const [er, lr] = secao(p.ripa);
    pecas.ripa = pecaFletida({ nome: 'Ripa', b: lr, h: er, L: p.espCaibros, faixa: telha.galga, madeira: p.madeira, proprio: 0, kM: 1 / 10, kF: 2.6 / 384, limFlecha: 100 });
    pecas.caibro = pecaFletida({ nome: 'Caibro', b: bc, h: hc, L: p.espTercas, faixa: p.espCaibros, madeira: p.madeira, proprio: ((bc * hc) / 10000) * dens, comPessoa: true });
  } else {
    // Vão máximo do fabricante: o uso cresce com o quadrado da distância entre terças
    const r = (p.espTercas / telha.vaoTelha) ** 2;
    const uso = q => r * (q + USO) / (telha.peso + USO);
    pecas.telha = { nome: 'Telha', vao: p.espTercas, uso, usoFlecha: uso, flechaCm: () => null, ruptura: q => uso(q) / RUPTURA };
  }
  pecas.terca = pecaFletida({ nome: 'Terça', b: bt, h: ht, L: p.vaoTerca, faixa: p.espTercas, madeira: p.madeira, proprio: ((bt * ht) / 10000) * dens + trama * p.espTercas, comPessoa: true, empena: ht / bt > 2.2 ? 1.3 : 1 }); // peça alta e estreita, inclinada, empena

  const alturaM = (p.vao / 2) * (p.inclinacao / 100);
  const ang = Math.atan(p.inclinacao / 100);
  const pesoMadeira = trama + ((bt * ht) / 10000 / p.espTercas) * dens + 0.05;
  const noTotal = q => q + USO + pesoMadeira;

  if (p.apoio === 'tesoura') {
    // Tesoura com pernas e linha de 6 x 12 (até 6 m) ou 6 x 16; linha perde parte da seção no encaixe e na emenda
    const hT = p.vao > 6 ? 16 : 12;
    const A = 6 * hT;
    const { adm, E } = MADEIRAS[p.madeira];
    const reacao = q => (noTotal(q) * p.vaoTerca * p.vao) / 2;
    const leCm = (p.espTercas * 100) / Math.cos(ang); // a terça trava a perna em cada encontro
    const lambda = leCm / (0.289 * 6);
    const admPerna = Math.min(adm * 0.75, (Math.PI ** 2 * E) / lambda ** 2 / 2.2);
    const tracao = q => (reacao(q) / Math.tan(ang) / (A * 0.6)) * 10;
    const aperto = q => (reacao(q) / Math.sin(ang) / A) * 10;
    const uso = q => Math.max(tracao(q) / (adm * 0.85), aperto(q) / admPerna);
    pecas.tesoura = { nome: 'Tesoura', vao: p.vao, secao: `6 × ${hT} cm`, uso, usoFlecha: q => uso(q) * 0.7, flechaCm: () => null, ruptura: q => uso(q) / RUPTURA };
  }
  const empurrao = q => (noTotal(q) * p.vao * p.vao) / (8 * Math.max(0.05, alturaM)); // kN por metro de parede
  if (p.apoio === 'semlinha') {
    pecas.parede = { nome: 'Parede', vao: p.vao, uso: q => 1.2 + empurrao(q) / PAREDE_EMPURRAO, usoFlecha: q => empurrao(q) / PAREDE_EMPURRAO, flechaCm: () => null, ruptura: q => empurrao(q) / PAREDE_EMPURRAO };
  }

  const falhas = [];
  if (p.apoio === 'semlinha') falhas.push('sem_linha');
  const lista = Object.entries(pecas);
  const menor = (f, alvo) => Math.min(...lista.map(([, pc]) => cargaAte(q => pc[f](q), alvo)));
  const bloqueado = falhas.length > 0;
  const marcos = {
    folga: bloqueado ? 0 : menor('uso', 0.95),
    seguro: bloqueado ? 0 : menor('uso', 1),
    colapso: Math.max(0.02, menor('ruptura', 1))
  };

  // Vento: o que sobra do puxão depois de descontar o peso próprio (telha seca)
  const puxao = VENTO - 0.9 * (telha.seca + pesoMadeira);
  return { params: p, telha, comCaibro, pecas, pesoMadeira, alturaM, empurrao, falhas, puxao, marcos };
}

/** q = peso da telha molhada + o que mais estiver em cima, em kN/m². */
export function situacaoTelhado(lim, q) {
  const { params: p } = lim;
  const pecas = {};
  let pior = null;
  for (const [id, pc] of Object.entries(lim.pecas)) {
    const uso = Math.min(4, pc.uso(q));
    const ruptura = pc.ruptura(q);
    const estado = ruptura >= 1 ? 'colapso' : uso > 1.003 ? 'risco' : uso > 0.953 ? 'limite' : 'ok';
    pecas[id] = { id, nome: pc.nome, vao: pc.vao, uso, ruptura, usoFlecha: pc.usoFlecha(q), flechaCm: pc.flechaCm(q), estado };
    const nota = uso + (ruptura >= 1 ? 10 + ruptura : 0);
    if (!pior || nota > pior.nota) pior = { id, nota };
  }
  let estado = classificarCarga(q, lim.marcos);
  let modo = pior.id;
  let vento = null;
  if (p.tempo === 'temporal') {
    if (!p.amarrado && lim.puxao > 0.12) vento = 'voa';
    else if (!p.amarrado && lim.puxao > -0.1) vento = 'beirada';
    else vento = 'segura';
  }
  if (estado !== 'colapso' && vento === 'voa') { estado = 'colapso'; modo = 'vento'; }
  else if (vento === 'beirada' && (estado === 'ok' || estado === 'limite')) { estado = 'risco'; modo = 'vento'; }
  return { estado, modo, q, pecas, vento, uso: pecas[pior.id].uso, ruptura: pecas[pior.id].ruptura };
}

/** Troca só as peças fracas, da mais barata para a mais cara. */
export function telhadoCerto(p, extra = 0) {
  const telha = TELHAS[p.telha];
  const q = telha.peso + extra;
  const base = { ...p, apoio: p.apoio === 'semlinha' ? 'tesoura' : p.apoio, amarrado: true, inclinacao: Math.max(p.inclinacao, telha.minPct) };
  const ok = (n, ids) => {
    const sit = situacaoTelhado(limitesTelhado(n), q);
    return ids.every(id => !sit.pecas[id] || sit.pecas[id].estado === 'ok');
  };
  const maiores = (lista, atual) => lista.map(x => x[0]).slice(lista.findIndex(x => x[0] === atual));
  const distancias = (maximo, minimo) => {
    const out = [];
    for (let d = maximo; d >= minimo - 1e-9; d -= 0.1) out.push(+d.toFixed(2));
    return out;
  };

  let novo = null;
  for (const espCaibros of telha.vaoTelha ? [base.espCaibros] : distancias(base.espCaibros, 0.3)) {
    const ripa = maiores(RIPAS, base.ripa).find(r => ok({ ...base, espCaibros, ripa: r }, ['ripa']));
    if (ripa) { novo = { ...base, espCaibros, ripa }; break; }
  }
  if (!novo) return null;

  for (const vaoTerca of distancias(novo.vaoTerca, 1.5)) {
    for (const espTercas of distancias(novo.espTercas, 0.8)) {
      const caibro = maiores(CAIBROS, novo.caibro).find(c => ok({ ...novo, espTercas, caibro: c }, ['caibro', 'telha']));
      if (!caibro) continue;
      const terca = maiores(TERCAS, novo.terca).find(t => ok({ ...novo, vaoTerca, espTercas, caibro, terca: t }, ['terca', 'tesoura']));
      if (terca) {
        const certo = { ...novo, vaoTerca, espTercas, caibro, terca };
        if (situacaoTelhado(limitesTelhado(certo), q).estado === 'ok') return certo;
      }
    }
  }
  return null;
}

/** Maior vão que passa para cada bitola: base da tabela da tela. */
export function vaoMaximoTelhado(p, peca, medida) {
  const q = TELHAS[p.telha].peso;
  const chave = peca === 'caibro' ? 'espTercas' : 'vaoTerca';
  let melhor = null;
  for (let v = 0.5; v <= 6.001; v += 0.05) {
    const lim = limitesTelhado({ ...p, [peca]: medida, [chave]: v, apoio: 'parede' });
    if (!lim.pecas[peca] || lim.pecas[peca].uso(q) > 1) break;
    melhor = v;
  }
  return melhor;
}

export function explicarTelhado(sit, lim) {
  const { params: p, telha } = lim;
  const m = v => `${v.toFixed(2).replace('.', ',')} m`;
  const pc = sit.pecas[sit.modo];

  if (sit.modo === 'vento') {
    return sit.estado === 'colapso'
      ? { titulo: 'O VENTO LEVA', texto: `${telha.nome} é leve: num temporal o vento puxa para cima mais do que ela pesa. Sem parafuso e sem amarrar a madeira na parede, o telhado voa.` }
      : { titulo: 'REPROVADO', texto: 'O peso da telha quase empata com a força do vento. As telhas da beirada e da cumeeira saem primeiro. Amarre essas telhas e prenda a madeira na parede.' };
  }

  if (sit.estado === 'colapso') {
    const porque = {
      ripa: `${p.espCaibros > 0.5 ? `Os caibros estão longe um do outro (${m(p.espCaibros)}).` : 'Peso demais para essa ripa.'} Ela quebra entre um caibro e outro e as telhas despencam.`,
      telha: `${p.espTercas > telha.vaoTelha ? `As terças estão longe uma da outra (${m(p.espTercas)}).` : 'Peso demais para essa telha.'} Ela parte no meio, entre uma terça e outra.`,
      caibro: `O caibro ficou com ${m(p.espTercas)} sem apoio. Ele parte no meio, entre uma terça e outra, e abre um buraco no telhado.`,
      terca: `A terça ficou com ${m(p.vaoTerca)} sem apoio. Ela parte no meio e leva junto os caibros e as telhas daquele pano.`,
      tesoura: 'A tesoura não segurou. A linha de baixo rasga no encaixe ou a perna verga, e o telhado dobra no meio.',
      parede: 'Sem a linha embaixo, as duas pernas abrem como uma escada sem corda. Elas empurram as paredes para fora e o telhado desce no meio.'
    };
    return { titulo: 'VAI CAIR', texto: porque[sit.modo] };
  }

  if (sit.estado === 'risco') {
    if (lim.falhas.includes('sem_linha')) {
      return { titulo: 'REPROVADO', texto: `Falta a linha (a peça deitada que amarra as duas pernas). Cada metro de parede está levando uns ${Math.round(lim.empurrao(sit.q) * 100)} kg de empurrão para fora.` };
    }
    const soBarriga = pc.usoFlecha > 1 && pc.ruptura * RUPTURA <= 1;
    const textos = {
      ripa: 'Ripa fraca para essa distância entre caibros. Junte os caibros (o comum é 50 cm) ou use ripa mais grossa.',
      telha: telha.vaoTelha && `Para essa telha, as terças podem ficar no máximo a ${m(telha.vaoTelha)} uma da outra.`,
      caibro: soBarriga ? 'O caibro não quebra, mas faz barriga e a água passa a voltar por baixo da telha. Junte as terças ou use caibro mais alto.' : 'O caibro está fraco para essa distância entre terças. Uma pessoa pisando no meio pode quebrar. Junte as terças ou use caibro mais alto.',
      terca: soBarriga && pc.flechaCm ? `A terça não quebra, mas embarriga uns ${pc.flechaCm.toFixed(1).replace('.', ',')} cm com o tempo. O telhado fica ondulado e dá goteira.` : 'A terça está fraca para esse vão. Ponha uma tesoura ou um pontalete no meio, ou use terça mais alta.',
      tesoura: 'A tesoura está levando peso demais. Aproxime as tesouras, aumente o caimento ou peça um cálculo para esse vão.'
    };
    return { titulo: 'REPROVADO', texto: textos[sit.modo] };
  }

  if (sit.estado === 'limite') {
    return { titulo: 'NO LIMITE', texto: `Passa na conta, mas sem sobra. A peça mais apertada é ${{ ripa: 'a ripa', telha: 'a telha', caibro: 'o caibro', terca: 'a terça', tesoura: 'a tesoura' }[sit.modo]}. Não ponha placa solar nem caixa d’água nesse telhado.` };
  }
  if (p.inclinacao < telha.minPct) {
    return { titulo: 'AGUENTA, MAS VAI DAR GOTEIRA', texto: `A madeira está certa, mas o caimento de ${p.inclinacao}% é pouco para essa telha. O mínimo é ${telha.minPct}%.` };
  }
  return { titulo: 'CERTO', texto: 'Cada peça está dentro do que aguenta: telha, trama e apoio trabalham com folga.' };
}
