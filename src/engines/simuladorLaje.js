import { NBR6118 } from '../core/constants.js';
import { PERFIS_TRELICADA, VOL_BASE_VIGOTA } from './lajes.js';
import { limitesLajeMacica } from './resistencia.js';
import { classificarCarga, piorEstado } from './simuladorViga.js';

/**
 * Simulador de laje em duas horas críticas da obra:
 *  1) concretagem — o concreto ainda é peso morto e quem segura tudo são as escoras;
 *  2) pronta — as escoras saíram e a laje tem de se segurar sozinha.
 *
 * As escoras e a laje treliçada seguem regras práticas de obra (as mesmas do módulo Lajes).
 * A tabela do fabricante da laje sempre manda mais que estes números.
 */

export const ESCORAS = {
  madeira: { nome: 'Pontalete de madeira (~8 cm)', cargaKg: 600 },
  metalica: { nome: 'Escora metálica regulável', cargaKg: 1000 }
};

export const FERROS_MACICA = [
  { id: '6.3-20', mm: 6.3, esp: 20 },
  { id: '8-20', mm: 8, esp: 20 },
  { id: '8-15', mm: 8, esp: 15 },
  { id: '8-10', mm: 8, esp: 10 },
  { id: '10-15', mm: 10, esp: 15 },
  { id: '10-10', mm: 10, esp: 10 },
  { id: '12.5-12', mm: 12.5, esp: 12 },
  { id: '12.5-10', mm: 12.5, esp: 10 }
];

const PISO_E_USO_KN = 2.5; // piso + uso residencial: referência da tabela prática de vãos
const acharFerro = id => FERROS_MACICA.find(f => f.id === id) || FERROS_MACICA[2];

export function alturaLajeCm(p) {
  return p.tipo === 'macica' ? p.espMacicaCm : PERFIS_TRELICADA[p.modeloH].hEnchCm + p.capaCm;
}

export function pesoProprioLaje(p) {
  if (p.tipo === 'macica') return (p.espMacicaCm / 100) * NBR6118.PESO_ESP_CONCRETO;
  const perfil = PERFIS_TRELICADA[p.modeloH];
  const ceramica = p.enchimento === 'ceramica';
  const volume = VOL_BASE_VIGOTA + (ceramica ? perfil.volNervuraCer : perfil.volNervuraEps) + p.capaCm / 100;
  return volume * NBR6118.PESO_ESP_CONCRETO + (ceramica ? 0.5 : 0.02);
}

/** Quanto da força final o concreto já tem (NBR 6118, 12.3.3 — cimento CP II). */
export function forcaPelaIdade(dias) {
  return Math.min(1, Math.exp(0.25 * (1 - Math.sqrt(28 / Math.max(1, dias)))));
}

/* ---------- 1) Na hora de concretar ---------- */

export function situacaoConcretagem(p) {
  const distMax = p.tipo === 'macica' ? 1.0 : 1.2;
  const dist = p.vao / (p.linhas + 1);
  // NBR 15696: gente e carrinho trabalhando = 2,0 kN/m², e nunca menos de 4,0 kN/m² no total
  const pesoMolhado = Math.max(4, pesoProprioLaje(p) + 2);
  const cargaEscoraKg = p.linhas > 0 ? pesoMolhado * dist * p.espEscoras * 100 : 0;
  const limiteEscoraKg = ESCORAS[p.tipoEscora].cargaKg;

  const marcos = { folga: distMax, seguro: 1.25 * distMax, colapso: 1.65 * distMax };
  const usoVao = dist / distMax;
  const usoEscora = cargaEscoraKg / limiteEscoraKg;
  const estadoVao = classificarCarga(dist, marcos);
  const estadoEscora = classificarCarga(usoEscora, { folga: 1, seguro: 1.25, colapso: 2 });

  return {
    estado: piorEstado(estadoVao, estadoEscora),
    culpado: piorEstado(estadoEscora, estadoVao) === estadoEscora && estadoEscora !== estadoVao ? 'escora' : 'vao',
    marcos,
    dist,
    usoVao,
    usoEscora,
    cargaEscoraKg,
    limiteEscoraKg,
    pesoMolhadoKg: pesoMolhado * 100
  };
}

