import { barrasPorCorte } from '../core/barras.js';
import { comprasConcreto, sacosParaComprar } from './tracos.js';

/**
 * Motor do Módulo 5: Alvenaria, Escadas (Fórmula de Blondel),
 * Telhados (inclinação % e telhas) e Acabamentos (pisos, argamassa, rejunte e tinta).
 */

// Peças com junta de 1 cm. Massa sem a perda (a perda do formulário entra depois):
// SINAPI com perda = 14 L/m² no tijolo 9×19×19 e 11 L/m² no bloco de concreto 14×19×39.
export const TIPOS_BLOCO = {
  baiano_8: {
    nome: 'Tijolo Baiano 8 Furos (9×19×19 cm)',
    unPorM2: 25.0,
    argamassaLM2: 13.0,
    codigoOrc: 'tijolo_baiano_8_un'
  },
  baiano_9: {
    nome: 'Tijolo Baiano 9 Furos (11,5×14×24 cm)',
    unPorM2: 26.7,
    argamassaLM2: 16.0,
    codigoOrc: 'tijolo_baiano_9_un'
  },
  bloco_conc: {
    nome: 'Bloco de Concreto Vedação (14×19×39 cm)',
    unPorM2: 12.5,
    argamassaLM2: 10.0,
    codigoOrc: 'bloco_concreto_un'
  },
  bloco_est: {
    nome: 'Bloco Estrutural Concreto (14×19×39 cm)',
    unPorM2: 12.5,
    argamassaLM2: 11.0,
    codigoOrc: 'bloco_estrutural_un'
  }
};

export const TIPOS_TELHA = {
  romana: {
    nome: 'Telha Cerâmica Romana',
    unPorM2: 16.0,
    inclMinPct: 30,
    inclRecPct: 35,
    cumeeiraPorM: 3.0,
    codigoOrc: 'telha_ceramica_un'
  },
  colonial: {
    nome: 'Telha Cerâmica Colonial (capa e bica)',
    unPorM2: 26.0,
    inclMinPct: 25,
    inclRecPct: 30,
    cumeeiraPorM: 3.0,
    codigoOrc: 'telha_colonial_un'
  },
  portuguesa: {
    nome: 'Telha Cerâmica Portuguesa',
    unPorM2: 16.0,
    inclMinPct: 30,
    inclRecPct: 35,
    cumeeiraPorM: 3.0,
    codigoOrc: 'telha_ceramica_un'
  },
  fibrocimento: {
    nome: 'Telha Fibrocimento Ondulada 6mm (2,44×1,10 m)',
    unPorM2: 0.45, // área útil ~2,22 m² por folha
    inclMinPct: 10,
    inclRecPct: 15,
    cumeeiraPorM: 1.0,
    codigoOrc: 'telha_fibrocimento_un'
  },
  metalica: {
    nome: 'Telha Metálica / Termoacústica Sanduíche (m²)',
    unPorM2: 1.05,
    inclMinPct: 8,
    inclRecPct: 10,
    cumeeiraPorM: 1.0,
    codigoOrc: 'telha_metalica_m2'
  }
};

