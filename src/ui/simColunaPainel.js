import {
  CARGAS_COLUNA,
  colunaCerta,
  explicarColuna,
  ferroCertoColuna,
  limitesColuna,
  situacaoColuna,
  tabelaColunas
} from '../engines/simuladorColuna.js';
import { criarAnimColuna, renderFatiaColuna } from '../svg/simColunaAnim.js';
import { criarPalcoSim, montarSim } from './simPainel.js';
import { fmtM } from './simComum.js';

const ESTRIBOS = [[0, 'Sem estribo'], ...[5, 8, 10, 12, 15, 18, 20, 25, 30].map(v => [v, `A cada ${v} cm`])];
const virg = v => String(v).replace('.', ',');
const ton = kn => `${(kn / 10).toFixed(1).replace('.', ',')} t`;

const form = { b: 15, h: 30, L: 2.8, topo: 'preso', fck: 25, qtd: 4, mm: 10, sEstribo: 12, foraCm: 0, preset: 'laje', cargaKg: 12000 };

const dados = f => ({ b: f.b, h: f.h, L: f.L, topo: f.topo, fck: f.fck, qtd: f.qtd, mm: f.mm, sEstribo: f.sEstribo, foraCm: f.foraCm });

// O motor pode pedir um espaçamento fora da lista (ex.: 19 cm)
const estribosCom = s => (ESTRIBOS.some(([v]) => v === s) ? ESTRIBOS : [...ESTRIBOS, [s, `A cada ${s} cm`]].sort((a, b) => a[0] - b[0]));

const comum = {
  medidor: { titulo: 'Peso em cima da coluna', rotulos: ['Tranquilo até', 'Máximo permitido', 'Desaba perto de'] },
  fmt: ton,
  anim: criarAnimColuna,
  limites: f => limitesColuna(dados(f)),
  valor: f => f.cargaKg / 100,
  situacao: situacaoColuna,
  explicar: explicarColuna,
  teste: { rotulo: 'Testar: ir pondo peso até desabar', passa: 4 }
};

