import { SOLOS_PRESET } from '../engines/fundacoesPilares.js';
import { CARGAS_COLUNA } from '../engines/simuladorColuna.js';
import { FERROS_SAPATA, SOLOS_SIM, explicarSapata, limitesSapata, sapataCerta, situacaoSapata, tabelaSapatas } from '../engines/simuladorSapata.js';
import { criarAnimSapata } from '../svg/simSapataAnim.js';
import { criarPalcoSim, montarSim } from './simPainel.js';

const form = { lado: 90, H: 35, pilar: 20, solo: 'medio', ferro: '10-15', foraCm: 0, fck: 25, preset: 'laje', cargaKg: 12000 };
const ton = kn => `${(kn / 10).toFixed(1).replace('.', ',')} t`;

const comum = {
  medidor: { titulo: 'Peso que desce pela coluna', rotulos: ['Tranquilo até', 'Máximo permitido', 'Cede perto de'] },
  fmt: ton,
  anim: criarAnimSapata,
  limites: limitesSapata,
  valor: f => f.cargaKg / 100,
  situacao: situacaoSapata,
  explicar: explicarSapata,
  teste: { rotulo: 'Testar: ir pondo peso até ceder', passa: 3 }
};

const def = {
  ...comum,
  titulo: 'Monte a sapata e veja se o chão aguenta',
  form,
  controles: () => [
    { t: 'select', chave: 'solo', rotulo: 'Como é o chão no fundo da vala', opcoes: SOLOS_SIM },
    { t: 'select', chave: 'preset', rotulo: 'O que a coluna segura', opcoes: [...CARGAS_COLUNA.map(([v, n]) => [v, n]), ['manual', 'Outro peso (arraste abaixo)']], aoMudar: x => { const c = CARGAS_COLUNA.find(i => i[0] === x.preset); if (c) x.cargaKg = c[2]; } },
    { t: 'range', chave: 'cargaKg', rotulo: 'Peso que desce pela coluna', min: 0, max: 60000, passo: 500, texto: v => ton(v / 100), aoMudar: x => { x.preset = 'manual'; } },
    { t: 'range', chave: 'lado', rotulo: 'Lado da sapata', min: 40, max: 300, passo: 5, texto: v => `${v} × ${v} cm` },
    { t: 'range', chave: 'H', rotulo: 'Altura da sapata', min: 10, max: 85, passo: 5, texto: v => `${v} cm` },
    { t: 'select', chave: 'ferro', rotulo: 'Ferro embaixo, nos dois sentidos', opcoes: FERROS_SAPATA },
    { t: 'range', chave: 'pilar', rotulo: 'Lado da coluna', min: 14, max: 40, passo: 1, texto: v => `${v} cm` },
    { t: 'range', chave: 'foraCm', rotulo: 'Coluna fora do centro', min: 0, max: 60, passo: 5, texto: v => (v === 0 ? 'no meio' : `${v} cm para o lado`) }
  ],
  botoes: [{
    rotulo: '✓ Colocar a sapata certa',
    acao(f) {
      const r = sapataCerta(f, f.cargaKg / 100);
      if (!r) return 'Nem com 3 metros de lado esse chão segura. Aqui precisa de estaca ou broca, com projeto.';
      Object.assign(f, r);
    }
  }],
  kpis: (sit, lim, f) => [
    { nome: 'Aperto no chão', valor: `${sit.pressaoKgCm2.toFixed(1).replace('.', ',')} kg/cm²`, nota: `este chão aceita ${(lim.sigma * 100).toFixed(1).replace('.', ',')}` },
    { nome: 'Altura mínima', valor: `${lim.hMin} cm`, nota: 'para as abas não dobrarem' },
    { nome: 'Ferro embaixo', valor: lim.barras ? `${lim.barras} + ${lim.barras} barras` : 'nenhum', nota: lim.barras ? `de ${f.ferro.split('-')[0].replace('.', ',')} mm, cruzadas` : 'a norma exige' }
  ],
  trio: {
    titulo: 'A mesma coluna, com o mesmo peso',
    itens(f, v) {
      const certa = sapataCerta(f, v) || {};
      const base = { ...f, ...certa };
      const leg = (s, l) => `${l.params.lado} × ${l.params.lado}, altura ${l.params.H} cm`;
      return [
        { nome: 'Pequena', f: { ...base, lado: Math.max(40, Math.round((base.lado * 0.55) / 5) * 5) }, v, legenda: leg },
        { nome: 'Baixa e sem ferro', f: { ...base, H: 10, ferro: '0' }, v, legenda: leg },
        { nome: 'Certa', f: base, v, legenda: leg }
      ];
    }
  },
  modos: {
    titulo: 'Onde e como uma sapata cede',
    ativo: (sit, lim) => lim.modoColapso,
    itens: [
      { id: 'chao', nome: 'Afunda no chão', sinal: 'Trinca na diagonal, em escada, saindo do canto de porta e janela. Porta que começa a prender.', fazer: 'sapata maior, ir até chão mais firme ou usar broca. Nunca apoie em aterro.' },
      { id: 'furo', nome: 'A coluna fura a sapata', sinal: 'Sapata baixa. Por fora quase não se vê nada antes de acontecer.', fazer: 'aumentar a altura da sapata. Largura não resolve isso.' },
      { id: 'dobra', nome: 'As abas dobram e racham', sinal: 'Sapata larga e baixa, sem ferro embaixo ou com o ferro encostado na terra e enferrujado.', fazer: 'malha nos dois sentidos, em cima de concreto magro, com 5 cm de cobertura.' },
      { id: 'tomba', nome: 'Tomba para um lado', sinal: 'Coluna encostada na divisa, na beirada da sapata. A parede sai do prumo.', fazer: 'centralizar a coluna ou ligar com viga de equilíbrio na sapata vizinha.' }
    ]
  },
  tabela: {
    titulo: 'Tamanho da sapata para cada chão',
    nota: f => `Sapata quadrada, coluna de ${f.pilar} cm no centro.`,
    chave: f => String(f.pilar),
    html(f) {
      const cargas = CARGAS_COLUNA.map(([, nome, kg]) => [nome, kg]);
      return `<thead><tr><th>Chão</th>${cargas.map(([n, kg]) => `<th>${n} (${kg / 1000} t)</th>`).join('')}</tr></thead>
        <tbody>${tabelaSapatas({ ...f, foraCm: 0 }, cargas.map(c => c[1] / 100)).map(l => `<tr><td><strong>${l.nome}</strong></td>${l.lados.map(x => `<td>${x ? `${x} × ${x}` : 'use estaca'}</td>`).join('')}</tr>`).join('')}</tbody>`;
    }
  },
  dicas: {
    titulo: 'O que nunca esquecer na sapata',
    itens: [
      '<strong>O chão é quem manda:</strong> terreno engana. A sondagem (SPT) custa pouco perto do preço de consertar uma casa que afundou.',
      '<strong>Vala seca e limpa:</strong> barro solto ou água no fundo é o mesmo que apoiar em esponja.',
      '<strong>Concreto magro de 5 cm embaixo</strong> e calço nos ferros, para eles não encostarem na terra.',
      '<strong>Sapatas ligadas por viga baldrame:</strong> assim uma não afunda sem levar ajuda das outras.'
    ]
  }
};

export const montarSimSapata = root => montarSim(root, def);

/* ---------- Aba Bases & Pilares: anima a sapata que acabou de ser calculada ---------- */

export function montarSapataCalculada(host, res) {
  const { Nk, sigmaMpa, ap, fck } = res.entrada;
  const { A, B, H } = res.geometria;
  const { malhaX } = res.armadura;
  const solo = SOLOS_PRESET.reduce((m, s) => (Math.abs(s.sigmaMpa - sigmaMpa) < Math.abs(m.sigmaMpa - sigmaMpa) ? s : m));
  host.innerHTML = '<h2 class="card-title">Veja a sapata trabalhando</h2><div class="stack"></div>';
  criarPalcoSim(host.lastElementChild, comum).mostrar({
    lado: Math.sqrt(A * B), H, pilar: Math.sqrt(A * B) - (A - ap), // mesma aba da sapata calculada
    solo: solo.id, ferro: `${malhaX.bitola.mm}-${malhaX.espCm}`, barras: malhaX.qtdBarras, foraCm: 0, fck, cargaKg: Nk * 100
  });
}
