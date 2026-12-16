import { barrasPorCorte } from '../core/barras.js';
import { BITOLAS_ACO } from '../core/constants.js';
import { calcularLaje } from './lajes.js';
import { calcularAcabamentos, calcularAlvenaria, calcularTelhado, TIPOS_BLOCO } from './obraGeral.js';
import { calcularTraco, sacosParaComprar, TABELA_TRACOS } from './tracos.js';

/**
 * "Quanto Vou Gastar": junta as calculadoras que já existem no programa e responde
 * por serviço (contrapiso, parede, reboco) ou pela casa inteira.
 * Um "traço" aqui é uma betonada com 1 saco de cimento de 50 kg.
 */

const m2 = v => `${v.toFixed(1).replace('.', ',')} m²`;
const num = (v, min, max) => Math.min(max, Math.max(min, Number(v) || 0));

/**
 * Uma massa (concreto ou argamassa) para um volume: compras + receita de cada traço.
 * Os sacos saem quebrados de propósito: quem arredonda é `montar`, uma vez só por serviço.
 */
export function massa(tracoId, volumeM3, perdaPct, servico, areaM2) {
  const r = calcularTraco({ tracoId, modoVolume: 'volume', volumeM3, perdaPct });
  const t = r.totais;
  const materiais = [
    { codigo: 'cimento_saco', nome: 'Cimento CP-II 50kg', qtd: t.sacosCimentoExato, un: 'sc' },
    { codigo: 'areia_m3', nome: 'Areia Média Lavada', qtd: t.areiaM3, un: 'm³' }
  ];
  if (t.britaM3 > 0) materiais.push({ codigo: 'brita_m3', nome: 'Brita 1', qtd: t.britaM3, un: 'm³' });
  if (t.sacosCalExato > 0) materiais.push({ codigo: 'cal_saco_20kg', nome: 'Cal Hidratada 20kg', qtd: t.sacosCalExato, un: 'sc' });
  return {
    servico,
    nome: r.traco.nome,
    volumeM3: r.volumeTotalM3,
    tracos: t.sacosCimentoExato,
    rendeM2: areaM2 ? areaM2 / t.sacosCimentoExato : null,
    receita: {
      areiaLatas: r.porSaco.areia.latas,
      britaLatas: r.porSaco.brita.latas,
      calSacos: r.porSaco.cal.sacos20kg,
      aguaL: r.porSaco.agua.litros
    },
    materiais
  };
}

/** Soma materiais iguais vindos de vários serviços. */
export function somarMateriais(listas) {
  const mapa = new Map();
  for (const m of listas.flat()) {
    const atual = mapa.get(m.codigo);
    if (atual) atual.qtd += m.qtd;
    else mapa.set(m.codigo, { ...m });
  }
  return [...mapa.values()].map(m => ({ ...m, qtd: Number(m.qtd.toFixed(2)) }));
}

const montar = (titulo, massas, extras = []) => ({
  titulo,
  massas,
  materiais: somarMateriais([...massas.map(m => m.materiais), extras])
    .map(m => (m.un === 'sc' ? { ...m, qtd: sacosParaComprar(m.qtd) } : m))
});

/* ---------- Contrapiso / piso de concreto ---------- */

export const CAMADAS_PISO = {
  farofa: 'Contrapiso: cimento e areia',
  concreto: 'Concreto: cimento, areia e pedra',
  ambos: 'Os dois: concreto e contrapiso'
};

// Do mais fraco para o mais forte
export const TRACOS_CONTRAPISO = [
  ['arg_contrapiso_6', '1 por 6: econômico (pouco peso)'],
  ['arg_contrapiso_5', '1 por 5: o comum de casa'],
  ['arg_contrapiso', '1 por 4: forte (banheiro, garagem)']
];
export const TRACOS_CONCRETO_PISO = [
  ['conc_magro', 'Magro: base, vai piso por cima'],
  ['conc_15', '15 MPa: calçada'],
  ['conc_20', '20 MPa: quintal e garagem'],
  ['conc_25', '25 MPa: carga pesada']
];

