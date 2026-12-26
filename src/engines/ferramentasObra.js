import { BITOLAS_ACO } from '../core/constants.js';
import { barrasPorCorte } from '../core/barras.js';

/**
 * Ferramentas de canteiro: esquadro, caimento, corte de ferro, mão de obra, caixa d'água e fossa.
 * Funções puras: recebem o formulário e devolvem números, sem tocar na tela.
 */

const graus = r => (r * 180) / Math.PI;

/* ---------- 1) Esquadro (3-4-5) ---------- */

const TRIOS = [[6, 8, 10], [3, 4, 5], [1.5, 2, 2.5], [0.9, 1.2, 1.5], [0.6, 0.8, 1], [0.3, 0.4, 0.5]];

/** ladoA e ladoB em metros; medida = diagonal que a pessoa mediu (0 = ainda não mediu). */
export function calcularEsquadro({ ladoA, ladoB, medida = 0 }) {
  const diagonal = Math.hypot(ladoA, ladoB);
  const menor = Math.min(ladoA, ladoB);
  const maior = Math.max(ladoA, ladoB);
  const trio = TRIOS.find(([a, b]) => a <= menor && b <= maior) || null;
  const base = { diagonal, trio, medida, conferencia: null };
  if (!(medida > 0)) return base;
  if (medida >= ladoA + ladoB || medida <= maior - menor) return { ...base, conferencia: { impossivel: true } };

  const cos = (ladoA ** 2 + ladoB ** 2 - medida ** 2) / (2 * ladoA * ladoB);
  const foraCm = Math.abs(ladoB * cos) * 100; // quanto a ponta do lado B saiu do lugar
  const tolCm = Math.max(0.3, ladoB * 0.2); // 2 mm por metro
  return {
    ...base,
    conferencia: {
      angulo: graus(Math.acos(cos)),
      diferencaCm: (medida - diagonal) * 100,
      foraCm,
      tolCm,
      aberto: medida > diagonal,
      ok: foraCm <= tolCm
    }
  };
}

/* ---------- 2) Caimento de piso e cano ---------- */

export const CAIMENTOS = {
  box: { nome: 'Box do banheiro', pct: 2, min: 1.5, max: 2.5, dica: 'Caindo para o ralo, de todos os lados.' },
  banheiro: { nome: 'Banheiro, cozinha e lavanderia', pct: 1, min: 0.5, max: 1.5, dica: 'Mais que 1,5% dá para sentir ao andar.' },
  quintal: { nome: 'Quintal, garagem e calçada', pct: 2, min: 1, max: 3, dica: 'Sempre para longe da parede da casa.' },
  laje: { nome: 'Laje sem telhado', pct: 1.5, min: 1, max: 3, dica: 'Faça o caimento antes da impermeabilização.' },
  calha: { nome: 'Calha de telhado', pct: 0.5, min: 0.5, max: 2, dica: 'Caindo para o bocal da descida.' },
  esgoto75: { nome: 'Cano de esgoto de 40, 50 e 75 mm', pct: 2, min: 2, max: 5, dica: 'Muito deitado entope, muito em pé a água corre e deixa a sujeira.' },
  esgoto100: { nome: 'Cano de esgoto de 100 mm ou mais', pct: 1, min: 1, max: 5, dica: 'Muito deitado entope, muito em pé a água corre e deixa a sujeira.' }
};

export function calcularCaimento({ tipo, distancia, pct }) {
  const c = CAIMENTOS[tipo] || CAIMENTOS.banheiro;
  const quedaCm = distancia * pct;
  const n = Math.min(12, Math.max(1, Math.ceil(distancia)));
  const marcas = Array.from({ length: n }, (_, i) => {
    const m = Math.min(distancia, ((i + 1) * distancia) / n);
    return { m, cm: m * pct };
  });
  return { caimento: c, quedaCm, marcas, estado: pct < c.min ? 'pouco' : pct > c.max ? 'muito' : 'ok' };
}

/* ---------- 3) Corte de ferro com menos sobra ---------- */

export const BARRA_CM = 1200;

/**
 * pecas: [{ mm, compCm, qtd }]. Encaixa sempre a peça maior na barra em que ela sobra menos
 * e junta as barras que saem com os mesmos cortes.
 */
