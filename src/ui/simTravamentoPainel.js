import { PERFIS_TRELICADA } from '../engines/lajes.js';
import {
  CENTRO,
  FERRO_NO_TRILHO,
  PESOS_TRAVAMENTO,
  explicarTravamento,
  limitesTravamento,
  situacaoTravamento,
  travamentoCerto,
  travessasDaNorma
} from '../engines/simuladorTravamento.js';
import { criarAnimTravamento } from '../svg/simTravamentoAnim.js';
import { montarSim } from './simPainel.js';
import { fmtM } from './simComum.js';

const CRUZADO = [['nada', 'Nenhum ferro cruzando'], ['malha', 'Só a malha de ferro na capa'], ['1', 'Malha e 1 travessa no meio do vão'], ['2', 'Malha e 2 travessas'], ['3', 'Malha e 3 travessas']];

const form = { modeloH: 'H8', vao: 3.5, peso: 'parede', pesoKg: 170, cruzado: 'nada', extraMm: 0 };

const dados = f => ({
  modeloH: f.modeloH, capaCm: PERFIS_TRELICADA[f.modeloH].capaMinCm, vao: f.vao, peso: f.peso, extraMm: f.extraMm,
  malha: f.cruzado !== 'nada', travessas: Number(f.cruzado) || 0
});
const kg = v => Math.round(v * 100).toLocaleString('pt-BR');
const UN = { parede: 'kg/m', ponto: 'kg', espalhado: 'kg/m²' };