export function calcularAlvenaria(params) {
  const blocoId = TIPOS_BLOCO[params.blocoId] ? params.blocoId : 'baiano_8';
  const bloco = TIPOS_BLOCO[blocoId];
  const compM = Math.max(1, Number(params.compM) || 20);
  const altM = Math.max(1, Number(params.altM) || 2.8);
  const qtdPortas = Math.max(0, Number(params.qtdPortas) || 0);
  const qtdJanelas = Math.max(0, Number(params.qtdJanelas) || 0);
  const outrosVaosM2 = Math.max(0, Number(params.outrosVaosM2) || 0);
  const perdaPct = Math.max(0, Math.min(25, Number(params.perdaPct ?? 10) || 0));

  const areaBrutaM2 = compM * altM;
  // Porta padrão 0,80 × 2,10 = 1,68 m² | Janela padrão 1,20 × 1,20 = 1,44 m²
  const areaVaosM2 = qtdPortas * 1.68 + qtdJanelas * 1.44 + outrosVaosM2;
  const areaLiquidaM2 = Math.max(0.5, areaBrutaM2 - areaVaosM2);

  const qtdBlocos = Math.ceil(areaLiquidaM2 * bloco.unPorM2 * (1 + perdaPct / 100));
  const volArgamassaM3 = +((areaLiquidaM2 * bloco.argamassaLM2 * (1 + perdaPct / 100)) / 1000).toFixed(2);

  // Traço de assentamento 1:2:8 (~4 sacos cimento, 1,15 m³ areia, 8 sacos cal 20kg por m³)
  const sacosCimento = Math.max(1, sacosParaComprar(volArgamassaM3 * 4.0));
  const areiaM3 = +(volArgamassaM3 * 1.15).toFixed(2);
  const sacosCal20kg = Math.max(1, sacosParaComprar(volArgamassaM3 * 8.0));

  const alertas = [];
  if (blocoId === 'bloco_est') {
    alertas.push({
      nivel: 'warn',
      pedreiro: `Bloco Estrutural NÃO pode ser quebrado depois para passar cano de água ou conduíte! Planeje os furos (shafts) e pontos de graute antes de levantar a parede.`,
      tecnico: `Alvenaria estrutural (NBR 16868): exige amarração modulada, grauteamento vertical nos encontros/cantos e vedação absoluta a rasgos horizontais.`
    });
  } else {
    alertas.push({
      nivel: 'ok',
      pedreiro: `Lembre-se de colocar verga em cima das portas/janelas e contra-verga embaixo das janelas (passando 30 cm para cada lado) para a parede não rachar nos cantos!`,
      tecnico: `Área líquida = ${areaLiquidaM2.toFixed(2)} m² (descontados ${areaVaosM2.toFixed(2)} m² de vãos). Prever vergas e contra-vergas (transpasse ≥ 30 cm).`
    });
  }

  return {
    bloco,
    blocoId,
    areaBrutaM2,
    areaVaosM2,
    areaLiquidaM2,
    qtdBlocos,
    volArgamassaM3,
    sacosCimento,
    areiaM3,
    sacosCal20kg,
    alertas
  };
}

