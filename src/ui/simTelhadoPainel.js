import {
  APOIOS_TELHADO,
  CAIBROS,
  MADEIRAS,
  RIPAS,
  TELHAS,
  TERCAS,
  explicarTelhado,
  limitesTelhado,
  situacaoTelhado,
  telhadoCerto,
  vaoMaximoTelhado
} from '../engines/simuladorTelhado.js';
import { criarAnimTelhado, renderPecaTelhado } from '../svg/simTelhadoAnim.js';
import { montarSim } from './simPainel.js';
import { fmtM } from './simComum.js';

const form = {
  telha: 'romana', madeira: 'A', vao: 7, inclinacao: 30, apoio: 'tesoura',
  vaoTerca: 2.5, terca: '6x12', espTercas: 1.2, caibro: '5x6', espCaibros: 0.5, ripa: '1x5',
  extraKg: 0, amarrado: 1, tempo: 'normal'
};
const dados = f => ({ ...f, amarrado: Boolean(f.amarrado) });
const ESTADO = { ok: 'certo', limite: 'no limite', risco: 'reprovada', colapso: 'quebra' };

const def = {
  titulo: 'Monte o telhado e veja o que ele aguenta',
  form,
  medidor: { titulo: 'Peso em cima da madeira (telha molhada + o que mais puser)', rotulos: ['Tranquilo até', 'Máximo permitido', 'Cai perto de'] },
  fmt: v => `${Math.round(v * 100)} kg/m²`,
  anim: criarAnimTelhado,
  limites: f => limitesTelhado(dados(f)),
  valor: f => TELHAS[f.telha].peso + f.extraKg / 100,
  situacao: situacaoTelhado,
  explicar: explicarTelhado,
  teste: { rotulo: 'Testar: ir pondo peso até cair', passa: 0.05 },
  controles: f => {
    const comCaibro = !TELHAS[f.telha].vaoTelha;
    return [
      { t: 'select', chave: 'telha', rotulo: 'Telha', opcoes: Object.entries(TELHAS).map(([k, x]) => [k, x.nome]), aoMudar: x => { x.inclinacao = TELHAS[x.telha].minPct; } },
      { t: 'select', chave: 'madeira', rotulo: 'Madeira', opcoes: Object.entries(MADEIRAS).map(([k, x]) => [k, x.nome]) },
      { t: 'select', chave: 'apoio', rotulo: 'O que segura o telhado', opcoes: APOIOS_TELHADO },
      { t: 'range', chave: 'vao', rotulo: 'De parede a parede', min: 3, max: 12, passo: 0.5, texto: fmtM },
      { t: 'range', chave: 'inclinacao', rotulo: 'Caimento', min: 5, max: 60, passo: 1, texto: v => `${v}%` },
      { t: 'range', chave: 'vaoTerca', rotulo: f.apoio === 'parede' ? 'Terça sem apoio por' : 'Distância entre as tesouras', min: 1.5, max: 5, passo: 0.1, texto: fmtM },
      { t: 'select', chave: 'terca', rotulo: 'Terça (a viga deitada)', opcoes: TERCAS },
      { t: 'range', chave: 'espTercas', rotulo: 'Distância entre as terças', min: 0.8, max: 3, passo: 0.1, texto: fmtM },
      comCaibro && { t: 'select', chave: 'caibro', rotulo: 'Caibro', opcoes: CAIBROS },
      comCaibro && { t: 'range', chave: 'espCaibros', rotulo: 'Distância entre os caibros', min: 0.3, max: 1, passo: 0.05, texto: v => `${Math.round(v * 100)} cm` },
      comCaibro && { t: 'select', chave: 'ripa', rotulo: 'Ripa', opcoes: RIPAS },
      { t: 'range', chave: 'extraKg', rotulo: 'Peso a mais no telhado', min: 0, max: 150, passo: 5, texto: v => (v ? `${v} kg por m²` : 'nenhum') },
      { t: 'chips', chave: 'extraKg', rotulo: 'Exemplos de peso a mais', opcoes: [[0, 'Só a telha'], [15, 'Placa solar'], [25, 'Forro pendurado'], [60, 'Manta e telha por cima da velha']] },
      { t: 'chips', chave: 'tempo', rotulo: 'Tempo', opcoes: [['normal', 'Dia normal'], ['temporal', 'Temporal (120 km/h)']] },
      { t: 'select', chave: 'amarrado', rotulo: 'Amarração contra o vento', opcoes: [[1, 'Telha presa e madeira amarrada na parede'], [0, 'Só apoiado, sem amarrar']] }
    ].filter(Boolean);
  },
  botoes: [{
    rotulo: '✓ Colocar o madeiramento certo',
    acao(f) {
      const r = telhadoCerto(dados(f), f.extraKg / 100);
      if (!r) return 'Não achei madeiramento comum que aguente isso. Diminua o vão, o peso, ou peça um projeto (estrutura metálica costuma resolver).';
      Object.assign(f, r, { amarrado: 1 });
    }
  }],
  kpis: (sit, lim, f) => {
    const area = f.vao * f.vaoTerca;
    return [
      { nome: 'Peso em cada tesoura', valor: `${Math.round(((sit.q + lim.pesoMadeira) * area * 100) / 10) * 10} kg`, nota: 'telha molhada e madeira' },
      { nome: 'Altura da cumeeira', valor: fmtM(lim.alturaM), nota: `sobe ${f.inclinacao} cm a cada metro` },
      { nome: 'Vento de temporal', valor: lim.puxao > 0 ? `puxa ${Math.round(lim.puxao * 100)} kg/m²` : 'não levanta', nota: lim.puxao > 0 ? 'para cima, além do peso do telhado' : 'o peso próprio segura, menos na beirada' }
    ];
  },
  trio: {
    titulo: 'Peça por peça: quem está no sufoco?',
    montar(host) {
      return sit => {
        host.innerHTML = Object.values(sit.pecas).map(p => `
          <figure data-estado="${p.estado}"><div class="sim-mini">${renderPecaTelhado(p)}</div>
            <figcaption><strong>${p.nome}: ${ESTADO[p.estado]}</strong><span>${{
              ripa: `${Math.round(p.vao * 100)} cm de caibro a caibro`,
              telha: `${fmtM(p.vao)} de terça a terça`,
              caibro: `${fmtM(p.vao)} de terça a terça`,
              terca: `${fmtM(p.vao)} sem apoio`,
              tesoura: `${fmtM(p.vao)} de parede a parede`,
              parede: 'levando empurrão para fora'
            }[p.id]} — usa ${Math.round(Math.min(p.uso, 4) * 100)}% do que pode</span></figcaption></figure>`).join('');
      };
    }
  },
  modos: {
    titulo: 'Onde e como um telhado cai',
    ativo: sit => ({ telha: 'ripa' }[sit.modo] || sit.modo),
    itens: [
      { id: 'parede', nome: 'Pernas abrem e empurram a parede', sinal: 'Falta a linha, ou alguém serrou ela para ganhar altura. A parede trinca deitado, perto do topo, e a cumeeira afunda.', fazer: 'nunca cortar a linha. Para pé-direito alto, use viga de cumeeira apoiada em paredes ou colunas.' },
      { id: 'terca', nome: 'Terça parte no meio', sinal: 'O telhado fica ondulado quando visto de longe, e aparece goteira no fundo da onda.', fazer: 'pontalete ou tesoura no meio do vão, ou terça mais alta. Altura da peça vale muito mais que largura.' },
      { id: 'caibro', nome: 'Caibro quebra entre as terças', sinal: 'Barriga entre uma terça e outra. Costuma quebrar com alguém pisando no meio.', fazer: 'terças mais juntas ou caibro mais alto. Pise sempre em cima das terças.' },
      { id: 'ripa', nome: 'Ripa ou telha fura', sinal: 'Telha desce entre dois caibros. Em fibrocimento, a pessoa atravessa a telha.', fazer: 'caibros a cada 50 cm. Em fibrocimento nunca pise na telha: ande sobre tábuas apoiadas nas terças.' },
      { id: 'tesoura', nome: 'Tesoura cede no encaixe', sinal: 'A linha abre na emenda ou racha no encontro com a perna.', fazer: 'emenda com chapa e parafuso, terça sempre em cima dos encontros, e tesouras a cerca de 3 m.' },
      { id: 'vento', nome: 'O vento arranca', sinal: 'Telha leve batendo com vento, parafuso frouxo, beiral grande sem amarração.', fazer: 'parafuso com vedação em todas as terças e a madeira presa na cinta da parede com ferro ou chapa.' }
    ]
  },
  tabela: {
    titulo: 'Até onde cada madeira vai sem apoio',
    nota: f => `Telha ${TELHAS[f.telha].nome.toLowerCase()}, sem peso a mais. Terças a ${fmtM(f.espTercas)} uma da outra${TELHAS[f.telha].vaoTelha ? '' : ` e caibros a ${Math.round(f.espCaibros * 100)} cm`}.`,
    chave: f => [f.telha, f.espTercas, f.espCaibros].join(),
    html(f) {
      const ids = Object.keys(MADEIRAS);
      const linhas = [
        ...(TELHAS[f.telha].vaoTelha ? [] : CAIBROS.map(([m, n]) => ['caibro', m, `Caibro ${n}`])),
        ...TERCAS.map(([m, n]) => ['terca', m, `Terça ${n}`])
      ];
      return `<thead><tr><th>Peça</th>${ids.map(i => `<th>${MADEIRAS[i].nome}</th>`).join('')}</tr></thead>
        <tbody>${linhas.map(([peca, m, n]) => `<tr><td><strong>${n}</strong></td>${ids.map(i => { const v = vaoMaximoTelhado({ ...dados(f), madeira: i }, peca, m); return `<td>${v ? fmtM(v) : '—'}</td>`; }).join('')}</tr>`).join('')}</tbody>`;
    }
  },
  dicas: {
    titulo: 'O que nunca esquecer no telhado',
    itens: [
      '<strong>Pontalete em cima de laje treliçada:</strong> só na direção de uma parede embaixo. No meio da laje, ele é um peso num ponto só.',
      '<strong>Caixa d’água não vai na tesoura:</strong> mil litros pesam uma tonelada. Apoie em paredes ou em vigas próprias.',
      '<strong>Madeira seca e tratada:</strong> peça verde empena e cupim come por dentro sem aparecer.',
      '<strong>Estes números são uma estimativa:</strong> batem com as tabelas de vão do IPT para madeira boa. Nó grande, rachadura ou emenda fora do apoio diminuem muito.'
    ]
  }
};

export const montarSimTelhado = root => montarSim(root, def);
