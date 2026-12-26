import { BITOLAS_ACO, NBR6118, alertaFckMinimo } from '../core/constants.js';
import { barrasPorCorte } from '../core/barras.js';
import { limitesColuna } from './simuladorColuna.js';
import { comprasConcreto, sacosParaComprar } from './tracos.js';

/**
 * Motor de Pré-dimensionamento de Fundações (Sapata Isolada, Bloco sobre Brocas, Baldrame)
 * e Pilares de Concreto Armado (NBR 6118:2023 e NBR 6122:2022).
 */

export const SOLOS_PRESET = [
  { id: 'mole',    nome: 'Solo fraco / argila mole (0,10 MPa)',   sigmaMpa: 0.10 },
  { id: 'medio',   nome: 'Solo firme comum de obra (0,20 MPa)',   sigmaMpa: 0.20 },
  { id: 'duro',    nome: 'Solo muito duro / compactado (0,30 MPa)', sigmaMpa: 0.30 },
  { id: 'rochoso', nome: 'Solo pedregoso / rocha alterada (0,45 MPa)', sigmaMpa: 0.45 }
];

export function calcularSapata(params) {
  const Nk = Math.max(20, Number(params.Nk) || 250); // kN (10 kN ≈ 1 tonelada)
  const sigmaMpa = Math.max(0.05, Number(params.sigmaMpa) || 0.20);
  const ap = Math.max(14, Number(params.ap) || 20); // cm
  const bp = Math.max(14, Number(params.bp) || 20); // cm
  const fck = Number(params.fck) || 25;
  const qtd = Math.max(1, Number(params.qtd) || 1);

  // Tensão admissível em kN/cm² (1 MPa = 0.1 kN/cm²)
  const sigmaKnCm2 = sigmaMpa * 0.1;
  // Acréscimo de 5% para peso próprio da sapata + solo sobre as abas
  const areaReqCm2 = (Nk * 1.05) / sigmaKnCm2;

  // Dimensões A e B com balanços iguais (A - ap = B - bp), arredondados de 5 em 5 cm (mín. 60 cm NBR 6122)
  const diff = (ap - bp) / 2;
  const Araw = diff + Math.sqrt(diff * diff + areaReqCm2);
  const A = Math.max(60, Math.ceil(Araw / 5) * 5);
  const B = Math.max(60, Math.ceil((A - ap + bp) / 5) * 5);

  // Critério de sapata rígida (NBR 6118): H >= (A - ap) / 3 e mínimo 35 cm (ancoragem do arranque)
  const hRigida = Math.max((A - ap) / 3, (B - bp) / 3);
  const H = Math.max(35, Math.ceil(hRigida / 5) * 5);
  const h0 = Math.max(15, Math.ceil((H / 3) / 5) * 5);
  const d = H - 5; // cobrimento inferior 5 cm sobre lastro

  // Volume exato por unidade (base retangular h0 + tronco de pirâmide H - h0)
  const S1 = A * B;
  const S2 = (ap + 5) * (bp + 5); // colarinho de 2,5 cm ao redor do pilar
  const volBaseCm3 = S1 * h0;
  const volTroncoCm3 = ((H - h0) / 3) * (S1 + S2 + Math.sqrt(S1 * S2));
  const volUnitM3 = ((volBaseCm3 + volTroncoCm3) / 1e6) * 1.05; // +5% perda
  const volTotalM3 = volUnitM3 * qtd;

  // Lastro de concreto magro (5 cm sob a sapata)
  const volMagroTotalM3 = ((A + 10) / 100) * ((B + 10) / 100) * 0.05 * qtd;

  // Armadura inferior pelo método das bielas (sapata rígida)
  const Nd = Nk * NBR6118.GAMMA_F;
  const fyd = (500 / NBR6118.GAMMA_S) / 10; // kN/cm²
  const Txd = (1.1 * Nd * (A - ap)) / (8 * d);
  const Tyd = (1.1 * Nd * (B - bp)) / (8 * d);

  const AsMinX = 0.0015 * B * H;
  const AsMinY = 0.0015 * A * H;
  const AsX = Math.max(Txd / fyd, AsMinX);
  const AsY = Math.max(Tyd / fyd, AsMinY);

  // Seleciona bitola 8.0, 10.0 ou 12.5 mm com espaçamento prático entre 10 e 18 cm
  const bitolasSap = BITOLAS_ACO.filter(b => b.mm === 8.0 || b.mm === 10.0 || b.mm === 12.5);
  const escolherMalha = (AsReq, larguraCm) => {
    for (const b of bitolasSap) {
      const n = Math.max(4, Math.ceil(AsReq / b.areaCm2));
      const esp = (larguraCm - 10) / (n - 1);
      if (esp >= 10 && esp <= 20) {
        return { bitola: b, qtdBarras: n, espCm: Math.floor(esp), areaEf: n * b.areaCm2 };
      }
    }
    const bMax = bitolasSap[bitolasSap.length - 1];
    const n = Math.max(5, Math.ceil(AsReq / bMax.areaCm2));
    return { bitola: bMax, qtdBarras: n, espCm: Math.max(8, Math.floor((larguraCm - 10) / (n - 1))), areaEf: n * bMax.areaCm2 };
  };

  const malhaX = escolherMalha(AsX, B);
  const malhaY = escolherMalha(AsY, A);

  // Comprimento de cada barra da malha (com dobras de 15 cm nas duas pontas)
  const compBarraXM = (A - 10 + 30) / 100;
  const compBarraYM = (B - 10 + 30) / 100;

  // Arranque do pilar (4 barras Ø10mm com dobra pé de galinha de 25cm + espera de 60cm acima)
  const compArranqueM = (H + 25 + 60) / 100;

  const concreto = comprasConcreto(volTotalM3, fck);
  const magro = comprasConcreto(volMagroTotalM3, 'magro');
  const alertas = [];
  if (sigmaMpa <= 0.12) {
    alertas.push({
      nivel: 'warn',
      pedreiro: `Terreno mole/fraco (${sigmaMpa} MPa)! A sapata ficou grande (${A}×${B} cm). Avalie se não compensa fazer brocas/estacas.`,
      tecnico: `Tensão admissível baixa (σ_adm = ${sigmaMpa} MPa). Avaliar viabilidade de fundação profunda (estacas/tubulões) conforme NBR 6122.`
    });
  }
  if (alertas.length === 0) {
    alertas.push({
      nivel: 'ok',
      pedreiro: `Sapata rígida ${A}×${B} cm com ${H} cm de altura aprovada! Sempre faça 5 cm de concreto magro no fundo da vala antes de apoiar a grade de ferro.`,
      tecnico: `Sapata rígida verificada (H ≥ (A-ap)/3, σ_atuante = ${((Nk * 1.05) / (A * B) * 10).toFixed(3)} MPa ≤ ${sigmaMpa} MPa).`
    });
  }
  const avisoFck = alertaFckMinimo(fck);
  if (avisoFck) alertas.push(avisoFck);

  return {
    tipo: 'sapata',
    entrada: { Nk, sigmaMpa, ap, bp, fck, qtd },
    geometria: { A, B, H, h0, d, sigmaAtuanteMpa: ((Nk * 1.05) / (A * B)) * 10 },
    armadura: { AsX, AsY, malhaX, malhaY, compBarraXM, compBarraYM },
    quantitativos: {
      volUnitM3,
      volTotalM3,
      volMagroTotalM3,
      sacosCimento: sacosParaComprar(concreto.sacosExato + magro.sacosExato),
      areiaM3: +(concreto.areiaM3 + magro.areiaM3).toFixed(2),
      britaM3: +(concreto.britaM3 + magro.britaM3).toFixed(2),
      barrasX12m: barrasPorCorte(malhaX.qtdBarras * qtd, compBarraXM),
      barrasY12m: barrasPorCorte(malhaY.qtdBarras * qtd, compBarraYM),
      barrasArranque12m: barrasPorCorte(4 * qtd, compArranqueM)
    },
    alertas
  };
}