export function escorasCertas(p) {
  const distMax = p.tipo === 'macica' ? 1.0 : 1.2;
  const linhas = Math.max(1, Math.ceil(p.vao / distMax - 1e-9) - 1);
  const pesoMolhado = Math.max(4, pesoProprioLaje(p) + 2);
  const maximo = ESCORAS[p.tipoEscora].cargaKg / 100 / (pesoMolhado * (p.vao / (linhas + 1)));
  return { linhas, espEscoras: Math.max(0.5, Math.min(1.0, Math.floor(maximo * 10) / 10)) };
}

export function explicarConcretagem(sit, p) {
  const m = v => v.toFixed(2).replace('.', ',');
  const kg = v => Math.round(v).toLocaleString('pt-BR');
  if (sit.culpado === 'escora' && sit.estado !== 'ok') {
    return {
      titulo: { limite: 'NO LIMITE', risco: 'REPROVADA', colapso: 'VAI CAIR' }[sit.estado],
      texto: `Cada escora está segurando uns ${kg(sit.cargaEscoraKg)} kg e o recomendado é até ${kg(sit.limiteEscoraKg)} kg. Ela entorta e leva a laje junto. Coloque as escoras mais perto uma da outra.`
    };
  }
  const textos = {
    ok: ['CERTO', `As linhas de escora estão a cada ${m(sit.dist)} m. O concreto molhado fica bem apoiado até endurecer.`],
    limite: ['MAIS OU MENOS', `As linhas de escora estão a cada ${m(sit.dist)} m. O recomendado é até ${m(sit.marcos.folga)} m. Só aceite se o fabricante da laje garantir por escrito.`],
    risco: ['REPROVADA', `São ${m(sit.dist)} m sem apoio. A laje faz barriga enquanto o concreto está mole e depois não volta mais. Coloque mais linhas de escora.`],
    colapso: ['VAI CAIR', p.linhas === 0
      ? 'Laje sem escora nenhuma. Concreto molhado não segura nada, só pesa. Ela cai com gente em cima.'
      : `São ${m(sit.dist)} m sem apoio. A ferragem dobra com o peso do concreto molhado e a laje desaba na concretagem.`]
  };
  const [titulo, texto] = textos[sit.estado];
  return { titulo, texto };
}

/* ---------- 2) Laje pronta, sem escoras ---------- */

/** Marcos de carga em kN/m² por cima da laje (o peso dela já foi descontado). */
export function limitesLajePronta(p) {
  const pesoProprio = pesoProprioLaje(p);
  const cura = forcaPelaIdade(p.dias);
  const falhas = [];
  let total;
  let macica = null;

  if (p.tipo === 'macica') {
    const ferro = acharFerro(p.ferroMacica);
    macica = limitesLajeMacica({ lx: p.vao, ly: p.ly, espCm: p.espMacicaCm, phiMm: ferro.mm, espacamentoCm: ferro.esp, fck: p.fck, cura });
    if (!macica.ferroMinimoOk) falhas.push('ferro_minimo');
    const norma = Math.min(macica.norma, macica.norma2);
    total = {
      folga: Math.min(0.95 * norma, macica.flecha1),
      seguro: Math.min(norma, macica.flecha15),
      colapso: macica.ruptura
    };
  } else {
    const perfil = PERFIS_TRELICADA[p.modeloH];
    const capacidade = (pesoProprio + PISO_E_USO_KN) * (perfil.vaoMaxM / p.vao) ** 2 * cura;
    if (p.capaCm < perfil.capaMinCm) falhas.push('capa_fina');
    total = { folga: 0.95 * capacidade, seguro: capacidade, colapso: 1.6 * capacidade };
  }

  if (p.dias < 7) falhas.push('muito_cedo');
  if (falhas.length) total = { ...total, folga: 0, seguro: 0 };
  else if (p.dias < 21) total = { ...total, folga: 0 };

  const externa = q => Math.max(0, q - pesoProprio);
  return {
    params: p,
    pesoProprio,
    cura,
    falhas,
    macica,
    total,
    marcos: { folga: externa(total.folga), seguro: externa(total.seguro), colapso: externa(total.colapso) }
  };
}

export function situacaoLajePronta(lim, qExterna) {
  const qTotal = qExterna + lim.pesoProprio;
  const seguroReal = lim.macica ? Math.min(lim.macica.norma, lim.macica.norma2) : lim.total.colapso / 1.6;
  const fl = lim.macica ? lim.macica.flechaEm(qTotal) : null;
  return {
    estado: classificarCarga(qTotal, lim.total),
    qExterna,
    qTotal,
    uso: Math.min(4, qTotal / seguroReal),
    ruptura: qTotal / lim.total.colapso,
    usoFlecha: fl ? Math.min(6, fl.total / fl.limite) : (qTotal / seguroReal) * 0.95,
    flechaCm: fl ? fl.total : null,
    flechaLimiteCm: fl ? fl.limite : null
  };
}