const def = {
  ...comum,
  titulo: 'Monte a coluna e veja o que ela aguenta',
  form,
  controles: f => [
    { t: 'range', chave: 'b', rotulo: 'Largura da coluna', min: 10, max: 40, passo: 1, texto: v => `${v} cm` },
    { t: 'range', chave: 'h', rotulo: 'Comprimento da coluna', min: 10, max: 60, passo: 1, texto: v => `${v} cm` },
    { t: 'range', chave: 'L', rotulo: 'Altura até a viga', min: 2, max: 6, passo: 0.1, texto: fmtM },
    { t: 'select', chave: 'topo', rotulo: 'Ponta de cima', opcoes: [['preso', 'Presa por viga ou laje'], ['solto', 'Solta (varanda ou portão sem viga)']] },
    { t: 'select', chave: 'preset', rotulo: 'O que ela segura', opcoes: [...CARGAS_COLUNA.map(([v, n]) => [v, n]), ['manual', 'Outro peso (arraste abaixo)']], aoMudar: x => { const c = CARGAS_COLUNA.find(i => i[0] === x.preset); if (c) x.cargaKg = c[2]; } },
    { t: 'range', chave: 'cargaKg', rotulo: 'Peso em cima', min: 0, max: 60000, passo: 500, texto: v => ton(v / 100), aoMudar: x => { x.preset = 'manual'; } },
    { t: 'range', chave: 'foraCm', rotulo: 'Peso fora do centro', min: 0, max: 15, passo: 1, texto: v => (v === 0 ? 'no meio' : `${v} cm para o lado`) },
    { t: 'range', chave: 'qtd', rotulo: 'Ferros em pé', min: 0, max: 12, passo: 2, texto: v => (v ? `${v} barras` : 'nenhum') },
    { t: 'select', chave: 'mm', rotulo: 'Grossura do ferro', opcoes: [[8, '8 mm (5/16")'], [10, '10 mm (3/8")'], [12.5, '12,5 mm (1/2")'], [16, '16 mm (5/8")'], [20, '20 mm (3/4")']] },
    { t: 'select', chave: 'sEstribo', rotulo: 'Estribos (5 mm)', opcoes: estribosCom(f.sEstribo) },
    { t: 'select', chave: 'fck', rotulo: 'Concreto', opcoes: [[20, '20 MPa'], [25, '25 MPa (o comum)'], [30, '30 MPa']] }
  ],
  botoes: [
    {
      rotulo: '✓ Colocar o ferro certo',
      acao(f) {
        const r = ferroCertoColuna(dados(f), f.cargaKg / 100);
        if (!r) return 'Com esse tamanho, só ferro não resolve. Use o botão de baixo ou aumente a coluna.';
        Object.assign(f, r);
      }
    },
    {
      rotulo: 'Colocar o tamanho e o ferro certos',
      classe: 'btn-secondary',
      acao(f) {
        const r = colunaCerta(dados(f), f.cargaKg / 100);
        if (!r) return f.topo === 'solto'
          ? 'Com a ponta solta nessa altura, nenhuma coluna comum passa. Prenda o topo com uma viga.'
          : 'Peso ou altura demais para uma coluna comum. Aqui precisa de engenheiro.';
        Object.assign(f, r);
      }
    }
  ],
  fatia: renderFatiaColuna,
  kpis: (sit, lim, f) => [
    { nome: 'Peso em cima', valor: ton(sit.nExterna), nota: `como ${Math.max(1, Math.round(sit.nExterna / 10))} carros populares` },
    { nome: 'Ela aguenta, com segurança', valor: lim.marcos.seguro > 0 ? ton(lim.marcos.seguro) : 'reprovada', nota: lim.marcos.seguro > 0 ? 'já com a margem da norma' : 'conserte o que está errado primeiro' },
    { nome: 'Estribo', valor: `a cada ${lim.sMax} cm`, nota: lim.precisaGancho ? 'no máximo, e gancho nos ferros do meio' : `no máximo, com ferro de ${virg(f.mm)} mm` }
  ],
  trio: {
    titulo: 'A mesma coluna, com o mesmo peso',
    itens(f, v) {
      const certo = ferroCertoColuna(dados(f), v);
      const base = certo ? { ...f, ...certo } : f;
      return [
        { nome: 'Sem estribo', f: { ...base, sEstribo: 0 }, v },
        { nome: 'Dobro da altura', f: { ...base, L: Math.min(6, f.L * 2) }, v, legenda: (s, l) => fmtM(l.params.L) },
        { nome: 'Ferro certo', f: base, v, legenda: (s, l) => `${l.params.qtd} de ${virg(l.params.mm)} mm, estribo a cada ${l.params.sEstribo}` }
      ];
    }
  },
  modos: {
    titulo: 'Onde e como uma coluna quebra',
    ativo: (sit, lim) => lim.modoColapso,
    itens: [
      { id: 'esmagamento', nome: 'Esfarela no pé ou na cabeça', sinal: 'Antes de cair aparecem trincas em pé e o concreto começa a estufar perto do chão ou logo abaixo da viga.', fazer: 'coluna maior ou concreto mais forte. Vibre bem o pé, onde costuma ficar bicheira.' },
      { id: 'flambagem', nome: 'Verga e parte no meio', sinal: 'Acontece em coluna alta e fina. Trincas deitadas de um lado só, na metade da altura.', fazer: 'aumentar a largura menor ou travar com viga no meio da altura. Mais ferro quase não ajuda.' },
      { id: 'gaiola', nome: 'Os ferros abrem para fora', sinal: 'Estribo longe, fino ou sem gancho. A casca de concreto solta em placas e aparece ferro torto.', fazer: 'estribos mais juntos, com a ponta dobrada para dentro, também dentro do encontro com a viga.' },
      { id: 'lado', nome: 'Dobra para um lado', sinal: 'A viga chega na beirada, ou um lado tem muito mais peso que o outro. Um lado esfarela e o outro trinca deitado.', fazer: 'centralizar a viga na coluna ou usar coluna mais larga nesse sentido.' }
    ]
  },
  tabela: {
    titulo: 'Quanto cada coluna segura',
    nota: f => `Concreto de ${f.fck} MPa, peso bem no centro, topo preso. É o máximo permitido, já com a margem de segurança.`,
    chave: f => String(f.fck),
    html(f) {
      const alturas = [2.8, 3.5, 4.5];
      return `<thead><tr><th>Coluna</th><th>Ferro</th>${alturas.map(a => `<th>Com ${fmtM(a)}</th>`).join('')}</tr></thead>
        <tbody>${tabelaColunas({ fck: f.fck }, alturas).map(l => `<tr><td><strong>${l.b} × ${l.h}</strong></td><td>${l.qtd} de ${virg(l.mm)} mm</td>${l.pesos.map(p => `<td>${p.seguroKg > 0 ? ton(p.seguroKg / 100) : 'fina demais'}</td>`).join('')}</tr>`).join('')}</tbody>`;
    }
  },
  dicas: {
    titulo: 'O que nunca esquecer na coluna',
    itens: [
      '<strong>Emenda do ferro:</strong> as barras de baixo passam pelo menos 50 cm para dentro da coluna de cima, amarradas.',
      '<strong>Nunca quebrar coluna pronta:</strong> não abra rasgo para cano nem conduíte. Dois centímetros a menos já tiram muita força.',
      '<strong>Ferro aparecendo e enferrujado:</strong> a ferrugem incha e solta o concreto. Escore antes de mexer e chame um engenheiro.',
      '<strong>Estes números são uma estimativa:</strong> vento, terreno que cede e viga de um lado só mudam a conta. A coluna da sua casa precisa de projeto.'
    ]
  }
};

export const montarSimColuna = root => montarSim(root, def);

/* ---------- Aba Bases & Pilares: anima o pilar que acabou de ser calculado ---------- */

export function montarColunaCalculada(host, res) {
  const { b, h, L, Nk, fck } = res.entrada;
  const { escolha, sAdotado } = res.verificacao;
  host.innerHTML = '<h2 class="card-title">Veja o pilar trabalhando</h2><div class="stack"></div>';
  criarPalcoSim(host.lastElementChild, comum).mostrar({ b, h, L, topo: 'preso', fck, qtd: escolha.qtdBarras, mm: escolha.bitola.mm, sEstribo: sAdotado, foraCm: 0, cargaKg: Nk * 100 });
}