export function calcularEscadaBlondel(params) {
  const desnivelCm = Math.max(50, Number(params.desnivelCm) || 288);
  const larguraCm = Math.max(70, Number(params.larguraCm) || 100);
  const espLajeCm = Math.max(10, Number(params.espLajeCm) || 12);
  const fck = Number(params.fck) || 25;
  const modoPiso = params.modoPiso === 'manual' ? 'manual' : 'auto';
  const pisoManualCm = Math.max(24, Math.min(36, Number(params.pisoManualCm) || 28));

  // NBR 9050: espelho de 16 a 18 cm, piso de 28 a 32 cm e 2E + P de 63 a 65 cm (alvo: 63,5 cm)
  let numEspelhos = Math.max(3, Math.round(desnivelCm / 17.5));
  if (desnivelCm / numEspelhos > 18.001) numEspelhos++;
  const numPisos = numEspelhos - 1;
  const espelhoCm = desnivelCm / numEspelhos;

  const pisoCm = modoPiso === 'manual'
    ? pisoManualCm
    : Math.max(28, Math.min(32, +(63.5 - 2 * espelhoCm).toFixed(1)));

  const blondel = 2 * espelhoCm + pisoCm;
  const comprimentoTotalCm = numPisos * pisoCm;
  const inclinacaoGraus = (Math.atan(espelhoCm / pisoCm) * 180) / Math.PI;
  const comprimentoInclinadoCm = Math.sqrt(desnivelCm * desnivelCm + comprimentoTotalCm * comprimentoTotalCm);

  // Volume exato de concreto: laje inclinada (garganta) + triângulos dos degraus (+5% perda)
  const volLajeM3 = (comprimentoInclinadoCm / 100) * (larguraCm / 100) * (espLajeCm / 100);
  const volDegrausM3 = numEspelhos * (0.5 * (espelhoCm / 100) * (pisoCm / 100) * (larguraCm / 100));
  const volumeTotalM3 = (volLajeM3 + volDegrausM3) * 1.05;

  const { sacosCimento, areiaM3, britaM3 } = comprasConcreto(volumeTotalM3, fck);

  // Estimativa de aço para escada armada longitudinalmente (Ø10mm c/ 12cm + distribuição Ø6.3mm c/ 20cm)
  const qtdBarrasLong = Math.ceil(larguraCm / 12) + 1;
  const barras10mm12m = barrasPorCorte(qtdBarrasLong, (comprimentoInclinadoCm + 80) / 100); // +80 cm ancoragens

  const qtdBarrasDist = Math.ceil(comprimentoInclinadoCm / 20) + 1;
  const barras63mm12m = barrasPorCorte(qtdBarrasDist, (larguraCm + 10) / 100);

  const alertas = [];
  const blondelOk = blondel >= 62.95 && blondel <= 65.05;
  const espelhoOk = espelhoCm >= 15.95 && espelhoCm <= 18.05;
  const pisoOk = pisoCm >= 28 && pisoCm <= 32;

  if (!blondelOk) {
    alertas.push({
      nivel: 'warn',
      pedreiro: `Escada fora do conforto ideal (Blondel = ${blondel.toFixed(1)} cm; o certo é entre 63 e 65 cm). Ajuste a largura do piso para deixar a subida macia.`,
      tecnico: `Fórmula de Blondel 2E + P = ${blondel.toFixed(1)} cm fora da faixa da NBR 9050 (63 a 65 cm).`
    });
  }
  if (!pisoOk) {
    alertas.push({
      nivel: 'warn',
      pedreiro: `Pisada de ${pisoCm.toFixed(1)} cm. O pé precisa de 28 a 32 cm para apoiar inteiro.`,
      tecnico: `Piso P = ${pisoCm.toFixed(1)} cm fora da faixa da NBR 9050 (28 a 32 cm).`
    });
  }
  if (!espelhoOk) {
    alertas.push({
      nivel: 'warn',
      pedreiro: `Degrau com altura de ${espelhoCm.toFixed(1)} cm (ideal entre 16 e 18 cm). Degraus muito altos cansam e causam tropeços.`,
      tecnico: `Espelho E = ${espelhoCm.toFixed(2)} cm fora da faixa da NBR 9050 (16,0 a 18,0 cm).`
    });
  }
  if (numEspelhos > 16) {
    alertas.push({
      nivel: 'warn',
      pedreiro: `Escada com ${numEspelhos} degraus seguidos! ${desnivelCm > 320 ? 'Passou de 3,20 m de altura: o patamar de descanso é obrigatório em prédio de uso público.' : 'O ideal é colocar um patamar de descanso no meio, por segurança.'}`,
      tecnico: `${numEspelhos} espelhos em lance único, H = ${(desnivelCm / 100).toFixed(2)} m. NBR 9050: patamar a cada 3,20 m de desnível e em toda mudança de direção (mínimo 1,20 m).`
    });
  }
  if (alertas.length === 0) {
    alertas.push({
      nivel: 'ok',
      pedreiro: `Escada super confortável! ${numEspelhos} degraus com ${espelhoCm.toFixed(1)} cm de altura e ${pisoCm.toFixed(1)} cm de pisada (Blondel = ${blondel.toFixed(1)} cm).`,
      tecnico: `Ergonomia aprovada pela Fórmula de Blondel (2E + P = ${blondel.toFixed(2)} cm, α = ${inclinacaoGraus.toFixed(1)}°).`
    });
  }

  return {
    entrada: { desnivelCm, larguraCm, espLajeCm, fck },
    geometria: {
      numEspelhos,
      numPisos,
      espelhoCm,
      pisoCm,
      blondel,
      comprimentoTotalCm,
      comprimentoInclinadoCm,
      inclinacaoGraus
    },
    quantitativos: {
      volumeTotalM3,
      sacosCimento,
      areiaM3,
      britaM3,
      qtdBarrasLong,
      barras10mm12m,
      barras63mm12m,
      areaFormaM2: +((comprimentoInclinadoCm / 100) * (larguraCm / 100) + numEspelhos * (espelhoCm / 100) * (larguraCm / 100)).toFixed(2)
    },
    alertas
  };
}

