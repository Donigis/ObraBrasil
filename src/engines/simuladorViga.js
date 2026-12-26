import { NBR6118 } from '../core/constants.js';
import { calcularFlexViga } from './flexViga.js';
import {
  COEF_CORTANTE,
  COEF_MOMENTO,
  alturaUtilReal,
  areaAco,
  barrasPorCamada,
  calcularFlecha,
  cargaParaFlecha,
  fctmMpa,
  resistenciaCortante,
  resistenciaFlexao
} from './resistencia.js';

/**
 * Simulador de viga: em vez de escolher o ferro, VERIFICA o ferro que a pessoa colocou
 * e devolve até onde a viga aguenta. Quatro situações:
 *   ok      -> passa na norma com folga
 *   limite  -> passa na norma, mas sem folga (ou começa a embarrigar)
 *   risco   -> reprovada: já está gastando a margem de segurança
 *   colapso -> a carga real alcança a resistência real estimada
 */

const ORDEM = { ok: 0, limite: 1, risco: 2, colapso: 3 };
export const piorEstado = (a, b) => (ORDEM[a] >= ORDEM[b] ? a : b);

/** Classifica uma carga contra os três marcos. A tolerância evita troca de cor por arredondamento. */
export function classificarCarga(q, { folga, seguro, colapso }) {
  if (q >= colapso) return 'colapso';
  if (q > seguro * 1.003) return 'risco';
  if (q > folga * 1.003) return 'limite';
  return 'ok';
}

/**
 * params: bw, h, bf, hf, L, apoio, fck, caa, phiEstribo, sEstribo (0 = sem), brita,
 *         inf { qtd, mm }, sup { qtd, mm }, somarPesoProprio
 * As cargas devolvidas em "marcos" são externas (já descontado o peso da viga), em kN/m.
 */
export function limitesViga(params) {
  const { bw, h, L, apoio, fck } = params;
  const bf = params.bf || bw;
  const hf = params.hf || 0;
  const phiEstriboMm = params.phiEstribo || 5;
  const s = params.sEstribo || 0;
  const dMaxBritaCm = params.brita === 2 ? 2.5 : 1.9;
  const cobrimento = NBR6118.COBRIMENTO_VIGA_CM[params.caa || 2].cm;
  const secaoCm2 = bw * h + (bf - bw) * hf;
  const pesoProprio = params.somarPesoProprio === false ? 0 : (secaoCm2 / 10000) * NBR6118.PESO_ESP_CONCRETO;

  const faces = {};
  for (const face of ['inf', 'sup']) {
    const { qtd = 0, mm = 10 } = params[face] || {};
    const porCamada = barrasPorCamada({ bw, cobrimento, phiEstriboMm, phiMm: mm, dMaxBritaCm });
    faces[face] = {
      qtd,
      mm,
      As: areaAco(qtd, mm),
      camadas: Math.ceil(qtd / porCamada),
      porCamada,
      d: alturaUtilReal({ h, cobrimento, phiEstriboMm, phiMm: mm, qtd, porCamada, dMaxBritaCm })
    };
  }

  const Mcr = (1.2 * (fctmMpa(fck) / 10) * bw * h * h) / 6; // concreto puro, só até trincar
  const AsMin = NBR6118.RHO_MIN[fck] * bw * h;
  const falhas = [];

  const secoes = COEF_MOMENTO[apoio].map(({ face, c }) => {
    const tracao = faces[face];
    const oposta = faces[face === 'inf' ? 'sup' : 'inf'];
    const geo = {
      bw,
      bf: face === 'inf' ? bf : bw, // a mesa só ajuda quando está comprimida
      hf: face === 'inf' ? hf : 0,
      d: tracao.d,
      dL: oposta.qtd > 0 ? h - oposta.d : 4,
      As: tracao.As,
      AsL: oposta.As
    };
    const calc = resistenciaFlexao({ ...geo, fcMpa: fck / NBR6118.GAMMA_C, fyMpa: 500 / NBR6118.GAMMA_S, xdMax: NBR6118.XD_LIMITE_DUCTIL });
    const rup = resistenciaFlexao({ ...geo, fcMpa: fck, fyMpa: 500 });
    const divisor = c * L * L * 100;

    if (tracao.As <= 0) falhas.push('sem_ferro');
    else if (tracao.As < AsMin * 0.999) falhas.push('ferro_minimo');
    if (tracao.camadas > 2) falhas.push('ferro_apertado');

    return {
      face,
      norma: calc.M / NBR6118.GAMMA_F / divisor,
      ruptura: Math.max(rup.M, Mcr) / divisor,
      limitado: calc.limitado,
      esmaga: rup.xd > NBR6118.XD_DOMINIO_3_4
    };
  });

  const dCort = Math.min(...secoes.map(sec => faces[sec.face].d));
  const geoCort = { bw, d: dCort, fck, phiEstriboMm, sEstriboCm: s };
  const cCort = COEF_CORTANTE[apoio];
  const cCalc = resistenciaCortante(geoCort);
  const cRup = resistenciaCortante({ ...geoCort, rompimento: true });
  const cortante = {
    norma: cCalc.V / NBR6118.GAMMA_F / (cCort * L),
    ruptura: cRup.V / (cCort * L),
    biela: cCalc.V >= cCalc.VR2 * 0.999
  };

  const sMaxNorma = Math.floor(Math.min(0.6 * dCort, 30));
  if (s <= 0) falhas.push('sem_estribo');
  else {
    const rhoMin = 0.2 * (fctmMpa(fck) / (phiEstriboMm === 5 ? 600 : 500));
    const sMinimo = areaAco(2, phiEstriboMm) / (rhoMin * bw);
    if (s > sMaxNorma || s > sMinimo) falhas.push('estribo_longe');
  }
  if (faces.inf.As + faces.sup.As > 0.04 * secaoCm2) falhas.push('ferro_demais');

  const critica = secoes.reduce((a, b) => (b.ruptura < a.ruptura ? b : a));
  const geoFlecha = { bw, h, d: faces[COEF_MOMENTO[apoio].at(-1).face].d, As: faces[COEF_MOMENTO[apoio].at(-1).face].As, L, apoio, fck };

  const qNorma = Math.min(cortante.norma, ...secoes.map(sec => sec.norma));
  const ruptura = Math.min(cortante.ruptura, critica.ruptura);
  const flecha1 = cargaParaFlecha(geoFlecha, 1);
  const flecha15 = cargaParaFlecha(geoFlecha, 1.5);
  // Fora do mínimo da norma não existe carga "segura"
  const bloqueada = falhas.length > 0;

  let modoColapso = 'flexao';
  if (cortante.ruptura < critica.ruptura) modoColapso = 'cisalhamento';
  else if (critica.esmaga) modoColapso = 'esmagamento';

  const externa = q => Math.max(0, q - pesoProprio);
  const total = {
    folga: bloqueada ? 0 : Math.min(0.95 * qNorma, flecha1),
    seguro: bloqueada ? 0 : Math.min(qNorma, flecha15),
    colapso: ruptura
  };

  return {
    params,
    apoio,
    pesoProprio,
    faces,
    secoes,
    cortante,
    geoFlecha,
    AsMin,
    sMaxNorma,
    falhas,
    modoColapso,
    total,
    marcos: { folga: externa(total.folga), seguro: externa(total.seguro), colapso: externa(total.colapso) },
    norma: qNorma,
    flecha1
  };
}