export function calcularCorte(pecas) {
  const validas = pecas.filter(p => p.qtd > 0 && p.compCm > 0);
  const compridas = validas.filter(p => p.compCm > BARRA_CM);
  const bitolas = [...new Set(validas.map(p => p.mm))].sort((a, b) => a - b);

  const grupos = bitolas.map(mm => {
    const lista = validas
      .filter(p => p.mm === mm && p.compCm <= BARRA_CM)
      .flatMap(p => Array(Math.min(2000, Math.round(p.qtd))).fill(Math.round(p.compCm)))
      .sort((a, b) => b - a);
    const barras = [];
    for (const comp of lista) {
      let melhor = null;
      for (const b of barras) if (b.resta >= comp && (!melhor || b.resta < melhor.resta)) melhor = b;
      if (!melhor) {
        melhor = { cortes: [], resta: BARRA_CM };
        barras.push(melhor);
      }
      melhor.cortes.push(comp);
      melhor.resta -= comp;
    }
    const padroes = new Map();
    for (const b of barras) {
      const chave = b.cortes.join('+');
      if (padroes.has(chave)) padroes.get(chave).vezes++;
      else padroes.set(chave, { cortes: b.cortes, sobraCm: b.resta, vezes: 1 });
    }
    const usado = lista.reduce((s, c) => s + c, 0);
    // Como sairia cortando cada medida em barras separadas
    const separado = validas.filter(p => p.mm === mm && p.compCm <= BARRA_CM).reduce((s, p) => s + barrasPorCorte(Math.round(p.qtd), p.compCm / 100), 0);
    const bitola = BITOLAS_ACO.find(b => b.mm === mm);
    return {
      mm,
      barras: barras.length,
      economia: Math.max(0, separado - barras.length),
      padroes: [...padroes.values()].sort((a, b) => b.vezes - a.vezes),
      sobraCm: barras.length * BARRA_CM - usado,
      aproveitamento: barras.length ? usado / (barras.length * BARRA_CM) : 0,
      pesoKg: barras.length * 12 * (bitola ? bitola.pesoKgM : 0)
    };
  }).filter(g => g.barras > 0);

  return { grupos, compridas, totalBarras: grupos.reduce((s, g) => s + g.barras, 0), pesoKg: grupos.reduce((s, g) => s + g.pesoKg, 0) };
}

/* ---------- 4) Mão de obra: prazo e preço ---------- */

// Produção média de 1 pedreiro com ajudante em 8 horas. É ponto de partida: cada um conhece a sua.
export const SERVICOS = {
  alvenaria: { nome: 'Levantar parede de tijolo ou bloco', un: 'm²', prod: 10 },
  chapisco: { nome: 'Chapisco', un: 'm²', prod: 45 },
  reboco: { nome: 'Reboco', un: 'm²', prod: 13 },
  contrapiso: { nome: 'Contrapiso', un: 'm²', prod: 20 },
  ceramica: { nome: 'Assentar piso cerâmico', un: 'm²', prod: 12 },
  porcelanato: { nome: 'Assentar porcelanato grande', un: 'm²', prod: 9 },
  azulejo: { nome: 'Assentar azulejo na parede', un: 'm²', prod: 9 },
  pintura: { nome: 'Pintura, 2 demãos (sem massa)', un: 'm²', prod: 35 },
  massa: { nome: 'Massa corrida, 2 demãos com lixa', un: 'm²', prod: 22 },
  telha: { nome: 'Colocar telha (madeira já pronta)', un: 'm²', prod: 25 },
  forma: { nome: 'Fazer e montar caixaria', un: 'm²', prod: 8 },
  ferragem: { nome: 'Cortar, dobrar e armar ferro', un: 'kg', prod: 80 },
  concreto: { nome: 'Bater e lançar concreto na obra', un: 'm³', prod: 2.5 },
  vala: { nome: 'Abrir vala na mão', un: 'm³', prod: 3 },
  outro: { nome: 'Outro serviço', un: 'm²', prod: 10 }
};

/** Fórmula do BDI do TCU (Acórdão 2622/2013). Percentuais em %. */
export function calcularBDI({ administracao = 0, seguroRisco = 0, financeiro = 0, lucro = 0, impostos = 0 }) {
  const p = v => v / 100;
  return ((1 + p(administracao) + p(seguroRisco)) * (1 + p(financeiro)) * (1 + p(lucro))) / (1 - p(Math.min(60, impostos))) - 1;
}

