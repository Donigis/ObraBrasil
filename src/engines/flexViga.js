import {
  NBR6118,
  alertaFckMinimo,
  BITOLAS_LONGITUDINAIS,
  BITOLAS_ESTRIBO
} from '../core/constants.js';
import { barrasPorCorte } from '../core/barras.js';
import { COEF_CORTANTE, COEF_MOMENTO, alturaUtilReal, areaAco, calcularFlecha } from './resistencia.js';
import { comprasConcreto } from './tracos.js';

/**
 * Motor Estrutural FlexViga — Dimensionamento de Vigas de Concreto Armado (NBR 6118:2023).
 * Suporta Viga Retangular e Viga T; apoios Biapoiada, Contínua, Bi-engastada e Em Balanço.
 */

function escolherBarras(asNecessarioCm2, bwCm, cobrimentoCm, phiEstriboMm, dMaxBritaCm, minBarras = 2) {
  const larguraUtilCm = bwCm - 2 * cobrimentoCm - 2 * (phiEstriboMm / 10);
  const candidatos = [];

  for (const bitola of BITOLAS_LONGITUDINAIS) {
    const phiCm = bitola.mm / 10;
    const qtd = Math.max(minBarras, Math.ceil(asNecessarioCm2 / bitola.areaCm2));
    if (qtd > 12) continue;

    // Espaçamento horizontal mínimo NBR 6118 (item 18.3.2.2)
    const ahMin = Math.max(2.0, phiCm, 1.2 * dMaxBritaCm);
    const maxPorCamada = Math.max(
      1,
      Math.floor((larguraUtilCm + ahMin) / (phiCm + ahMin))
    );

    const camadas = Math.ceil(qtd / maxPorCamada);
    const cabeEm2Camadas = camadas <= 2 && maxPorCamada >= 2;
    const areaEf = qtd * bitola.areaCm2;
    const excesso = areaEf - asNecessarioCm2;

    const espacoReal =
      qtd <= maxPorCamada && qtd > 1
        ? (larguraUtilCm - qtd * phiCm) / (qtd - 1)
        : maxPorCamada > 1
          ? (larguraUtilCm - maxPorCamada * phiCm) / (maxPorCamada - 1)
          : 0;

    candidatos.push({
      bitola,
      qtd,
      areaEf,
      excesso,
      camadas,
      maxPorCamada,
      cabeEm2Camadas,
      ahMin,
      espacoReal,
      pesoPorMetro: qtd * bitola.pesoKgM
    });
  }

  // Prioriza combinações que cabem em 1 camada (ou até 2) com menor desperdício de aço
  candidatos.sort((a, b) => {
    if (a.cabeEm2Camadas !== b.cabeEm2Camadas) return a.cabeEm2Camadas ? -1 : 1;
    if (a.camadas !== b.camadas) return a.camadas - b.camadas;
    return a.areaEf - b.areaEf;
  });

  return candidatos[0] || {
    bitola: BITOLAS_LONGITUDINAIS[BITOLAS_LONGITUDINAIS.length - 1],
    qtd: Math.max(2, Math.ceil(asNecessarioCm2 / 4.909)),
    areaEf: Math.max(2, Math.ceil(asNecessarioCm2 / 4.909)) * 4.909,
    camadas: 3,
    maxPorCamada: 2,
    cabeEm2Camadas: false,
    ahMin: 2.5,
    espacoReal: 0,
    pesoPorMetro: 10
  };
}