/** Situação da viga para uma carga externa (kN/m). É leve: roda a cada quadro da animação. */
export function situacaoViga(lim, qExterna) {
  const qTotal = qExterna + lim.pesoProprio;
  const uso = {};
  let usoRuptura = 0;
  for (const sec of lim.secoes) {
    const r = sec.norma > 0 ? qTotal / sec.norma : 1.6 * (qTotal / sec.ruptura);
    uso[sec.face] = Math.min(4, r);
    usoRuptura = Math.max(usoRuptura, qTotal / sec.ruptura);
  }
  const fl = calcularFlecha({ ...lim.geoFlecha, qTotal });
  const estado = classificarCarga(qTotal, lim.total);

  return {
    estado,
    qExterna,
    qTotal,
    usoInf: uso.inf || 0,
    usoSup: uso.sup || 0,
    usoCortante: Math.min(4, qTotal / lim.cortante.norma),
    usoFlecha: Math.min(6, fl.total / fl.limite),
    rupturaFlexao: usoRuptura,
    rupturaCortante: qTotal / lim.cortante.ruptura,
    flechaCm: fl.total,
    flechaLimiteCm: fl.limite,
    modoColapso: lim.modoColapso
  };
}

function paraMotor(p, qCarga) {
  return {
    tipoSecao: p.bf > p.bw ? 'T' : 'retangular',
    bw: p.bw,
    h: p.h,
    bf: p.bf,
    hf: p.hf,
    L: p.L,
    apoio: p.apoio,
    qCarga,
    somarPesoProprio: p.somarPesoProprio,
    fck: p.fck,
    caa: p.caa,
    acoLong: 'CA-50',
    phiEstribo: p.phiEstribo,
    brita: p.brita
  };
}

/** Ferro que o motor FlexViga recomenda para a mesma viga e a mesma carga. */
export function sugerirFerro(params, qExterna) {
  const res = calcularFlexViga(paraMotor(params, qExterna));
  return {
    inf: { qtd: res.flexao.detInf.qtd, mm: res.flexao.detInf.bitola.mm },
    sup: { qtd: res.flexao.detSup.qtd, mm: res.flexao.detSup.bitola.mm },
    sEstribo: res.cisalhamento.sAdotado,
    pesoAcoKg: res.quantitativos.pesoTotalAcoKg,
    volumeM3: res.quantitativos.volumeConcretoM3
  };
}

/** Ferro que deixa a viga verde: se o mínimo do motor ficar sem sobra, calcula com um pouco mais de carga. */
export function ferroComFolga(params, qExterna) {
  const minimo = sugerirFerro(params, qExterna);
  for (const extra of [1, 1.08, 1.18]) {
    const ferro = extra === 1 ? minimo : sugerirFerro(params, qExterna * extra);
    const estado = situacaoViga(limitesViga({ ...params, ...ferro }), qExterna).estado;
    if (estado === 'ok') return { ...ferro, estado };
  }
  return { ...minimo, estado: situacaoViga(limitesViga({ ...params, ...minimo }), qExterna).estado };
}