export function calcularTelhado(params) {
  const telhaId = TIPOS_TELHA[params.telhaId] ? params.telhaId : 'romana';
  const telha = TIPOS_TELHA[telhaId];
  const larguraM = Math.max(1, Number(params.larguraM) || 8.0);
  const comprimentoM = Math.max(1, Number(params.comprimentoM) || 10.0);
  const beiralM = Math.max(0, Number(params.beiralM ?? 0.6) || 0);
  const aguas = Number(params.aguas) === 1 ? 1 : 2;
  const inclinacaoPct = Math.max(3, Math.min(80, Number(params.inclinacaoPct) || telha.inclRecPct));
  const perdaPct = Math.max(0, Math.min(20, Number(params.perdaPct ?? 5) || 0));

  const largTotalComBeiral = larguraM + 2 * beiralM;
  const compTotalComBeiral = comprimentoM + 2 * beiralM;

  // Vão horizontal de cada água (sem beiral para a altura da cumeeira a partir do apoio)
  const vaoPorAguaM = aguas === 2 ? larguraM / 2 : larguraM;
  const alturaCumeeiraM = vaoPorAguaM * (inclinacaoPct / 100);
  const fatorInclinacao = Math.sqrt(1 + Math.pow(inclinacaoPct / 100, 2));

  const areaPlantaM2 = largTotalComBeiral * compTotalComBeiral;
  const areaInclinadaM2 = areaPlantaM2 * fatorInclinacao;
  const compCaibroAguaM = (vaoPorAguaM + beiralM) * fatorInclinacao;
  const anguloGraus = (Math.atan(inclinacaoPct / 100) * 180) / Math.PI;

  const qtdTelhas = Math.ceil(areaInclinadaM2 * telha.unPorM2 * (1 + perdaPct / 100));
  const qtdCumeeiras = aguas === 2 ? Math.ceil(compTotalComBeiral * telha.cumeeiraPorM) : 0;

  const alertas = [];
  if (inclinacaoPct < telha.inclMinPct) {
    alertas.push({
      nivel: 'err',
      pedreiro: `PERIGO DE GOTEIRA! Inclinação de ${inclinacaoPct}% é baixa demais para ${telha.nome} (mínimo ${telha.inclMinPct}%). A água de chuva com vento vai voltar por baixo das telhas!`,
      tecnico: `Caimento i = ${inclinacaoPct}% inferior ao mínimo técnico (${telha.inclMinPct}%) para ${telha.nome}. Eleve a cumeeira ou troque o tipo de telha.`
    });
  } else {
    alertas.push({
      nivel: 'ok',
      pedreiro: `Caimento de ${inclinacaoPct}% aprovado! Para cada 1 metro na horizontal, suba ${inclinacaoPct} cm na altura da cumeeira (altura total da cumeeira: ${alturaCumeeiraM.toFixed(2)} m).`,
      tecnico: `Fator de correção de área = ${fatorInclinacao.toFixed(3)} (α = ${anguloGraus.toFixed(1)}°). Cumeeira h = ${alturaCumeeiraM.toFixed(2)} m.`
    });
  }

  return {
    telha,
    telhaId,
    aguas,
    inclinacaoPct,
    anguloGraus,
    fatorInclinacao,
    alturaCumeeiraM,
    compCaibroAguaM,
    areaPlantaM2,
    areaInclinadaM2,
    qtdTelhas,
    qtdCumeeiras,
    alertas
  };
}