function dimensionarFlexaoSecao({ MdKnCm, bCm, hCm, dCm, dLinhaCm, fcdKnCm2, fydKnCm2, isVigaT, bfCm, hfCm, bwCm }) {
  if (MdKnCm <= 0.001) {
    return {
      As: 0,
      AsLinha: 0,
      x: 0,
      xd: 0,
      dominio: 'Mínima / Construtiva',
      mesaSuficiente: true,
      precisaArmaduraDupla: false,
      esmagamentoFlexao: false
    };
  }

  const alphaC = NBR6118.ALPHA_C;
  const lambda = NBR6118.LAMBDA;
  const xdLim = NBR6118.XD_LIMITE_DUCTIL;

  // Se for Viga T sob momento positivo, testa se a linha neutra cai na mesa (0.8*x <= hf)
  if (isVigaT && bfCm > bwCm && hfCm > 0) {
    const kmdMesa = MdKnCm / (bfCm * dCm * dCm * alphaC * fcdKnCm2);
    if (2 * kmdMesa < 1) {
      const xdMesa = 1.25 * (1 - Math.sqrt(1 - 2 * kmdMesa));
      const xMesa = xdMesa * dCm;
      if (lambda * xMesa <= hfCm && xdMesa <= xdLim) {
        const z = dCm - 0.4 * xMesa;
        const As = MdKnCm / (z * fydKnCm2);
        return {
          As,
          AsLinha: 0,
          x: xMesa,
          xd: xdMesa,
          dominio: classificarDominio(xdMesa),
          mesaSuficiente: true,
          precisaArmaduraDupla: false,
          esmagamentoFlexao: false
        };
      }
    }

    // Viga T baixa: no limite x/d = 0,45 a compressão ainda não saiu da mesa -> retangular de largura bf
    if (lambda * xdLim * dCm <= hfCm) {
      return {
        ...calcularRetangular(MdKnCm, bfCm, dCm, dLinhaCm, fcdKnCm2, fydKnCm2),
        mesaSuficiente: true
      };
    }

    // Linha neutra na nervura: parcela das abas (Md1) + parcela da nervura (Md2)
    const Md1 = alphaC * fcdKnCm2 * (bfCm - bwCm) * hfCm * (dCm - 0.5 * hfCm);
    const As1 = Md1 / ((dCm - 0.5 * hfCm) * fydKnCm2);
    const Md2 = Math.max(0, MdKnCm - Md1);

    const resNervura = calcularRetangular(Md2, bwCm, dCm, dLinhaCm, fcdKnCm2, fydKnCm2);
    return {
      ...resNervura,
      As: As1 + resNervura.As,
      mesaSuficiente: false
    };
  }

  return {
    ...calcularRetangular(MdKnCm, bCm, dCm, dLinhaCm, fcdKnCm2, fydKnCm2),
    mesaSuficiente: true
  };
}

function calcularRetangular(MdKnCm, bCm, dCm, dLinhaCm, fcdKnCm2, fydKnCm2) {
  const alphaC = NBR6118.ALPHA_C;
  const xdLim = NBR6118.XD_LIMITE_DUCTIL;
  const kmd = MdKnCm / (bCm * dCm * dCm * alphaC * fcdKnCm2);

  // Momento limite no limite dúctil (x/d = 0.45)
  const kmdLim = 0.8 * xdLim * (1 - 0.4 * xdLim); // ~0.2952
  const MdLim = kmdLim * bCm * dCm * dCm * alphaC * fcdKnCm2;

  if (kmd <= kmdLim) {
    const xd = 1.25 * (1 - Math.sqrt(Math.max(0, 1 - 2 * kmd)));
    const x = xd * dCm;
    const z = dCm - 0.4 * x;
    const As = MdKnCm / (z * fydKnCm2);
    return {
      As,
      AsLinha: 0,
      x,
      xd,
      dominio: classificarDominio(xd),
      precisaArmaduraDupla: false,
      esmagamentoFlexao: false
    };
  }

  // Acima de x/d = 0.45 -> Armadura Dupla (limita x/d em 0.45 e absorve deltaM com As')
  const xdSemDupla = 2 * kmd < 1 ? 1.25 * (1 - Math.sqrt(1 - 2 * kmd)) : 0.99;
  const xLim = xdLim * dCm;
  const zLim = dCm - 0.4 * xLim;
  const As1 = MdLim / (zLim * fydKnCm2);

  const deltaM = MdKnCm - MdLim;
  const bracoDupla = Math.max(2, dCm - dLinhaCm);
  const As2 = deltaM / (bracoDupla * fydKnCm2);

  // Deformação na armadura comprimida (eps_cu = 3.5‰)
  const epsSLinha = 0.0035 * ((xLim - dLinhaCm) / xLim);
  const sigmaSLinha = Math.min(fydKnCm2, Math.max(0, epsSLinha * 21000)); // Es = 21000 kN/cm²
  const AsLinha = sigmaSLinha > 1 ? deltaM / (bracoDupla * sigmaSLinha) : As2;

  const esmagamentoFlexao = kmd > 0.42 || xdSemDupla > 0.75;

  return {
    As: As1 + As2,
    AsLinha,
    x: xLim,
    xd: xdSemDupla,
    dominio: esmagamentoFlexao ? 'Domínio 4 (Ruptura frágil — aumentar altura!)' : 'Domínio 3/4 (Armadura dupla aplicada)',
    precisaArmaduraDupla: true,
    esmagamentoFlexao
  };
}