/** Menor laje que fica verde para o vão e o peso pedidos (aos 28 dias). */
export function lajeCerta(p, qExterna) {
  const testar = mudanca => {
    const novo = { ...p, dias: 28, ...mudanca };
    return situacaoLajePronta(limitesLajePronta(novo), qExterna).estado === 'ok' ? mudanca : null;
  };
  if (p.tipo === 'macica') {
    for (let espMacicaCm = 8; espMacicaCm <= 25; espMacicaCm++) {
      for (const ferro of FERROS_MACICA) {
        const ok = testar({ espMacicaCm, ferroMacica: ferro.id });
        if (ok) return ok;
      }
    }
    return null;
  }
  for (const [modeloH, perfil] of Object.entries(PERFIS_TRELICADA)) {
    const ok = testar({ modeloH, capaCm: perfil.capaMinCm });
    if (ok) return ok;
  }
  return null;
}

export function explicarLajePronta(sit, lim) {
  const { params: p, falhas } = lim;
  const pct = Math.round(lim.cura * 100);
  const dias = `${p.dias} ${p.dias === 1 ? 'dia' : 'dias'}`;
  const soCedo = p.dias < 21 && sit.uso * lim.cura <= 1; // aos 28 dias essa laje passaria
  const cm = v => v.toFixed(1).replace('.', ',');

  if (sit.estado === 'colapso') {
    return { titulo: 'VAI CAIR', texto: soCedo || (p.dias < 21 && sit.ruptura * lim.cura < 1)
      ? `Com ${dias} o concreto só tem uns ${pct}% da força. Tirou a escora cedo demais e a laje não se segurou.`
      : 'Peso demais para essa laje. O ferro estica, ela abre no meio e desaba.' };
  }
  if (sit.estado === 'risco') {
    if (falhas.includes('muito_cedo') || soCedo) {
      return { titulo: 'REPROVADA', texto: `Com ${dias} o concreto só tem uns ${pct}% da força. Não tire as escoras agora: espere 21 a 28 dias.` };
    }
    if (falhas.includes('capa_fina')) {
      return { titulo: 'REPROVADA', texto: `Capa de concreto fina demais. Para ${p.modeloH} use pelo menos ${PERFIS_TRELICADA[p.modeloH].capaMinCm} cm em cima do enchimento.` };
    }
    if (falhas.includes('ferro_minimo')) {
      return { titulo: 'REPROVADA', texto: 'Pouco ferro para essa espessura de laje (abaixo do mínimo da norma). Use barras mais grossas ou mais juntas.' };
    }
    if (lim.macica && sit.uso <= 1) {
      return { titulo: 'REPROVADA', texto: `Não cai, mas faz barriga demais: desce uns ${cm(sit.flechaCm)} cm e o máximo é ${cm(sit.flechaLimiteCm)} cm. Aumente a espessura.` };
    }
    return { titulo: 'REPROVADA', texto: 'Vão grande ou peso demais para essa laje. Ainda está de pé, mas já gastou a margem de segurança. Use uma laje mais alta ou ponha uma viga no meio do vão.' };
  }
  if (sit.estado === 'limite') {
    if (p.dias < 21) {
      return { titulo: 'MAIS OU MENOS', texto: `Com ${dias} o concreto tem uns ${pct}% da força. Pode tirar parte das escoras, mas deixe as do meio até 21 a 28 dias.` };
    }
    if (lim.macica && sit.usoFlecha > 1) {
      return { titulo: 'MAIS OU MENOS', texto: `Não cai, mas embarriga uns ${cm(sit.flechaCm)} cm com o tempo (recomendado: até ${cm(sit.flechaLimiteCm)} cm). Melhor engrossar a laje.` };
    }
    return { titulo: 'NO LIMITE', texto: 'Passa na conta, mas sem sobra. Não ponha parede, caixa d’água nem peso a mais em cima.' };
  }
  return { titulo: 'CERTO', texto: 'A laje já tem força para ficar sem escora e aguenta esse peso com folga.' };
}