/** Menor altura (de 5 em 5 cm) em que a viga fica verde, já com o ferro certo. */
export function menorAlturaBoa(params, qExterna) {
  for (let h = 20; h <= 150; h += 5) {
    const p = { ...params, h };
    const ferro = ferroComFolga(p, qExterna);
    if (ferro.estado === 'ok') return { h, ...ferro };
  }
  return null;
}

/** Título + explicação em linguagem de obra para a situação atual. */
export function explicarViga(sit, lim) {
  const { falhas, apoio, secoes } = lim;
  const lado = apoio === 'balanco' ? 'em cima' : 'embaixo';
  const cm = v => v.toFixed(1).replace('.', ',');

  if (sit.estado === 'colapso') {
    if (falhas.includes('sem_ferro')) {
      return {
        titulo: 'VAI QUEBRAR',
        texto: apoio === 'balanco'
          ? 'Na sacada o peso puxa a parte de CIMA da viga. Sem ferro em cima, o concreto rasga junto da parede e ela cai de uma vez, sem avisar.'
          : 'Concreto aguenta aperto, mas não aguenta ser esticado. Sem ferro embaixo, a viga rasga no meio e cai de uma vez, sem avisar.'
      };
    }
    const porque = {
      flexao: `O ferro ${lado} esticou tudo o que podia. A viga dobra, abre trincas largas e cai.`,
      cisalhamento: `Abriu uma trinca inclinada perto do apoio. ${falhas.includes('sem_estribo') ? 'Sem estribo, nada segura' : 'Os estribos não seguraram'} e a viga escorrega nesse corte.`,
      esmagamento: 'O concreto esmagou antes de o ferro trabalhar. É a pior quebra: de repente, sem aviso. Pôr mais ferro não resolve, a viga precisa ser mais alta.'
    };
    return { titulo: 'VAI QUEBRAR', texto: porque[sit.modoColapso] };
  }

  if (sit.estado === 'risco') {
    const motivos = {
      sem_ferro: `Viga sem ferro ${lado}. Pode até ficar de pé hoje, mas quebra sem avisar com qualquer peso a mais.`,
      ferro_minimo: `Ferro ${lado} abaixo do mínimo da norma. Quando trincar, quebra sem avisar.`,
      ferro_apertado: 'Os ferros não cabem nessa largura: a brita não passa entre eles e fica buraco (bicheira). Use menos barras, mais grossas, ou alargue a viga.',
      ferro_demais: 'Tem ferro demais para esse tamanho de viga. Aumente o concreto.',
      sem_estribo: 'Viga sem estribo. Ela pode abrir uma trinca inclinada perto do apoio e cair de repente.',
      estribo_longe: `Estribos longe demais um do outro. Nesta viga o máximo é ${lim.sMaxNorma} cm, e em viga larga pode ser menos.`
    };
    for (const codigo of Object.keys(motivos)) {
      if (falhas.includes(codigo)) return { titulo: 'REPROVADA', texto: motivos[codigo] };
    }
    const flexao = Math.max(sit.usoInf, sit.usoSup);
    if (flexao <= 1 && sit.usoCortante <= 1) {
      return { titulo: 'REPROVADA', texto: `Não cai, mas entorta demais: desce cerca de ${cm(sit.flechaCm)} cm e o máximo é ${cm(sit.flechaLimiteCm)} cm. Trinca parede e trava porta. Aumente a altura da viga.` };
    }
    if (sit.usoCortante > flexao) {
      return { titulo: 'REPROVADA', texto: lim.cortante.biela
        ? 'O concreto perto do apoio está sendo esmagado. Aumente a largura ou a altura da viga.'
        : 'Falta estribo para esse peso. Junte mais os estribos, principalmente perto dos apoios.' };
    }
    if (secoes.some(sec => sec.limitado)) {
      return { titulo: 'REPROVADA', texto: 'O concreto chegou no limite. Pôr mais ferro não adianta: aumente a altura da viga.' };
    }
    return { titulo: 'REPROVADA', texto: `Pouco ferro ${lado} para esse peso. Ela ainda está de pé, mas já gastou a margem de segurança.` };
  }

  if (sit.estado === 'limite') {
    if (sit.usoFlecha > 1) {
      return { titulo: 'MAIS OU MENOS', texto: `Não cai, mas embarriga: com o tempo desce cerca de ${cm(sit.flechaCm)} cm e o recomendado é no máximo ${cm(sit.flechaLimiteCm)} cm. Pode trincar a parede. O melhor é aumentar a altura.` };
    }
    return { titulo: 'NO LIMITE', texto: 'Passa na conta, mas sem sobra nenhuma. Não coloque mais peso em cima dela.' };
  }

  return { titulo: 'CERTO', texto: 'A viga trabalha tranquila: o ferro segura o esticão, o concreto segura o aperto e ela quase não desce.' };
}