/** Sacos de cimento da mesma área em cada traço e grossura, para comparar com o costume da obra. */
function compararSacos(titulo, tracos, escolhido, area, esp, perda) {
  const sacos = (porM3, e) => sacosParaComprar((area * e / 100) * (1 + perda / 100) * porM3);
  const grossuras = [esp - 1, esp, esp + 1].filter(e => e >= 2);
  const oficial = TABELA_TRACOS[escolhido].sacosSinapi;
  return {
    titulo,
    esp,
    grossuras,
    linhas: tracos.map(([id, nome]) => ({ nome, escolhido: id === escolhido, sacos: grossuras.map(e => sacos(TABELA_TRACOS[id].sacosPorM3, e)) })),
    sacosOficial: oficial ? sacos(oficial, esp) : null
  };
}

export function calcularPiso(f) {
  const area = num(f.comp, 0.5, 500) * num(f.larg, 0.5, 500);
  const perda = num(f.perda, 0, 25);
  const massas = [];
  const comparar = [];
  if (f.camadas !== 'farofa') {
    const esp = num(f.espConcreto, 3, 30);
    massas.push(massa(f.tracoConcreto, area * esp / 100, perda, 'Concreto do chão', area));
    comparar.push(compararSacos('Concreto do chão', TRACOS_CONCRETO_PISO, f.tracoConcreto, area, esp, perda));
  }
  if (f.camadas !== 'concreto') {
    const esp = num(f.espFarofa, 2, 12);
    massas.push(massa(f.tracoContrapiso, area * esp / 100, perda, 'Contrapiso', area));
    comparar.push(compararSacos('Contrapiso', TRACOS_CONTRAPISO, f.tracoContrapiso, area, esp, perda));
  }
  const extras = f.malha && f.camadas !== 'farofa'
    ? [{ codigo: 'malha_pop_painel', nome: 'Malha POP (Painel 2×3m)', qtd: Math.ceil(area / 5.4), un: 'un' }]
    : [];
  return { area, comparar, ...montar(`Piso ${m2(area)}`, massas, extras) };
}

/* ---------- Parede: assentamento + chapisco + reboco ---------- */

// Altura e comprimento do bloco assentado em pé, em cm (só para contar fiadas e desenhar)
export const MEDIDA_BLOCO = {
  baiano_8: { alt: 19, comp: 19 },
  baiano_9: { alt: 14, comp: 24 },
  bloco_conc: { alt: 19, comp: 39 },
  bloco_est: { alt: 19, comp: 39 }
};

/** Massa a mais no chapisco e reboco: cai no chão e enche parede torta. A SINAPI conta até 50%; aqui vai o mínimo prudente. */
export const PERDA_EXTRA_REBOCO = 10;
const CHAPISCO_M = 0.0035; // SINAPI 87879: 3,7 L/m² já com perda

function revestimento(areaM2, espCm, perda) {
  const p = Math.min(25, perda + PERDA_EXTRA_REBOCO);
  return [
    massa('arg_chapisco', areaM2 * CHAPISCO_M, p, 'Chapisco', areaM2),
    massa('arg_reboco', areaM2 * (espCm / 100), p, 'Reboco', areaM2)
  ];
}

export function calcularParede(f) {
  const alv = calcularAlvenaria({
    blocoId: f.blocoId, compM: f.comp, altM: f.alt, qtdPortas: f.portas, qtdJanelas: f.janelas, perdaPct: f.perda
  });
  const perda = num(f.perda, 0, 25);
  // calcularAlvenaria já aplicou a perda no volume da massa
  const massas = [massa('arg_assentamento', alv.volArgamassaM3, 0, 'Assentamento dos blocos', alv.areaLiquidaM2)];
  const lados = num(f.lados, 0, 2);
  if (lados > 0) massas.push(...revestimento(alv.areaLiquidaM2 * lados, num(f.espReboco, 1, 5), perda));

  const bloco = { codigo: alv.bloco.codigoOrc, nome: alv.bloco.nome, qtd: alv.qtdBlocos, un: 'un' };
  return {
    area: alv.areaLiquidaM2,
    blocos: alv.qtdBlocos,
    fiadas: Math.ceil((num(f.alt, 0.5, 10) * 100) / (MEDIDA_BLOCO[alv.blocoId].alt + 1)),
    ...montar(`Parede ${m2(alv.areaLiquidaM2)}`, massas, [bloco])
  };
}