const def = {
  titulo: 'Ferro de fora a fora, cruzando os trilhos: ajuda?',
  form,
  medidor: f => ({ titulo: PESOS_TRAVAMENTO[f.peso].titulo, rotulos: ['Tranquilo até', 'Máximo permitido', 'Quebra perto de'] }),
  fmt: (v, f) => `${kg(v)} ${UN[f.peso]}`,
  anim: criarAnimTravamento,
  limites: f => limitesTravamento(dados(f)),
  valor: f => f.pesoKg / 100,
  situacao: situacaoTravamento,
  explicar: explicarTravamento,
  teste: { rotulo: 'Testar: ir pondo peso até quebrar', passa: 0.1 },
  controles: f => {
    const p = PESOS_TRAVAMENTO[f.peso];
    return [
      { t: 'select', chave: 'cruzado', rotulo: 'Ferro cruzando os trilhos (de fora a fora)', opcoes: CRUZADO },
      { t: 'select', chave: 'extraMm', rotulo: 'Ferro a mais no comprimento do trilho', opcoes: FERRO_NO_TRILHO },
      { t: 'select', chave: 'peso', rotulo: 'O que vai em cima da laje', opcoes: Object.entries(PESOS_TRAVAMENTO).map(([k, x]) => [k, x.nome]), aoMudar: x => { x.pesoKg = PESOS_TRAVAMENTO[x.peso].padrao; } },
      { t: 'range', chave: 'pesoKg', rotulo: 'Peso', min: 0, max: p.max, passo: p.passo, texto: v => `${v.toLocaleString('pt-BR')} ${p.un}` },
      f.peso === 'parede' && { t: 'chips', chave: 'pesoKg', rotulo: 'Paredes comuns, de 2,80 m', opcoes: [[80, 'Drywall'], [170, 'Tijolo, meia parede'], [400, 'Tijolo até em cima'], [530, 'Bloco de 14 até em cima']] },
      f.peso === 'ponto' && { t: 'chips', chave: 'pesoKg', rotulo: 'Exemplos', opcoes: [[550, 'Caixa de 500 L'], [1100, 'Caixa de 1.000 L'], [300, 'Pontalete do telhado']] },
      { t: 'range', chave: 'vao', rotulo: 'Comprimento do trilho (vão)', min: 2, max: 8, passo: 0.1, texto: fmtM },
      { t: 'select', chave: 'modeloH', rotulo: 'Altura da laje', opcoes: Object.keys(PERFIS_TRELICADA).map(k => [k, `${k} + capa ${PERFIS_TRELICADA[k].capaMinCm} cm`]) }
    ];
  },
  botoes: [{
    rotulo: '✓ Colocar os ferros certos',
    acao(f) {
      const r = travamentoCerto(dados(f), f.pesoKg / 100);
      if (!r) return 'Nem com travessa e ferro a mais esta laje segura esse peso. Ponha uma viga embaixo dele.';
      Object.assign(f, { modeloH: r.modeloH, extraMm: r.extraMm, cruzado: r.travessas ? String(r.travessas) : 'malha' });
    }
  }],
  kpis: (sit, lim, f) => {
    const n = travessasDaNorma(f.vao);
    const reparte = f.peso !== 'espalhado';
    return [
      { nome: reparte ? 'O trilho de baixo pega' : 'Cada trilho pega', valor: reparte ? `${Math.round(sit.parte[CENTRO] * 100)}%` : 'igual', nota: reparte ? 'do peso; o resto vai para os vizinhos' : 'o ferro cruzado não muda isso' },
      { nome: 'Esforço no trilho pior', valor: `${Math.round(Math.min(sit.uso, 4) * 100)}%`, nota: 'do que ele pode levar' },
      { nome: 'A norma pede neste vão', valor: n === 0 ? 'só a malha' : `${n} travessa${n > 1 ? 's' : ''}`, nota: n === 0 ? 'travessa é obrigatória acima de 4 m' : 'de 10 cm, com 2 ferros de 6,3 mm ou mais' }
    ];
  },
  trio: {
    titulo: 'A mesma laje, com o mesmo peso',
    itens(f, v) {
      const leg = (s, l) => (l.params.peso === 'espalhado' ? 'todos iguais' : `trilho de baixo com ${Math.round(s.parte[CENTRO] * 100)}%`);
      return [
        { nome: 'Sem ferro cruzando', f: { ...f, cruzado: 'nada' }, v, legenda: leg },
        { nome: 'Com malha e travessa', f: { ...f, cruzado: '1' }, v, legenda: leg },
        { nome: 'Travessa e ferro no trilho', f: { ...f, cruzado: '1', extraMm: f.extraMm || 10 }, v, legenda: leg }
      ];
    }
  },
  tabela: {
    titulo: 'Qual ferro ajuda em quê',
    nota: () => 'O trilho trabalha no comprimento dele, de parede a parede. Por isso a direção do ferro faz toda a diferença.',
    chave: () => 'fixa',
    html: () => `<thead><tr><th>Ferro</th><th>Vencer vão maior?</th><th>Segurar parede ou caixa d’água?</th><th>Evitar trinca?</th></tr></thead>
      <tbody>
        <tr><td><strong>Malha na capa</strong>, cruzando os trilhos</td><td>Não</td><td>Ajuda: divide com os vizinhos</td><td>Sim, é a função dela</td></tr>
        <tr><td><strong>Travessa</strong>: valeta de 10 cm com 2 ferros, de fora a fora</td><td>Não, mas é obrigatória acima de 4 m</td><td>Ajuda mais: os trilhos trabalham juntos e a laje balança menos</td><td>Sim</td></tr>
        <tr><td><strong>Ferro junto do trilho</strong>, no comprimento dele</td><td>Sim</td><td>Sim: deixa o trilho mais forte</td><td>Pouco</td></tr>
        <tr><td><strong>Ferro em cima</strong>, passando por cima da viga do meio</td><td>Um pouco</td><td>Pouco</td><td>Sim, a trinca em cima da viga</td></tr>
      </tbody>`
  },
  dicas: {
    titulo: 'Como fazer a travessa',
    itens: [
      '<strong>Deixe uma valeta de 10 cm</strong> sem isopor nem lajota, de ponta a ponta, cruzando os trilhos.',
      '<strong>Dois ferros corridos embaixo</strong>, de 6,3 mm ou mais, passando por cima da base de cada trilho e por dentro da treliça.',
      '<strong>Uma linha de escora embaixo dela</strong>, porque ali vai mais concreto.',
      '<strong>Parede no sentido dos trilhos:</strong> melhor ainda é pôr dois trilhos juntos embaixo dela.',
      '<strong>Estes números são uma estimativa:</strong> o projeto do fabricante da laje manda mais. Muitos calculistas nem contam com essa ajuda e deixam ela de reserva.'
    ]
  }
};

export const montarSimTravamento = root => montarSim(root, def);