export function calcularBlocoBrocas(params) {
  const numBrocas = Number(params.numBrocas) === 4 ? 4 : Number(params.numBrocas) === 2 ? 2 : 1;
  const diamBrocaCm = Math.max(20, Number(params.diamBrocaCm) || 25);
  const profBrocaM = Math.max(1.5, Number(params.profBrocaM) || 4.0);
  const qtdBlocos = Math.max(1, Number(params.qtdBlocos) || 1);
  const fck = Number(params.fck) || 25;

  // Dimensões usuais do bloco de coroamento (estaca moldada no local: 3 * D entre eixos)
  const distEixosCm = Math.ceil((3 * diamBrocaCm) / 5) * 5;
  const folgaBorda = Math.max(15, Math.ceil((diamBrocaCm * 0.6) / 5) * 5);

  let blocoA = diamBrocaCm + 2 * folgaBorda;
  let blocoB = diamBrocaCm + 2 * folgaBorda;
  if (numBrocas === 2) {
    blocoA = distEixosCm + diamBrocaCm + 2 * folgaBorda;
    blocoB = diamBrocaCm + 2 * folgaBorda;
  } else if (numBrocas === 4) {
    blocoA = distEixosCm + diamBrocaCm + 2 * folgaBorda;
    blocoB = blocoA;
  }
  const blocoH = Math.max(45, Math.ceil((distEixosCm * 0.85) / 5) * 5);

  // Volumes
  const raioM = (diamBrocaCm / 100) / 2;
  const volBrocasUnitM3 = numBrocas * Math.PI * raioM * raioM * profBrocaM * 1.15; // +15% escavação irregular no solo
  const volBlocoUnitM3 = (blocoA / 100) * (blocoB / 100) * (blocoH / 100) * 1.05;
  const volTotalM3 = (volBrocasUnitM3 + volBlocoUnitM3) * qtdBlocos;

  // Aço das brocas (4 barras Ø10mm nos primeiros 2,5m + espiral/estribos Ø5mm c/ 15cm) e gaiola do bloco
  const compAcoBrocaM = Math.min(profBrocaM, 3.0) + 0.5;
  const perimEstBroca = Math.PI * ((diamBrocaCm - 8) / 100) + 0.1;
  const qtdEstBrocas = numBrocas * Math.ceil((compAcoBrocaM * 100) / 15) * qtdBlocos;

  const metrosGaiolaBloco = (6 * ((blocoA + blocoH) / 100) + 6 * ((blocoB + blocoH) / 100)) * qtdBlocos;

  const concreto = comprasConcreto(volTotalM3, fck);

  return {
    tipo: 'broca',
    entrada: { numBrocas, diamBrocaCm, profBrocaM, qtdBlocos, fck },
    geometria: { blocoA, blocoB, blocoH, distEixosCm },
    quantitativos: {
      volBrocasUnitM3,
      volBlocoUnitM3,
      volTotalM3,
      sacosCimento: concreto.sacosCimento,
      areiaM3: concreto.areiaM3,
      britaM3: concreto.britaM3,
      barrasLong10mm12m: barrasPorCorte(numBrocas * 4 * qtdBlocos, compAcoBrocaM) + Math.ceil(metrosGaiolaBloco / 12),
      barrasEst5mm12m: barrasPorCorte(qtdEstBrocas, perimEstBroca)
    },
    alertas: [
      {
        nivel: 'ok',
        pedreiro: `Bloco de ${blocoA}×${blocoB}×${blocoH} cm sobre ${numBrocas} broca(s) de Ø${diamBrocaCm}cm (${profBrocaM}m). Deixe a ponta da broca entrar 5 a 10 cm dentro do bloco e ligue sempre os blocos com viga baldrame!`,
        tecnico: `Bloco rígido sobre ${numBrocas} estaca(s) escavada(s) (espaçamento 3D = ${distEixosCm} cm). Prever vigas de travamento ortogonais (NBR 6122).`
      },
      {
        nivel: 'warn',
        pedreiro: 'Aqui só tem a quantidade de material. Quanto a broca segura depende do chão: veja em Ferramentas, "Sondagem: o que o chão segura".',
        tecnico: 'Este módulo só quantifica. A capacidade de carga da estaca deve ser verificada com SPT (Ferramentas → Sondagem).'
      },
      alertaFckMinimo(fck)
    ].filter(Boolean)
  };
}