/* ---------- Só reboco ---------- */

export function calcularReboco(f) {
  const area = num(f.area, 1, 5000);
  return { area, ...montar(`Reboco ${m2(area)}`, revestimento(area, num(f.esp, 1, 5), num(f.perda, 0, 25))) };
}

/* ---------- Casa inteira ---------- */

export const ETAPAS_CASA = [
  ['estrutura', 'Baldrame, colunas e cinta'],
  ['lastro', 'Concreto do chão (5 cm)'],
  ['contrapiso', 'Contrapiso (4 cm)'],
  ['paredes', 'Paredes'],
  ['reboco', 'Chapisco e reboco'],
  ['laje', 'Laje'],
  ['telhado', 'Telhado'],
  ['piso', 'Piso cerâmico'],
  ['pintura', 'Pintura']
];

const barras12m = metros => Math.ceil(metros / 12);
const aco = (mm, qtd) => ({ codigo: `aco_${mm.toFixed(1).replace('.', '_')}`, nome: `Barra ${mm.toFixed(1)}mm (12m)`, qtd, un: 'barra' });

/** Baldrame 15×30, colunas 15×25 a cada 3 m e cinta 15×20 — medidas comuns de casa térrea. */
function estruturaBasica(metros, peDireito, perda) {
  const colunas = Math.ceil(metros / 3) + 1;
  const volume = metros * 0.15 * 0.3 + metros * 0.15 * 0.2 + colunas * 0.15 * 0.25 * peDireito;
  const compColuna = peDireito + 0.8;
  const m10 = 4 * metros * 1.1;
  const m8 = 4 * metros * 1.1;
  const m5 = (metros / 0.15) * (0.8 + 0.6) + colunas * (peDireito / 0.12) * 0.7;
  const peso = mm => BITOLAS_ACO.find(b => b.mm === mm).pesoKgM;
  const formas = metros * 0.6 + metros * 0.4 + colunas * peDireito * 0.8;
  return {
    colunas,
    ...montar('Estrutura', [massa('conc_25', volume, perda, 'Baldrame, colunas e cinta')], [
      aco(10, barras12m(m10) + barrasPorCorte(4 * colunas, compColuna)),
      aco(8, barras12m(m8)),
      aco(5, barras12m(m5)),
      { codigo: 'arame_recozido_kg', nome: 'Arame Recozido nº 18', qtd: Math.ceil(((m10 + 4 * colunas * compColuna) * peso(10) + m8 * peso(8) + m5 * peso(5)) * 0.02), un: 'kg' },
      { codigo: 'tabua_forma_m2', nome: 'Madeirite / Tábuas p/ Caixaria', qtd: Math.ceil(formas / 3), un: 'm²' },
      { codigo: 'impermeabilizante_kg', nome: 'Impermeabilizante Argamassa Polimérica', qtd: Math.ceil(metros * 0.45 * 3.5), un: 'kg' }
    ])
  };
}

