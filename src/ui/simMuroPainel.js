import { PESO_ATRAS, TERRAS, TIPOS_MURO, explicarMuro, limitesMuro, muroCerto, situacaoMuro } from '../engines/simuladorMuro.js';
import { criarAnimMuro } from '../svg/simMuroAnim.js';
import { montarSim } from './simPainel.js';
import { fmtM } from './simComum.js';

const form = { tipo: 'bloco', h: 0.8, terra: 'comum', dreno: 0, base: 80, atras: 0 };
const dados = f => ({ ...f, dreno: Boolean(f.dreno) });
const fator = v => (v > 9 ? 'mais de 9' : v.toFixed(1).replace('.', ','));

const def = {
  titulo: 'Monte o muro e veja se ele segura a terra',
  form,
  medidor: { titulo: 'Altura de terra atrás do muro', rotulos: ['Tranquilo até', 'Máximo permitido', 'Cai perto de'] },
  fmt: fmtM,
  anim: criarAnimMuro,
  limites: f => limitesMuro(dados(f)),
  valor: f => f.h,
  situacao: situacaoMuro,
  explicar: explicarMuro,
  teste: { rotulo: 'Testar: ir enchendo de terra até cair', passa: 0.05 },
  controles: f => [
    { t: 'select', chave: 'tipo', rotulo: 'Tipo de muro', opcoes: TIPOS_MURO },
    { t: 'range', chave: 'h', rotulo: 'Altura da terra atrás dele', min: 0.3, max: 4, passo: 0.1, texto: fmtM },
    f.tipo !== 'bloco' && { t: 'range', chave: 'base', rotulo: 'Largura da base', min: 40, max: 350, passo: 5, texto: v => fmtM(v / 100) },
    { t: 'chips', chave: 'dreno', rotulo: 'Saída para a água', opcoes: [[1, 'Com dreno e barbacã'], [0, 'Sem dreno']] },
    { t: 'select', chave: 'terra', rotulo: 'Tipo de terra', opcoes: Object.entries(TERRAS).map(([k, t]) => [k, t.nome]) },
    { t: 'select', chave: 'atras', rotulo: 'O que tem em cima da terra', opcoes: PESO_ATRAS }
  ],
  botoes: [{
    rotulo: '✓ Colocar o muro certo',
    acao(f) {
      const r = muroCerto(dados(f), f.h);
      if (!r) return 'Essa altura passa do que um muro comum segura. Faça em degraus (dois muros mais baixos) ou peça um projeto.';
      Object.assign(f, r, { dreno: 1 });
    }
  }],
  kpis: (sit, lim, f) => [
    { nome: 'A terra empurra', valor: `${Math.round(sit.E * 100).toLocaleString('pt-BR')} kg`, nota: 'em cada metro de muro' },
    { nome: 'Parte que é só água', valor: `${Math.round(sit.agua * 100)}%`, nota: f.dreno ? 'o dreno tirou a água' : 'some se fizer o dreno' },
    { nome: 'Segurança contra tombar', valor: `${fator(sit.tomba)}×`, nota: `o certo é 2 ou mais. Escorregar: ${fator(sit.desliza)}× (certo: 1,5)` }
  ],
  trio: {
    titulo: 'A mesma altura de terra',
    itens(f, v) {
      const certo = muroCerto(dados(f), v);
      const leg = (s, l) => (l.params.tipo === 'bloco' ? 'bloco' : `base de ${fmtM(l.params.base / 100)}`);
      return [
        { nome: 'Muro comum, sem dreno', f: { ...f, tipo: 'bloco', dreno: 0 }, v, legenda: leg },
        { nome: 'Muro comum, com dreno', f: { ...f, tipo: 'bloco', dreno: 1 }, v, legenda: leg },
        { nome: 'Muro certo', f: certo ? { ...f, ...certo, dreno: 1 } : { ...f, tipo: 'L', base: 350, dreno: 1 }, v, legenda: leg }
      ];
    }
  },
  modos: {
    titulo: 'Onde e como um muro de arrimo cai',
    ativo: (sit, lim) => lim.modoColapso,
    itens: [
      { id: 'tomba', nome: 'Tomba girando no pé', sinal: 'O muro sai do prumo para fora, aos poucos, e abre uma fresta entre ele e a terra.', fazer: 'base mais larga. Em muro em L, a parte da base que entra embaixo da terra é a que mais ajuda.' },
      { id: 'desliza', nome: 'Escorrega para a frente', sinal: 'O muro continua em pé, mas a calçada da frente estufa.', fazer: 'enterrar mais a base ou fazer um dente de concreto embaixo dela.' },
      { id: 'quebra', nome: 'Parte no pé', sinal: 'Trinca deitada perto do chão ou barriga no meio do muro, do lado de fora.', fazer: 'bloco comum não é arrimo. Use concreto armado ou bloco estrutural cheio de concreto e ferro, com projeto.' }
    ]
  },
  tabela: {
    titulo: 'Largura da base para cada altura de terra',
    nota: f => `Com dreno, terra ${TERRAS[f.terra].nome.toLowerCase()}, ${f.atras ? PESO_ATRAS.find(x => x[0] === f.atras)[1].toLowerCase() : 'nada em cima'}.`,
    chave: f => [f.terra, f.atras].join(),
    html(f) {
      const alturas = [1, 1.5, 2, 2.5, 3];
      const linha = (tipo, nome) => `<tr><td><strong>${nome}</strong></td>${alturas.map(h => { const r = muroCerto({ ...dados(f), tipo }, h); return `<td>${r ? fmtM(r.base / 100) : 'projeto'}</td>`; }).join('')}</tr>`;
      return `<thead><tr><th>Muro</th>${alturas.map(h => `<th>Terra de ${fmtM(h)}</th>`).join('')}</tr></thead><tbody>${linha('pedra', 'Pesado (pedra)')}${linha('L', 'Concreto em L')}</tbody>`;
    }
  },
  dicas: {
    titulo: 'O que nunca esquecer no muro',
    itens: [
      '<strong>Dreno:</strong> brita e manta atrás do muro, cano furado embaixo e saídas de água (barbacãs) a cada 1,5 m.',
      '<strong>Nunca aterrar contra o muro do vizinho:</strong> ele foi feito para fechar o terreno, não para segurar terra.',
      '<strong>Trincou ou inclinou depois da chuva:</strong> tire as pessoas e os carros de perto, dos dois lados, e chame a Defesa Civil (199).',
      '<strong>Acima de 1 m de terra precisa de engenheiro:</strong> estes números são uma estimativa e não veem o barranco inteiro escorregando.'
    ]
  }
};

export const montarSimMuro = root => montarSim(root, def);