export function calcularBaldrame(params) {
  const compM = Math.max(1, Number(params.compM) || 30);
  const bw = Math.max(14, Number(params.bw) || 15);
  const h = Math.max(20, Number(params.h) || 30);
  const fck = Number(params.fck) || 25;

  const volConcretoM3 = (bw / 100) * (h / 100) * compM * 1.08; // +8% perda em vala
  const concreto = comprasConcreto(volConcretoM3, fck);

  // Ferragem usual de baldrame: 4 barras Ø10mm (ou 6 barras se h >= 40cm) + estribo Ø5.0mm c/ 15cm
  const nBarrasLong = h >= 40 ? 6 : 4;
  const barras10mm12m = Math.ceil((nBarrasLong * compM * 1.1) / 12);
  const perimEstM = (2 * (bw - 6) + 2 * (h - 6) + 12) / 100;
  const qtdEstribos = Math.ceil((compM * 100) / 15);
  const barras5mm12m = barrasPorCorte(qtdEstribos, perimEstM);

  // Impermeabilização (topo + 2 laterais até 15 cm de altura) — fundamental contra umidade ascendente!
  const areaImpermM2 = ((bw + 2 * Math.min(h, 15)) / 100) * compM;
  const argPolimericaKg = Math.ceil(areaImpermM2 * 3.5); // ~3,5 kg/m² (3 demãos cruzadas)
  const tintaAsfalticaL = Math.ceil(areaImpermM2 * 0.6); // 2 demãos

  return {
    tipo: 'baldrame',
    entrada: { compM, bw, h, fck },
    quantitativos: {
      volConcretoM3,
      sacosCimento: concreto.sacosCimento,
      areiaM3: concreto.areiaM3,
      britaM3: concreto.britaM3,
      nBarrasLong,
      barras10mm12m,
      qtdEstribos,
      barras5mm12m,
      areaFormaM2: +(2 * (h / 100) * compM).toFixed(2),
      areaImpermM2: +areaImpermM2.toFixed(2),
      argPolimericaKg,
      tintaAsfalticaL
    },
    alertas: [
      {
        nivel: 'warn',
        pedreiro: `NUNCA pule a impermeabilização do baldrame! Passe argamassa polimérica ou tinta asfáltica no topo e nas laterais antes de subir a parede, senão o reboco vai descascar por umidade do chão.`,
        tecnico: `Cobrimento mínimo em contato com solo: 4,0 a 5,0 cm (ou lastro magro + forma). Prever barreira capilar em topo e faces laterais (NBR 9575).`
      },
      alertaFckMinimo(fck)
    ].filter(Boolean)
  };
}