function classificarDominio(xd) {
  if (xd <= NBR6118.XD_DOMINIO_2_3) return 'Domínio 2 (Dúctil — aço alonga bem)';
  if (xd <= NBR6118.XD_LIMITE_DUCTIL) return 'Domínio 3 (Dúctil dentro do limite x/d ≤ 0,45)';
  if (xd <= NBR6118.XD_DOMINIO_3_4) return 'Domínio 3 (Acima do limite dúctil 0,45)';
  return 'Domínio 4 (Frágil — esmagamento do concreto)';
}

export function calcularFlexViga(params) {
  const tipoSecao = params.tipoSecao === 'T' ? 'T' : 'retangular';
  const bw = Math.max(12, Number(params.bw) || 15);
  const h = Math.max(20, Number(params.h) || 40);
  const hf = tipoSecao === 'T' ? Math.min(h - 5, Math.max(7, Number(params.hf) || 10)) : 0;
  const L = Math.max(0.5, Number(params.L) || 4.0);
  const apoio = COEF_MOMENTO[params.apoio] ? params.apoio : 'biapoiada';
  // Mesa colaborante: no máximo 0,10a para cada lado da nervura (NBR 6118, 14.6.2.2)
  const distMomentosNulos = { biapoiada: 1, continua: 0.75, engastada: 0.6, balanco: 2 }[apoio] * L * 100;
  const bfPedida = tipoSecao === 'T' ? Math.max(bw, Number(params.bf) || bw + 30) : bw;
  const bf = Math.min(bfPedida, Math.floor(bw + 0.2 * distMomentosNulos));
  const fck = Number(params.fck) || 25;
  const caa = Number(params.caa) || 2;
  const acoLong = 'CA-50'; // barra de 8 mm para cima só se vende em CA-50
  const phiEstriboMm = Number(params.phiEstribo) === 6.3 ? 6.3 : 5.0;
  const dMaxBritaCm = Number(params.brita) === 2 ? 2.5 : 1.9;
  const somarPesoProprio = params.somarPesoProprio !== false;
  const qExterna = Math.max(0.5, Number(params.qCarga) || 15);

  const cobrimento = (NBR6118.COBRIMENTO_VIGA_CM[caa] || NBR6118.COBRIMENTO_VIGA_CM[2]).cm;

  // Área da seção transversal (cm²) e peso próprio (kN/m)
  const areaSecaoCm2 = tipoSecao === 'T'
    ? bw * h + (bf - bw) * hf
    : bw * h;
  const pesoProprioKnM = (areaSecaoCm2 / 10000) * NBR6118.PESO_ESP_CONCRETO;
  const qTotal = somarPesoProprio ? qExterna + pesoProprioKnM : qExterna;

  // Esforços característicos (kN·m e kN)
  const momento = face => (COEF_MOMENTO[apoio].find(s => s.face === face)?.c || 0) * qTotal * L * L;
  const MkPos = momento('inf');
  const MkNeg = momento('sup');
  const Vk = COEF_CORTANTE[apoio] * qTotal * L;

  const MdPos = MkPos * NBR6118.GAMMA_F;
  const MdNeg = MkNeg * NBR6118.GAMMA_F;
  const Vd = Vk * NBR6118.GAMMA_F;

  // Resistências de cálculo (kN/cm²)
  const fcd = (fck / NBR6118.GAMMA_C) / 10;
  const fyd = (500 / NBR6118.GAMMA_S) / 10;

  // Altura útil: parte de uma estimativa (barra de 20 mm em 1 camada) e desce até bater
  // com as barras e camadas realmente escolhidas. Sem isso, 2 camadas saíam com ferro a menos.
  let dLinha = cobrimento + phiEstriboMm / 10 + 0.8;
  let d = Math.max(10, h - cobrimento - phiEstriboMm / 10 - 1.0);

  // Armaduras mínima e máxima NBR 6118
  const rhoMin = NBR6118.RHO_MIN[fck] || 0.0015;
  const AsMin = rhoMin * bw * h;
  const AsMax = 0.04 * areaSecaoCm2;

  const dimensionar = () => {
    // 1) Flexão Positiva (tração embaixo)
    const flexPos = dimensionarFlexaoSecao({
      MdKnCm: MdPos * 100,
      bCm: bw,
      hCm: h,
      dCm: d,
      dLinhaCm: dLinha,
      fcdKnCm2: fcd,
      fydKnCm2: fyd,
      isVigaT: tipoSecao === 'T',
      bfCm: bf,
      hfCm: hf,
      bwCm: bw
    });

    // 2) Flexão Negativa (tração em cima — mesa tracionada não ajuda na compressão)
    const flexNeg = dimensionarFlexaoSecao({
      MdKnCm: MdNeg * 100,
      bCm: bw,
      hCm: h,
      dCm: d,
      dLinhaCm: dLinha,
      fcdKnCm2: fcd,
      fydKnCm2: fyd,
      isVigaT: false,
      bfCm: bw,
      hfCm: 0,
      bwCm: bw
    });

    // Armadura inferior final (inclui eventual As' vinda do momento negativo)
    const AsInfCalc = Math.max(
      MkPos > 0 ? Math.max(flexPos.As, AsMin) : 0.62, // porta-estribo mínimo em balanço (2Ø6.3/8)
      flexNeg.AsLinha
    );

    // Armadura superior final (inclui eventual As' vinda do momento positivo ou porta-estribo)
    const AsSupCalc = Math.max(
      MkNeg > 0 ? Math.max(flexNeg.As, AsMin) : 1.0, // porta-estribo padrão (mín. 2Ø8)
      flexPos.AsLinha
    );

    const detInf = escolherBarras(AsInfCalc, bw, cobrimento, phiEstriboMm, dMaxBritaCm, 2);
    const detSup = escolherBarras(AsSupCalc, bw, cobrimento, phiEstriboMm, dMaxBritaCm, 2);
    return { flexPos, flexNeg, detInf, detSup };
  };

  const dReal = det => alturaUtilReal({
    h, cobrimento, phiEstriboMm, phiMm: det.bitola.mm, qtd: det.qtd, porCamada: det.maxPorCamada, dMaxBritaCm
  });

  let { flexPos, flexNeg, detInf, detSup } = dimensionar();
  for (let i = 0; i < 12; i++) {
    const dInf = dReal(detInf);
    const dSup = dReal(detSup);
    const dNovo = Math.min(d, MkPos > 0 ? dInf : d, MkNeg > 0 ? dSup : d);
    const usaDupla = flexPos.precisaArmaduraDupla || flexNeg.precisaArmaduraDupla;
    const dLinhaNovo = usaDupla ? Math.max(dLinha, h - (MkNeg > 0 ? dInf : dSup)) : dLinha;
    if (dNovo > d - 0.01 && dLinhaNovo < dLinha + 0.01) break;
    d = dNovo;
    dLinha = dLinhaNovo;
    ({ flexPos, flexNeg, detInf, detSup } = dimensionar());
  }

  // 3) Armadura de Pele (obrigatória pela NBR 6118 quando h > 60 cm)
  let pele = { necessaria: false, asPorFace: 0, qtdPorFace: 0, bitolaMm: 8.0, espacamentoCm: 0 };
  if (h > 60) {
    const asFace = Math.min(0.001 * bw * h, 5.0 * (h / 100));
    const bitolaPele = BITOLAS_LONGITUDINAIS.find(b => b.mm === 8.0);
    const nPorFace = Math.max(2, Math.ceil(asFace / bitolaPele.areaCm2), Math.floor((h - 20) / 20));
    const esp = (h - 2 * cobrimento - 10) / (nPorFace + 1);
    pele = {
      necessaria: true,
      asPorFace: asFace,
      qtdPorFace: nPorFace,
      bitolaMm: bitolaPele.mm,
      espacamentoCm: esp
    };
  }

  // 4) Cisalhamento (Modelo I — NBR 6118)
  const alphaV2 = 1 - fck / 250;
  const VRd2 = 0.27 * alphaV2 * fcd * bw * d; // kN
  const bielaOk = Vd <= VRd2;

  const fctmMpa = 0.3 * Math.pow(fck, 2 / 3);
  const fctkInfMpa = 0.7 * fctmMpa;
  const fctdKnCm2 = (fctkInfMpa / NBR6118.GAMMA_C) / 10;
  const Vc0 = 0.6 * fctdKnCm2 * bw * d; // kN
  const Vsw = Math.max(0, Vd - Vc0);

  const bitolaEst = BITOLAS_ESTRIBO.find(b => b.mm === phiEstriboMm) || BITOLAS_ESTRIBO[0];
  const fywkMpa = bitolaEst.tipo === 'CA-60' ? 600 : 500;
  const fywdKnCm2 = Math.min((fywkMpa / NBR6118.GAMMA_S) / 10, 43.5);

  const aswSCalc = (Vsw / (0.9 * d * fywdKnCm2)) * 100; // cm²/m
  const rhoSwMin = 0.2 * (fctmMpa / fywkMpa);
  const aswSMin = rhoSwMin * bw * 100; // cm²/m
  const aswSFinal = Math.max(aswSCalc, aswSMin);

  const sMaxNorma = Vd <= 0.67 * VRd2
    ? Math.min(0.6 * d, 30)
    : Math.min(0.3 * d, 20);

  const sCalculado = (2 * bitolaEst.areaCm2 * 100) / aswSFinal;
  const sAdotado = Math.max(6, Math.min(Math.floor(sCalculado), Math.floor(sMaxNorma)));

  // 5) Verificação simplificada de Flecha (Branson + fluência)
  const faceFlecha = MkNeg > MkPos ? detSup : detInf;
  const flechaCalc = calcularFlecha({
    bw, h, d, As: areaAco(faceFlecha.qtd, faceFlecha.bitola.mm), L, apoio, fck, qTotal
  });
  const flechaImediataCm = flechaCalc.imediata;
  const flechaTotalCm = flechaCalc.total; // já com a fluência de longo prazo
  const flechaLimiteCm = flechaCalc.limite;
  const flechaOk = flechaTotalCm <= flechaLimiteCm;

  // 6) Quantitativos exatos para obra e orçamento
  const comprimentoComAncoragemM = L + 2 * Math.max(0.35, (h - 2 * cobrimento) / 100);
  const volumeConcretoM3 = (areaSecaoCm2 / 10000) * L * 1.05; // +5% perda
  const areaFormaM2 = ((2 * h + bw) / 100) * L;

  const barrasInf12m = barrasPorCorte(detInf.qtd, comprimentoComAncoragemM);
  const barrasSup12m = barrasPorCorte(detSup.qtd, comprimentoComAncoragemM);
  const barrasPele12m = pele.necessaria ? barrasPorCorte(pele.qtdPorFace * 2, L + 0.4) : 0;

  const perimetroEstriboM =
    (2 * Math.max(6, bw - 2 * cobrimento) + 2 * Math.max(10, h - 2 * cobrimento) + 12) / 100; // +12cm ganchos 135°
  const qtdEstribos = Math.ceil((L * 100) / sAdotado) + 1;
  const totalMetrosEstribo = qtdEstribos * perimetroEstriboM;
  const barrasEstribo12m = barrasPorCorte(qtdEstribos, perimetroEstriboM);

  const pesoInfKg = detInf.qtd * comprimentoComAncoragemM * detInf.bitola.pesoKgM;
  const pesoSupKg = detSup.qtd * comprimentoComAncoragemM * detSup.bitola.pesoKgM;
  const pesoPeleKg = pele.necessaria ? pele.qtdPorFace * 2 * (L + 0.4) * 0.395 : 0;
  const pesoEstriboKg = totalMetrosEstribo * bitolaEst.pesoKgM;
  const pesoTotalAcoKg = pesoInfKg + pesoSupKg + pesoPeleKg + pesoEstriboKg;
  const arameRecozidoKg = Math.max(0.5, pesoTotalAcoKg * 0.02);

  // 7) Alertas de conformidade NBR 6118
  const alertas = [];
  const hRecomendadoMin = apoio === 'balanco' ? L * 20 : apoio === 'engastada' ? L * 7.5 : apoio === 'continua' ? L * 8 : L * 9;

  if (h < hRecomendadoMin) {
    alertas.push({
      nivel: 'warn',
      pedreiro: `Viga muito baixa para um vão de ${L}m! Na prática, recomenda-se altura mínima perto de ${Math.ceil(hRecomendadoMin / 5) * 5} cm para não embarrigar.`,
      tecnico: `Relação L/h desfavorável (h = ${h} cm < pré-dimensionamento usual ~${hRecomendadoMin.toFixed(0)} cm). Verifique deformação excessiva.`
    });
  }

  if (bf < bfPedida) {
    alertas.push({
      nivel: 'warn',
      pedreiro: `Só ${bf} cm da laje ajudam essa viga (você colocou ${bfPedida} cm). A conta usou ${bf} cm.`,
      tecnico: `Mesa colaborante limitada a bf = ${bf} cm (bw + 2·0,10a, a = ${distMomentosNulos.toFixed(0)} cm — NBR 6118, 14.6.2.2).`
    });
  }

  const avisoFck = alertaFckMinimo(fck, caa);
  if (avisoFck) alertas.push(avisoFck);

  if (!bielaOk) {
    alertas.push({
      nivel: 'err',
      pedreiro: `PERIGO: O concreto pode esmagar nos apoios! Aumente a largura ou altura da viga (ou use concreto mais forte).`,
      tecnico: `Esmagamento da biela comprimida: Vd = ${Vd.toFixed(1)} kN > VRd2 = ${VRd2.toFixed(1)} kN. Aumente bw, h ou fck.`
    });
  }

  if (flexPos.esmagamentoFlexao || flexNeg.esmagamentoFlexao) {
    alertas.push({
      nivel: 'err',
      pedreiro: `PERIGO: Viga pequena demais para esse peso! O concreto pode quebrar de repente. Aumente a altura da viga.`,
      tecnico: `Domínio 4 atingido na flexão (x/d excessivo). Aumente a altura h da seção.`
    });
  } else if (flexPos.precisaArmaduraDupla || flexNeg.precisaArmaduraDupla) {
    alertas.push({
      nivel: 'warn',
      pedreiro: `Viga trabalhando no limite: foi necessário reforçar também a parte comprimida com mais ferro. Se puder, aumente 5 a 10 cm na altura.`,
      tecnico: `x/d excedeu 0,45 (limite dúctil NBR 6118). Armadura dupla (As') adicionada automaticamente.`
    });
  }

  if (!detInf.cabeEm2Camadas || !detSup.cabeEm2Camadas) {
    alertas.push({
      nivel: 'err',
      pedreiro: `Os ferros ficaram muito apertados! A brita não vai passar entre as barras (risco de bicheira). Aumente a largura da viga ou use ferro mais grosso.`,
      tecnico: `Espaçamento livre horizontal ah insuficiente para passagem da brita (ah,min = ${detInf.ahMin.toFixed(1)} cm). Aumente bw.`
    });
  }

  if (detInf.areaEf + detSup.areaEf > AsMax) {
    alertas.push({
      nivel: 'err',
      pedreiro: `Excesso de ferragem dentro da viga! Aumente o tamanho do concreto.`,
      tecnico: `Taxa máxima de armadura ultrapassada: As,total > 4% Ac (${AsMax.toFixed(2)} cm²).`
    });
  }

  if (!flechaOk) {
    alertas.push({
      nivel: 'warn',
      pedreiro: `Risco de a viga "embarrigar" (dar barriga) com o tempo e trincar paredes. Aumente a altura em 5 a 10 cm.`,
      tecnico: `Flecha diferida estimada (${flechaTotalCm.toFixed(2)} cm) excede limite L/${apoio === 'balanco' ? 125 : 250} (${flechaLimiteCm.toFixed(2)} cm).`
    });
  }

  if (sCalculado < 6) {
    alertas.push({
      nivel: 'err',
      pedreiro: `Estribos muito juntos (menos de 6 cm). Use estribo de 6.3mm (1/4") ou aumente a viga.`,
      tecnico: `Espaçamento de estribos s = ${sCalculado.toFixed(1)} cm < 6 cm. Troque para Ø6.3 mm ou aumente a seção.`
    });
  }

  if (alertas.length === 0) {
    alertas.push({
      nivel: 'ok',
      pedreiro: `Tudo certo! Dimensões, quantidade de ferros, passagem da brita e estribos aprovados para essa carga.`,
      tecnico: `Seção verificada no ELU (flexão dúctil + cisalhamento Modelo I) e ELS (flecha e espaçamento ah) conforme NBR 6118.`
    });
  }

  const concreto = comprasConcreto(volumeConcretoM3, fck);

  return {
    entrada: { tipoSecao, bw, h, bf, hf, L, apoio, fck, caa, cobrimento, acoLong, phiEstriboMm, dMaxBritaCm, brita: dMaxBritaCm === 2.5 ? 2 : 1, qExterna, somarPesoProprio },
    esforcos: {
      pesoProprioKnM,
      qTotal,
      MkPos,
      MkNeg,
      MdPos,
      MdNeg,
      Vk,
      Vd
    },
    flexao: {
      d,
      AsMin,
      AsMax,
      pos: flexPos,
      neg: flexNeg,
      detInf,
      detSup,
      pele
    },
    cisalhamento: {
      VRd2,
      Vc0,
      Vsw,
      aswSCalc,
      aswSMin,
      aswSFinal,
      bitolaEst,
      sCalculado,
      sMaxNorma,
      sAdotado,
      bielaOk
    },
    flecha: {
      flechaImediataCm,
      flechaTotalCm,
      flechaLimiteCm,
      flechaOk
    },
    quantitativos: {
      volumeConcretoM3,
      sacosCimento: concreto.sacosCimento,
      areiaM3: concreto.areiaM3,
      britaM3: concreto.britaM3,
      areaFormaM2,
      comprimentoComAncoragemM,
      barrasInf12m,
      barrasSup12m,
      barrasPele12m,
      qtdEstribos,
      perimetroEstriboM,
      barrasEstribo12m,
      pesoTotalAcoKg,
      arameRecozidoKg
    },
    alertas
  };
}