export function calcularMaoDeObra(f) {
  const s = SERVICOS[f.servico] || SERVICOS.outro;
  const diasExatos = f.quantidade / (f.producao * f.pedreiros);
  const dias = Math.max(0.5, Math.ceil(diasExatos * 2 - 1e-9) / 2); // fecha em meio dia
  const diariaEquipe = f.pedreiros * f.diariaPedreiro + f.ajudantes * f.diariaAjudante + f.gastosDia;
  const custo = dias * diariaEquipe;
  const bdi = calcularBDI(f);
  const preco = custo * (1 + bdi);
  return { servico: s, dias, semanas: dias / 5, diariaEquipe, custo, bdi, preco, precoUn: preco / f.quantidade, custoUn: custo / f.quantidade };
}

/* ---------- 5) Caixa d'água e fossa ---------- */

const CAIXAS = [310, 500, 750, 1000, 1500, 2000, 3000, 5000, 7500, 10000, 15000, 20000];
export const PADRAO_ESGOTO = { 100: 'Casa simples', 130: 'Casa média', 160: 'Casa de alto padrão' };
export const CLIMAS = { frio: 'Frio (mês mais frio até 10 °C)', medio: 'Ameno (de 10 a 20 °C)', quente: 'Quente (acima de 20 °C)' };
// Litros por m² por dia que o chão bebe
export const SOLOS_INFILTRACAO = { 90: 'Arenoso (a água some rápido)', 60: 'Misturado', 40: 'Barro firme (a água demora)' };
const K_LODO = { frio: 94, medio: 65, quente: 57 }; // primeiro ano; cada ano a mais soma 40

function tempoDetencao(litrosDia) {
  const faixas = [[1500, 1], [3000, 0.92], [4500, 0.83], [6000, 0.75], [7500, 0.67], [9000, 0.58]];
  return (faixas.find(([ate]) => litrosDia <= ate) || [0, 0.5])[1];
}

export function calcularAguaEsgoto(f) {
  const consumoDia = f.pessoas * f.litrosPessoa;
  const reserva = consumoDia * f.dias;
  const maior = CAIXAS[CAIXAS.length - 1];
  const unidades = Math.max(1, Math.ceil(reserva / maior));
  const caixa = CAIXAS.find(c => c >= reserva / unidades - 1e-6) || maior;

  // Fossa: V = 1000 + N (C·T + K·Lf), com lodo fresco Lf = 1 L por pessoa por dia
  const esgotoDia = f.pessoas * f.padrao;
  const T = tempoDetencao(esgotoDia);
  const K = K_LODO[f.clima] + 40 * (f.limpeza - 1);
  const fossaL = 1000 + f.pessoas * (f.padrao * T + K);
  const m3 = fossaL / 1000;
  const prof = m3 <= 6 ? 1.5 : m3 <= 10 ? 1.8 : 2.2;
  const paraCima = (v, passo) => Math.ceil(v / passo - 1e-9) * passo;
  const diam = Math.max(1.1, paraCima(Math.sqrt((4 * m3) / (Math.PI * prof)), 0.1));
  const larg = Math.max(0.8, paraCima(Math.sqrt(m3 / prof / 2), 0.05));
  const comp = Math.max(2 * larg, paraCima(m3 / prof / larg, 0.05));

  // Sumidouro redondo: contam o fundo e as paredes
  const areaInf = esgotoDia / f.solo;
  const dS = 1.5;
  let pocos = 1;
  const profundidade = n => (areaInf / n - (Math.PI * dS * dS) / 4) / (Math.PI * dS);
  while (profundidade(pocos) > 3 && pocos < 12) pocos++;
  return {
    consumoDia,
    reserva,
    caixa,
    unidades,
    pesoCheiaKg: caixa * unidades,
    esgotoDia,
    T,
    K,
    fossaL,
    prof,
    diam,
    larg,
    comp,
    areaInf,
    sumidouro: { diam: dS, prof: Math.max(1, paraCima(profundidade(pocos), 0.1)), pocos }
  };
}