/** Argamassa colante em kg/m² pelo tamanho da peça (fichas Portobello e Sika, SINAPI 87251 e 87263). */
function consumoColanteKgM2(areaPecaCm2) {
  if (areaPecaCm2 <= 400) return 5;
  if (areaPecaCm2 <= 900) return 6;
  return areaPecaCm2 <= 2000 ? 8 : 9;
}

// Área zero é resposta válida ("só vou pintar"), por isso não serve o `|| padrão`
const areaOuPadrao = (v, padrao) => Math.max(0, v === undefined ? padrao : Number(v) || 0);

export function calcularAcabamentos(params) {
  // Pisos / Porcelanato
  const areaPisoM2 = areaOuPadrao(params.areaPisoM2, 45);
  const perdaPisoPct = Math.max(5, Math.min(25, Number(params.perdaPisoPct) || 10));
  const pecaLadoACm = Math.max(10, Number(params.pecaLadoACm) || 60);
  const pecaLadoBCm = Math.max(10, Number(params.pecaLadoBCm) || 60);
  const juntaMm = Math.max(1, Math.min(10, Number(params.juntaMm) || 2));
  const tipoArgColante = params.tipoArgColante || 'AC-II';

  const pisoComprarM2 = +(areaPisoM2 * (1 + perdaPisoPct / 100)).toFixed(2);
  // Peça maior que 30×30 cm (900 cm²) pede dupla colagem: massa no chão e na peça
  const areaPecaCm2 = pecaLadoACm * pecaLadoBCm;
  const duplaColagem = areaPecaCm2 > 900;
  const consumoArgKgM2 = consumoColanteKgM2(areaPecaCm2);
  const sacosArgamassa20kg = sacosParaComprar((areaPisoM2 * consumoArgKgM2) / 20);

  // Fórmula técnica de consumo de rejunte (espessura média peça 9mm, coef. 1,65 + 15% perda)
  const A = pecaLadoACm * 10;
  const B = pecaLadoBCm * 10;
  const rejunteKgM2 = ((A + B) / (A * B)) * 9 * juntaMm * 1.65 * 1.15;
  const rejunteTotalKg = Math.ceil(areaPisoM2 * rejunteKgM2);

  // Pintura
  const areaPinturaM2 = areaOuPadrao(params.areaPinturaM2, 120);
  const demaos = Math.max(1, Math.min(5, Number(params.demaos) || 2));
  const rendimentoM2L = Math.max(4, Math.min(18, Number(params.rendimentoM2L) || 9)); // SINAPI 88489: 0,23 L/m² em 2 demãos

  const litrosTinta = +((areaPinturaM2 * demaos) / rendimentoM2L).toFixed(1);
  let latas18L = Math.floor(litrosTinta / 18);
  const restoLitros = Math.max(0, litrosTinta - latas18L * 18);
  let galoes36L = restoLitros > 0.05 ? Math.ceil(restoLitros / 3.6 - 0.02) : 0;
  if (galoes36L >= 4) { // quatro galões já custam mais que uma lata
    latas18L++;
    galoes36L = 0;
  }
  const litrosSelador = +(areaPinturaM2 / 6).toFixed(1); // SINAPI 88485: 0,167 L/m²

  return {
    piso: {
      areaPisoM2,
      perdaPisoPct,
      pisoComprarM2,
      duplaColagem,
      consumoArgKgM2,
      tipoArgColante,
      sacosArgamassa20kg,
      rejunteTotalKg
    },
    pintura: {
      areaPinturaM2,
      demaos,
      litrosTinta,
      latas18L,
      galoes36L,
      litrosSelador
    }
  };
}