export function calcularCasa(f) {
  const comp = num(f.comp, 2, 100);
  const larg = num(f.larg, 2, 100);
  const peDireito = num(f.peDireito, 2, 6);
  const perda = num(f.perda, 0, 25);
  const metros = 2 * (comp + larg) + num(f.internas, 0, 500);
  const areaCasa = comp * larg;
  const areaUtil = Math.max(1, areaCasa - metros * 0.15);
  const ligada = id => f.etapas[id];

  const parede = calcularParede({
    comp: metros, alt: peDireito, portas: f.portas, janelas: f.janelas, blocoId: f.blocoId, perda, lados: 0
  });
  const acab = calcularAcabamentos({
    areaPisoM2: areaUtil, perdaPisoPct: 10, pecaLadoACm: 60, pecaLadoBCm: 60, juntaMm: 2,
    areaPinturaM2: parede.area * 2 + (ligada('laje') ? areaUtil : 0), demaos: 2
  });

  const fazer = {
    estrutura: () => {
      const e = estruturaBasica(metros, peDireito, perda);
      return { ...e, detalhe: `${metros.toFixed(0)} m de baldrame e cinta, ${e.colunas} colunas` };
    },
    lastro: () => ({ ...montar('', [massa('conc_magro', areaUtil * 0.05, perda, 'Concreto do chão')]), detalhe: `${areaUtil.toFixed(0)} m² com 5 cm` }),
    contrapiso: () => ({ ...montar('', [massa('arg_contrapiso_5', areaUtil * 0.04, perda, 'Contrapiso')]), detalhe: `${areaUtil.toFixed(0)} m² com 4 cm` }),
    paredes: () => ({ ...parede, detalhe: `${parede.area.toFixed(0)} m² de ${TIPOS_BLOCO[f.blocoId].nome}` }),
    reboco: () => ({ ...montar('', revestimento(parede.area * 2, 2, perda)), detalhe: `${(parede.area * 2).toFixed(0)} m² de parede, os dois lados, 2 cm (sem o teto)` }),
    laje: () => {
      const vao = num(f.vaoLaje, 1.5, 8.5);
      const modeloH = vao <= 3.8 ? 'H8' : vao <= 5.2 ? 'H12' : vao <= 6.6 ? 'H16' : 'H20';
      const r = calcularLaje({ tipo: 'trelicada', vaoVigotaM: vao, comprimentoFaixaM: areaCasa / vao, modeloH, enchimento: 'eps', perdaPct: perda, malhaPop: 'Q92', fck: 25 });
      return {
        ...montar('', [massa('conc_25', r.resumo.volBaseM3, perda, 'Concreto da laje')], [
          { codigo: 'laje_trelicada_m2', nome: `Kit Laje Treliçada ${modeloH} (EPS)`, qtd: Math.ceil(areaCasa), un: 'm²' },
          { codigo: 'malha_pop_painel', nome: 'Malha POP Q92 (Painel 2×3m)', qtd: r.resumo.paineisMalha6m2, un: 'un' },
          aco(6.3, r.resumo.barrasNegativa12m)
        ]),
        detalhe: `${areaCasa.toFixed(0)} m² de laje ${modeloH}, ${r.escoramento.totalEscoras} escoras`
      };
    },
    telhado: () => {
      const r = calcularTelhado({ telhaId: f.telhaId, larguraM: Math.min(comp, larg), comprimentoM: Math.max(comp, larg), beiralM: 0.6, aguas: 2, perdaPct: 5 });
      const un = f.telhaId === 'metalica' ? 'm²' : 'un';
      return {
        ...montar('', [], [{ codigo: r.telha.codigoOrc, nome: r.telha.nome, qtd: r.qtdTelhas, un }]),
        detalhe: `${r.areaInclinadaM2.toFixed(0)} m², 2 águas (sem a madeira)`
      };
    },
    piso: () => ({
      ...montar('', [], [
        { codigo: 'piso_m2', nome: 'Piso / Porcelanato 60×60', qtd: Math.ceil(acab.piso.pisoComprarM2), un: 'm²' },
        { codigo: 'argamassa_colante_sc', nome: 'Argamassa Colante 20kg', qtd: acab.piso.sacosArgamassa20kg, un: 'sc' },
        { codigo: 'rejunte_kg', nome: 'Rejunte Flexível', qtd: acab.piso.rejunteTotalKg, un: 'kg' }
      ]),
      detalhe: `${areaUtil.toFixed(0)} m² + 10% de recorte`
    }),
    pintura: () => ({
      ...montar('', [], [{ codigo: 'tinta_litro', nome: 'Tinta Acrílica Premium', qtd: Math.ceil(acab.pintura.litrosTinta), un: 'L' }]),
      detalhe: `${acab.pintura.areaPinturaM2.toFixed(0)} m², 2 demãos`
    })
  };

  const etapas = ETAPAS_CASA.filter(([id]) => ligada(id)).map(([id, nome]) => ({ id, nome, ...fazer[id]() }));
  return {
    area: areaCasa,
    metrosParede: metros,
    blocos: ligada('paredes') ? parede.blocos : 0,
    etapas,
    titulo: `Casa ${areaCasa.toFixed(0)} m²`,
    massas: etapas.flatMap(e => e.massas),
    materiais: somarMateriais(etapas.map(e => e.materiais))
  };
}