export function calcularPilar(params) {
  const b = Math.max(12, Number(params.b) || 15);
  const h = Math.max(14, Number(params.h) || 30);
  const L = Math.max(2.0, Number(params.L) || 3.0);
  const Nk = Math.max(20, Number(params.Nk) || 280);
  const fck = Number(params.fck) || 25;
  const qtd = Math.max(1, Number(params.qtd) || 1);

  const menorDim = Math.min(b, h);
  const maiorDim = Math.max(b, h);
  const Ac = b * h; // cm²

  // NBR 6118: seção mínima 360 cm² e dimensão mínima 14 cm (com gamma_n se < 19 cm)
  const gammaN = menorDim < 19 ? Math.max(1.0, 1.95 - 0.05 * menorDim) : 1.0;
  const Nd = Nk * NBR6118.GAMMA_F * gammaN;

  const fyd = (500 / NBR6118.GAMMA_S) / 10; // kN/cm²

  // Índice de esbeltez (aproximação pilar birotulado Le = L)
  const lambda = (L * 100 * Math.sqrt(12)) / menorDim;

  const AsMin = Math.max((0.15 * Nd) / fyd, 0.004 * Ac);
  const AsMax = 0.04 * Ac;

  // Barras longitudinais: mínimo Ø10 mm, número par >= 4 (6 se a face maior >= 35 cm).
  // Cada opção passa pela verificação completa: momento mínimo + 2ª ordem (a coluna que verga com o peso).
  const limite = (qtdBarras, mm) => limitesColuna({ b, h, L, topo: 'preso', fck, qtd: qtdBarras, mm, sEstribo: 5, foraCm: 0 });
  const opcoes = [];
  for (const bt of BITOLAS_ACO.filter(x => x.mm >= 10.0 && x.mm <= 20.0)) {
    for (let n = maiorDim >= 35 ? 6 : 4; n <= 12; n += 2) {
      opcoes.push({ bitola: bt, qtdBarras: n, areaEf: n * bt.areaCm2 });
    }
  }
  const pesoDeObra = o => o.areaEf + 0.25 * o.qtdBarras; // menos ferro, mas sem encher de barra fina
  opcoes.sort((x, y) => pesoDeObra(x) - pesoDeObra(y));
  const cabem = opcoes.filter(o => o.areaEf <= AsMax);
  const cargaMax = o => { const l = limite(o.qtdBarras, o.bitola.mm); return l.norma - l.pesoProprio; };
  let escolha = cabem.find(o => o.areaEf >= AsMin * 0.999 && cargaMax(o) >= Nk);
  const passa = Boolean(escolha);
  if (!escolha) escolha = cabem.reduce((m, o) => (!m || o.areaEf > m.areaEf ? o : m), null) || opcoes[0];
  const NkMax = cargaMax(escolha);
  const AsFinal = escolha.areaEf;

  // Estribos de pilar (NBR 6118 item 18.4.3)
  const phiEstMm = escolha.bitola.mm >= 20 ? 6.3 : 5.0;
  const sMax = Math.floor(Math.min(20, menorDim, 12 * (escolha.bitola.mm / 10)));
  const sAdotado = Math.max(8, sMax);

  // Quantitativos
  const volUnitM3 = (Ac / 10000) * L * 1.05;
  const volTotalM3 = volUnitM3 * qtd;
  const concreto = comprasConcreto(volTotalM3, fck);

  const compBarraComEsperaM = L + 0.6; // +60 cm de espera para laje/pilar superior
  const barrasLong12m = barrasPorCorte(escolha.qtdBarras * qtd, compBarraComEsperaM);
  const qtdEstribosUnit = Math.ceil((L * 100) / sAdotado) + 2;
  const perimEstM = (2 * Math.max(6, b - 6) + 2 * Math.max(6, h - 6) + 12) / 100;
  const barrasEst12m = barrasPorCorte(qtdEstribosUnit * qtd, perimEstM);

  // Alertas NBR 6118
  const alertas = [];
  if (menorDim < 14) {
    alertas.push({
      nivel: 'err',
      pedreiro: `PROIBIDO PELA NORMA: Pilar com menos de 14 cm de largura! Aumente para no mínimo 14 ou 15 cm.`,
      tecnico: `Dimensão mínima violada (b = ${menorDim} cm < 14 cm — NBR 6118 item 13.2.3).`
    });
  }
  if (Ac < 360) {
    alertas.push({
      nivel: 'err',
      pedreiro: `Pilar fino demais! A área (largura × comprimento) precisa ser de pelo menos 360 cm² (ex: 15×25 cm ou 20×20 cm). Atual: ${Ac} cm².`,
      tecnico: `Seção transversal Ac = ${Ac} cm² < 360 cm² (mínimo normativo NBR 6118).`
    });
  }
  if (!passa) {
    alertas.push({
      nivel: 'err',
      pedreiro: `Peso demais para esse pilar! Com ${L.toFixed(2).replace('.', ',')} m de altura, ${b}×${h} cm segura no máximo ${(NkMax / 10).toFixed(1).replace('.', ',')} toneladas, mesmo cheio de ferro. Aumente a largura menor do pilar.`,
      tecnico: `N_k = ${Nk} kN > N_k,máx = ${NkMax.toFixed(0)} kN com As = ${escolha.areaEf.toFixed(2)} cm² (limite 4% Ac = ${AsMax.toFixed(2)} cm²), incluindo 2ª ordem local. Aumentar a seção ou o fck.`
    });
  }
  if (lambda > 90) {
    alertas.push({
      nivel: 'err',
      pedreiro: `Pilar muito alto e fino (risco de entortar / flambar)! Engrosse a menor largura do pilar.`,
      tecnico: `Esbeltez excessiva (λ = ${lambda.toFixed(1)} > 90). Aumentar a menor dimensão.`
    });
  } else if (menorDim < 19 && menorDim >= 14) {
    alertas.push({
      nivel: 'warn',
      pedreiro: `Pilar entre 14 e 18 cm: permitido pela norma com reforço automático de segurança já aplicado (${((gammaN - 1) * 100).toFixed(0)}% extra).`,
      tecnico: `Pilar com b < 19 cm: aplicado coeficiente adicional γn = ${gammaN.toFixed(2)} (NBR 6118 Tabela 13.1).`
    });
  }
  if (alertas.length === 0) {
    alertas.push({
      nivel: 'ok',
      pedreiro: `Pilar ${b}×${h} cm aprovado! Use ferro no mínimo 10mm (3/8") e deixe 60 cm de ferro sobrando para cima se houver continuação.`,
      tecnico: `Seção Ac = ${Ac} cm² (≥ 360), λ = ${lambda.toFixed(1)}, taxa ρ = ${((escolha.areaEf / Ac) * 100).toFixed(2)}% dentro dos limites NBR 6118, com 2ª ordem local (pilar-padrão, curvatura aproximada).`
    });
  }
  const avisoFck = alertaFckMinimo(fck);
  if (avisoFck) alertas.push(avisoFck);

  return {
    tipo: 'pilar',
    entrada: { b, h, L, Nk, fck, qtd },
    verificacao: { Ac, gammaN, Nd, lambda, AsMin, AsMax, AsFinal, escolha, phiEstMm, sAdotado },
    quantitativos: {
      volUnitM3,
      volTotalM3,
      sacosCimento: concreto.sacosCimento,
      areiaM3: concreto.areiaM3,
      britaM3: concreto.britaM3,
      barrasLong12m,
      qtdEstribosUnit,
      barrasEst12m,
      areaFormaM2: +(2 * ((b + h) / 100) * L * qtd).toFixed(2)
    },
    alertas
  };
}