import { imprimir } from '../core/aparelho.js';
import { addBudgetEntry } from '../core/budgetBus.js';
import { lerNumero } from '../core/campos.js';
import { dbGet, dbPut } from '../core/storage.js';
import { fmtNum } from '../core/translator.js';
import {
  CAIMENTOS, CLIMAS, PADRAO_ESGOTO, SERVICOS, SOLOS_INFILTRACAO,
  calcularAguaEsgoto, calcularCaimento, calcularCorte, calcularEsquadro, calcularMaoDeObra
} from '../engines/ferramentasObra.js';
import {
  COBERTURAS, EMENDADAS, LAJES_CARGA, PAREDES, SOLOS_SPT, USOS,
  calcularAncoragem, calcularCargaPilar, calcularRampa, calcularSondagem, calcularTerreno
} from '../engines/ferramentasProjeto.js';
import { desenharCaimento, desenharEsquadro, desenharRampa, desenharTerreno } from '../svg/ferramentasSvg.js';
import { escXml } from '../svg/svgHelper.js';
import { usarCargaNaFundacao } from './viewFundacoes.js';

/**
 * Aba Ferramentas: dez calculadoras rápidas. Cada uma só descreve o que muda:
 *   padrao (formulário inicial), campos(f, tecnico), calcular(f, tecnico), mostrar(r, f, tecnico) e, se der, acoes.
 */

const n = (v, casas = 2) => fmtNum(v, casas);
const curto = v => fmtNum(v, Number.isInteger(Number(v.toFixed(2))) ? 0 : Number.isInteger(Number((v * 10).toFixed(1))) ? 1 : 2);
const brl = v => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const ton = kn => `${n(kn / 10, 1)} t`;
const nomes = obj => Object.entries(obj).map(([k, v]) => [k, v.nome || v]);

const num = (chave, rotulo, min, max, passo = 1, dica = '') => ({ t: 'num', chave, rotulo, min, max, passo, dica });
const sel = (chave, rotulo, opcoes, dica = '', aoMudar = null) => ({ t: 'sel', chave, rotulo, opcoes, dica, aoMudar });

const alerta = (nivel, texto) => `<div class="alert alert-${nivel}">${texto}</div>`;
const kpi = (nome, valor, nota = '') => `<div class="kpi-box"><div class="kpi-label">${nome}</div><div class="kpi-value">${valor}</div><div class="kpi-sub">${nota}</div></div>`;
const cartao = (titulo, corpo) => `<div class="card stack"><h2 class="card-title">${titulo}</h2>${corpo}</div>`;
const quadro = (titulo, ...kpis) => cartao(titulo, `<div class="kpi-grid">${kpis.join('')}</div>`);
const tabela = (cabeca, linhas) => `<div style="overflow-x:auto;"><table class="tech-table"><thead><tr>${cabeca.map(c => `<th>${c}</th>`).join('')}</tr></thead><tbody>${linhas.map(l => `<tr${l.marcada ? ' class="ferr-marcada"' : ''}>${(l.celulas || l).map(c => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
const dicas = (titulo, itens) => cartao(titulo, `<ul class="tip-list">${itens.map(i => `<li>${i}</li>`).join('')}</ul>`);
const desenho = svg => `<div class="card"><div class="svg-stage">${svg}</div></div>`;

const GRUPOS = [['obra', 'No canteiro'], ['estrutura', 'Estrutura e fundação'], ['projeto', 'Projeto e terreno']];
const CORES = ['#b45309', '#1d4ed8', '#0f766e', '#7e22ce', '#be123c', '#4d7c0f'];

const FERRAMENTAS = [
  {
    id: 'esquadro', grupo: 'obra', nome: 'Esquadro da obra',
    resumo: 'Marque o canto certo com a trena, sem esquadro.',
    padrao: { ladoA: 8, ladoB: 10, medida: 0 },
    campos: () => [
      [num('ladoA', 'Um lado (m)', 0.3, 100, 0.01), num('ladoB', 'Outro lado (m)', 0.3, 100, 0.01)],
      num('medida', 'Diagonal que você mediu (m)', 0, 150, 0.001, 'Deixe 0 se ainda não mediu')
    ],
    calcular: calcularEsquadro,
    mostrar(r, f) {
      const c = r.conferencia;
      const aviso = !c ? alerta('ok', `Estique a trena de ponta a ponta. Com ${n(r.diagonal, 3)} m o canto está no esquadro.`)
        : c.impossivel ? alerta('err', 'Essa diagonal não fecha com esses lados. Confira as medidas.')
          : c.ok ? alerta('ok', `No esquadro. A ponta está fora só ${n(c.foraCm, 1)} cm, dentro do aceitável.`)
            : alerta('err', `Fora do esquadro: a ponta do lado de ${curto(f.ladoB)} m saiu ${n(c.foraCm, 1)} cm. O canto está ${c.aberto ? 'aberto: traga a ponta para dentro' : 'fechado: leve a ponta para fora'} até a diagonal dar ${n(r.diagonal, 3)} m.`);
      return aviso
        + quadro('Medidas para marcar',
          kpi('Diagonal certa', `${n(r.diagonal, 3)} m`, `para ${curto(f.ladoA)} × ${curto(f.ladoB)} m`),
          r.trio ? kpi('Conferir pelo 3-4-5', r.trio.map(curto).join(' - '), `marque ${curto(r.trio[0])} m num lado e ${curto(r.trio[1])} m no outro: entre as marcas tem de dar ${curto(r.trio[2])} m`) : '',
          c && !c.impossivel ? kpi('Ângulo do canto', `${n(c.angulo, 2)}°`, `diagonal ${n(Math.abs(c.diferencaCm), 1)} cm ${c.diferencaCm >= 0 ? 'maior' : 'menor'} que a certa`) : '')
        + desenho(desenharEsquadro(f, r))
        + dicas('Para não errar', ['Meça sempre pelo mesmo lado da linha ou do prego.', 'Confira as duas diagonais do retângulo: se forem iguais, os quatro cantos estão certos.', 'Quanto maior o triângulo, menor o erro. Prefira 3-4-5 metros a 60-80-100 cm.']);
    }
  },
  {
    id: 'caimento', grupo: 'obra', nome: 'Caimento de piso e cano',
    resumo: 'Quantos centímetros descer até o ralo ou a caixa.',
    padrao: { tipo: 'box', distancia: 1.5, pct: 2 },
    campos: () => [
      sel('tipo', 'O que você vai fazer', nomes(CAIMENTOS), '', f => { f.pct = CAIMENTOS[f.tipo].pct; }),
      [num('distancia', 'Distância até o ralo ou caixa (m)', 0.2, 100, 0.1), num('pct', 'Caimento (%)', 0.2, 10, 0.1)]
    ],
    calcular: calcularCaimento,
    mostrar(r, f) {
      const c = r.caimento;
      const faixa = `${curto(c.min)}% a ${curto(c.max)}%`;
      return (r.estado === 'ok' ? alerta('ok', `Desça ${n(r.quedaCm, 1)} cm em ${curto(f.distancia)} m. ${c.dica}`)
        : r.estado === 'pouco' ? alerta('err', `Caimento pequeno demais: a água vai parar no caminho. Para ${c.nome.toLowerCase()} use de ${faixa}.`)
          : alerta('warn', `Caimento forte demais para ${c.nome.toLowerCase()}. O normal é de ${faixa}. ${c.dica}`))
        + quadro('Quanto descer',
          kpi('Diferença de altura', `${n(r.quedaCm, 1)} cm`, `do ponto mais alto até o fim, em ${curto(f.distancia)} m`),
          kpi('Em cada metro', `${n(f.pct, 1)} cm`, `o mesmo que ${curto(f.pct)}% de caimento`),
          kpi('Faixa certa', faixa, c.nome))
        + desenho(desenharCaimento(f, r))
        + cartao('Marque na linha ou na mestra', tabela(['Distância do ponto alto', 'Desce'], r.marcas.map(m => [`${n(m.m, 2)} m`, `<strong>${n(m.cm, 1)} cm</strong>`])));
    }
  },
  {
    id: 'corte', grupo: 'obra', nome: 'Corte de ferro sem desperdício',
    resumo: 'Como cortar cada barra de 12 m para sobrar menos.',
    padrao: { pecas: [{ mm: 10, compCm: 430, qtd: 8 }, { mm: 10, compCm: 320, qtd: 10 }, { mm: 5, compCm: 98, qtd: 60 }] },
    campos: () => [{ t: 'pecas' }],
    calcular: f => calcularCorte(f.pecas),
    mostrar(r) {
      if (!r.totalBarras) return alerta('warn', r.compridas.length ? 'Essas peças têm mais de 12 m. Divida em duas e some a emenda (veja a ferramenta "Emenda e ancoragem").' : 'Preencha pelo menos uma peça, com medida e quantidade.');
      const economia = r.grupos.reduce((s, g) => s + g.economia, 0);
      return (r.compridas.length ? alerta('err', `Ficou de fora: ${r.compridas.map(p => `${p.qtd} de ${n(p.compCm / 100)} m`).join(', ')}. Não existe barra maior que 12 m: divida em duas e some a emenda.`) : '')
        + (economia > 0 ? alerta('ok', `Misturando os tamanhos na mesma barra você compra ${economia} ${economia === 1 ? 'barra' : 'barras'} a menos do que cortando cada medida separada.`) : '')
        + quadro('Para comprar', kpi('Barras de 12 m', `${r.totalBarras}`, r.grupos.map(g => `${g.barras} de ${curto(g.mm)} mm`).join(' • ')), kpi('Peso', `${n(r.pesoKg, 1)} kg`, 'de todas as barras inteiras'))
        + r.grupos.map(g => {
          const medidas = [...new Set(g.padroes.flatMap(p => p.cortes))].sort((a, b) => b - a);
          return cartao(`Ferro de ${curto(g.mm)} mm: ${g.barras} barras <span class="field-hint">aproveita ${n(g.aproveitamento * 100, 0)}%</span>`,
            g.padroes.map(p => `
              <div class="ferr-corte">
                <strong>${p.vezes}×</strong>
                <div>
                  <div class="ferr-barra" role="img" aria-label="Cortes ${p.cortes.map(c => n(c / 100)).join(', ')} m">${p.cortes.map(c => `<i style="width:${c / 12}%;background:${CORES[medidas.indexOf(c) % CORES.length]}">${c >= 90 ? n(c / 100) : ''}</i>`).join('')}</div>
                  <span class="field-hint">${medidas.filter(m => p.cortes.includes(m)).map(m => `${p.cortes.filter(c => c === m).length} de ${n(m / 100)} m`).join(' + ')} • sobra ${n(p.sobraCm / 100)} m</span>
                </div>
              </div>`).join(''));
        }).join('')
        + dicas('Na hora do corte', ['A medida é a do ferro esticado, já com as dobras e os ganchos.', 'Corte primeiro as peças maiores.', 'Guarde sobra acima de 80 cm: serve para estribo, arranque e verga.']);
    },
    acoes: [{
      rotulo: '+ Salvar no Orçamento',
      async fazer(f, r, { notify }) {
        if (!r.totalBarras) return notify('Preencha as peças primeiro.');
        await addBudgetEntry({
          etapa: 'Ferragem — Plano de corte', modulo: 'ferramentas', titulo: `Corte de ferro (${r.totalBarras} barras)`,
          materiais: r.grupos.map(g => ({ codigo: `aco_${g.mm.toFixed(1).replace('.', '_')}`, nome: `Barra ${g.mm}mm (12m)`, qtd: g.barras, un: 'barra' }))
        });
        notify('Ferragem salva no Orçamento!');
      }
    }]
  },
  {
    id: 'maodeobra', grupo: 'obra', nome: 'Prazo e preço da mão de obra',
    resumo: 'Quantos dias leva e quanto cobrar.',
    padrao: { servico: 'reboco', quantidade: 100, producao: 13, pedreiros: 1, ajudantes: 1, diariaPedreiro: 220, diariaAjudante: 130, gastosDia: 40, lucro: 20, impostos: 5, administracao: 4, seguroRisco: 2, financeiro: 1 },
    campos: (f, tecnico) => {
      const un = SERVICOS[f.servico].un;
      return [
        sel('servico', 'Serviço', nomes(SERVICOS), '', x => { x.producao = SERVICOS[x.servico].prod; }),
        [num('quantidade', `Quantidade (${un})`, 0.5, 100000, 0.5), num('producao', `Cada pedreiro faz por dia (${un})`, 0.5, 1000, 0.5)],
        [num('pedreiros', 'Pedreiros', 1, 50), num('ajudantes', 'Ajudantes', 0, 50)],
        [num('diariaPedreiro', 'Diária do pedreiro (R$)', 0, 5000, 5), num('diariaAjudante', 'Diária do ajudante (R$)', 0, 5000, 5)],
        num('gastosDia', 'Almoço, transporte e ferramenta por dia (R$)', 0, 5000, 5),
        [num('lucro', 'Lucro (%)', 0, 100), num('impostos', 'Impostos sobre a nota (%)', 0, 40, 0.5)],
        ...(tecnico ? [[num('administracao', 'Administração central (%)', 0, 30, 0.5), num('seguroRisco', 'Seguro, garantia e risco (%)', 0, 20, 0.1)], num('financeiro', 'Despesa financeira (%)', 0, 10, 0.1)] : [])
      ];
    },
    calcular: (f, tecnico) => calcularMaoDeObra(tecnico ? f : { ...f, administracao: 0, seguroRisco: 0, financeiro: 0 }),
    mostrar(r, f, tecnico) {
      return alerta('ok', `${curto(f.quantidade)} ${r.servico.un} levam uns ${curto(r.dias)} ${r.dias <= 1 ? 'dia' : 'dias'} de trabalho${r.dias > 5 ? `, perto de ${n(r.semanas, 1)} semanas` : ''}. Cobrando ${brl(r.preco)} você paga a equipe e fica com o lucro escolhido.`)
        + quadro('Preço do serviço',
          kpi('Cobrar', brl(r.preco), `${brl(r.precoUn)} por ${r.servico.un}`),
          kpi('Seu custo', brl(r.custo), `${brl(r.diariaEquipe)} por dia, com a equipe toda`),
          kpi('Dias de trabalho', curto(r.dias), `${f.pedreiros} pedreiro(s) e ${f.ajudantes} ajudante(s)`),
          kpi(tecnico ? 'BDI' : 'Acréscimo sobre o custo', `${n(r.bdi * 100, 1)}%`, tecnico ? 'fórmula do TCU, Acórdão 2622/2013' : 'lucro e impostos'))
        + dicas('Antes de fechar o preço', ['A produção por dia é uma média, com ajudante. Troque pela sua: é ela que decide o prazo.', 'Conte dia de chuva, espera de material e retoque: some 10% a 20% no prazo que prometer.', 'Não entram material, encargos de carteira assinada nem aluguel de máquina.', 'Combine por escrito o que está incluído e as datas de pagamento.']);
    },
    acoes: [{
      rotulo: '+ Salvar no Orçamento',
      async fazer(f, r, { notify }) {
        await addBudgetEntry({
          etapa: 'Mão de obra', modulo: 'ferramentas', titulo: `${r.servico.nome} (${curto(f.quantidade)} ${r.servico.un}, ${curto(r.dias)} dias)`,
          materiais: [{ codigo: `mao_obra_${Date.now()}`, nome: `Mão de obra: ${r.servico.nome}`, qtd: 1, un: 'serviço', preco: Number(r.preco.toFixed(2)) }]
        });
        notify('Mão de obra salva no Orçamento!');
      }
    }]
  },
  {
    id: 'agua', grupo: 'obra', nome: 'Caixa d’água e fossa',
    resumo: 'O tamanho certo pelo número de moradores.',
    padrao: { pessoas: 4, litrosPessoa: 150, dias: 2, padrao: 130, clima: 'medio', limpeza: 1, solo: 60 },
    campos: () => [
      [num('pessoas', 'Moradores', 1, 60), num('litrosPessoa', 'Litros por pessoa por dia', 50, 400, 10)],
      sel('dias', 'Guardar água para', [[1, '1 dia'], [2, '2 dias (onde falta água)'], [3, '3 dias']]),
      sel('padrao', 'Padrão da casa (esgoto)', Object.entries(PADRAO_ESGOTO).map(([k, v]) => [Number(k), v])),
      sel('clima', 'Clima', nomes(CLIMAS)),
      [sel('limpeza', 'Limpar a fossa a cada', [[1, '1 ano'], [2, '2 anos'], [3, '3 anos'], [4, '4 anos'], [5, '5 anos']]), sel('solo', 'Como é o chão', Object.entries(SOLOS_INFILTRACAO).map(([k, v]) => [Number(k), v]))]
    ],
    calcular: calcularAguaEsgoto,
    mostrar(r, f, tecnico) {
      const s = r.sumidouro;
      return quadro('Caixa d’água',
        kpi('Comprar', `${r.unidades > 1 ? `${r.unidades} de ` : ''}${r.caixa.toLocaleString('pt-BR')} litros`, `${f.pessoas} pessoas gastam ${n(r.consumoDia, 0)} litros por dia`),
        kpi('Peso cheia', `${n(r.pesoCheiaKg / 1000, 2)} t`, 'apoie em cima de viga ou parede, nunca no meio da laje'))
        + quadro('Fossa séptica',
          kpi('Volume útil', `${n(r.fossaL, 0)} litros`, tecnico ? `V = 1000 + N(C·T + K·Lf), T = ${n(r.T)} dia, K = ${r.K}` : 'da água para baixo, sem contar a tampa'),
          kpi('Redonda', `${n(r.diam, 1)} m de largura`, `com ${n(r.prof, 1)} m de água`),
          kpi('Retangular', `${n(r.larg)} × ${n(r.comp)} m`, `com ${n(r.prof, 1)} m de água`))
        + quadro('Sumidouro (depois da fossa)',
          kpi('Poços', `${s.pocos} de ${n(s.diam, 1)} m`, `com ${n(s.prof, 1)} m de fundura abaixo do cano`),
          kpi('Parede e fundo', `${n(r.areaInf, 1)} m²`, 'área que precisa beber a água'))
        + alerta('warn', 'Fossa e sumidouro precisam de aprovação da prefeitura. A conta segue o método clássico da NBR 7229; ela foi substituída em 2024 pela NBR 17076, então confirme os números finais com quem assina o projeto.')
        + dicas('Onde colocar', ['Longe do poço de água: 15 m no mínimo, e muita prefeitura pede 30 m.', 'Pelo menos 1,50 m da casa e da divisa.', 'O fundo do sumidouro fica no mínimo 1,50 m acima da água do chão.', 'Água de chuva nunca vai para a fossa.', 'Esgoto de casa com rede na rua vai para a rede, não para a fossa.']);
    }
  },
  {
    id: 'carga', grupo: 'estrutura', nome: 'Quanto peso chega no pilar',
    resumo: 'Soma laje, parede, viga e telhado até a fundação.',
    padrao: { ladoX: 3, ladoY: 3.5, andares: 1, laje: 'h8eps', uso: 'casa', cobertura: 'lajeCeramica', metrosParede: 6.5, parede: 'furado', altura: 2.8, b: 15, h: 30 },
    campos: f => [
      [num('ladoX', 'Área do pilar: um lado (m)', 0.5, 12, 0.1), num('ladoY', 'Outro lado (m)', 0.5, 12, 0.1)],
      { t: 'nota', texto: 'Conte até a metade do caminho para o pilar vizinho, de cada lado. Pilares a cada 3 m, no meio da casa, dão 3 × 3.' },
      sel('andares', 'Pisos em cima do térreo', [[0, 'Nenhum (casa térrea)'], [1, '1 (sobrado)'], [2, '2'], [3, '3'], [4, '4']]),
      f.andares > 0 || COBERTURAS[f.cobertura].laje ? sel('laje', 'Tipo de laje', nomes(LAJES_CARGA)) : null,
      f.andares > 0 ? sel('uso', 'Uso dos pisos', nomes(USOS)) : null,
      sel('cobertura', 'Em cima de tudo', nomes(COBERTURAS)),
      [num('metrosParede', 'Parede nessa área, por andar (m)', 0, 40, 0.5), sel('parede', 'Tipo de parede', nomes(PAREDES))],
      [num('altura', 'Pé-direito (m)', 2, 6, 0.1), num('b', 'Pilar: largura (cm)', 14, 100)],
      num('h', 'Pilar: comprimento (cm)', 14, 150)
    ],
    calcular: calcularCargaPilar,
    mostrar(r, f, tecnico) {
      const c = v => (v ? n(v, 1) : '—');
      return quadro('Peso que desce',
        kpi('No pé do pilar', tecnico ? `${n(r.pilar, 0)} kN` : ton(r.pilar), tecnico ? `Nk característico (${ton(r.pilar)})` : `${n(r.pilar, 0)} kN`),
        kpi('Na fundação', tecnico ? `${n(r.fundacao, 0)} kN` : ton(r.fundacao), 'com a parede do térreo e o baldrame'),
        kpi('Área que ele segura', `${n(r.area, 1)} m²`, `${curto(f.ladoX)} × ${curto(f.ladoY)} m por andar`))
        + cartao('De onde vem o peso (kN)', tabela(['Nível', 'Laje', 'Uso e telha', 'Vigas', 'Paredes', 'Pilar', 'Soma até aqui'],
          [...r.linhas.map(l => [`<strong>${l.nome}</strong>`, c(l.laje), c(l.uso), c(l.viga), c(l.parede), c(l.coluna), `<strong>${n(l.acumulado, 1)}</strong>`]),
            ['<strong>Térreo (direto na fundação)</strong>', '—', '—', '—', c(r.terreo), '—', `<strong>${n(r.fundacao, 1)}</strong>`]]))
        + alerta('warn', 'Caixa d’água, escada, sacada e parede só de um lado não estão aqui: some à parte. Vento e peso fora do centro só o projeto estrutural considera.');
    },
    acoes: [
      { rotulo: 'Usar no cálculo do pilar', fazer(f, r, { irPara }) { usarCargaNaFundacao('pilar', r.pilar); irPara('fundacoes'); } },
      { rotulo: 'Usar no cálculo da sapata', classe: 'btn-secondary', fazer(f, r, { irPara }) { usarCargaNaFundacao('sapata', r.fundacao); irPara('fundacoes'); } }
    ]
  },
  {
    id: 'sondagem', grupo: 'estrutura', nome: 'Sondagem: o que o chão segura',
    resumo: 'Do laudo SPT para a sapata e a broca.',
    padrao: { golpes: '3, 4, 5, 7, 8, 10, 12, 15, 18, 22', apoio: 2, soloFuste: 'argila', soloPonta: 'argila', diam: 25, comp: 6, carga: 190 },
    campos: () => [
      { t: 'txt', chave: 'golpes', rotulo: 'Golpes do SPT, um por metro', dica: 'Copie do laudo, de cima para baixo, separados por vírgula. O primeiro é o de 1 m.' },
      num('apoio', 'Sapata apoiada a quantos metros', 1, 10),
      [sel('soloFuste', 'Terra ao longo da broca', nomes(SOLOS_SPT)), sel('soloPonta', 'Terra na ponta', nomes(SOLOS_SPT))],
      [sel('diam', 'Diâmetro da broca', [[20, '20 cm'], [25, '25 cm'], [30, '30 cm'], [40, '40 cm'], [50, '50 cm']]), num('comp', 'Comprimento (m)', 2, 30)],
      num('carga', 'Peso na fundação (kN)', 10, 5000, 10, '10 kN = 1 tonelada')
    ],
    calcular: calcularSondagem,
    mostrar(r, f, tecnico) {
      if (r.golpes.length < 3) return alerta('warn', 'Digite pelo menos 3 metros de sondagem.');
      const s = r.sapata;
      const e = r.escolhida;
      return (s.golpes === 0 ? alerta('err', `A sondagem não chega a ${f.apoio} m. Sem golpes nessa fundura não dá para dizer o que o chão segura.`)
        : !s.viavel ? alerta('err', `Chão fraco para sapata a ${f.apoio} m: média de ${n(s.N, 1)} golpes. Desça mais ou use broca ou estaca.`)
          : alerta('ok', `A ${f.apoio} m a média é de ${n(s.N, 1)} golpes: esse chão aceita sapata.`))
        + quadro('Sapata', kpi('Tensão admissível', s.viavel ? `${n(s.sigmaMpa)} MPa` : 'não usar', s.viavel ? `${n(s.sigmaMpa * 10, 1)} kg/cm², pela regra N/50 (de 5 a 20 golpes)` : 'menos de 5 golpes'))
        + (e ? quadro(`Broca de ${f.diam} cm com ${e.comp} m`,
          kpi('Cada uma segura', tecnico ? `${n(e.adm, 0)} kN` : ton(e.adm), tecnico ? `limitada por: ${e.governa}` : 'já com a margem de segurança'),
          kpi('Para o peso pedido', `${r.quantas} ${r.quantas === 1 ? 'broca' : 'brocas'}`, `${n(f.carga, 0)} kN no total`),
          kpi('Atrito e ponta', `${n(e.Rl, 0)} + ${n(e.Rp, 0)} kN`, 'antes da margem de segurança'))
          : alerta('warn', `Para uma broca de ${f.comp} m a sondagem precisa ir até ${f.comp + 1} m. A sua tem ${r.golpes.length} m.`))
        + (r.estacas.length ? cartao('Quanto segura em cada fundura', tabela(['Comprimento', 'Golpes na ponta', 'Cada broca segura', 'Quantas para o peso'],
          r.estacas.map(x => ({ marcada: x.comp === f.comp, celulas: [`${x.comp} m`, n(x.Np, 1), `<strong>${n(x.adm, 0)} kN</strong> (${ton(x.adm)})`, Math.ceil(f.carga / x.adm - 1e-9)] })))) : '')
        + alerta('warn', 'Estimativa pelo método Décourt-Quaresma para estaca escavada sem lama, com um tipo de terra só ao longo da broca. Não vale abaixo do nível da água nem em aterro. Quem define a fundação é o engenheiro, com o laudo na mão.');
    }
  },
  {
    id: 'ancoragem', grupo: 'estrutura', nome: 'Emenda e ancoragem do ferro',
    resumo: 'Quantos centímetros passar um ferro do outro.',
    padrao: { fck: 25, aderencia: 'boa', emendadas: 50 },
    campos: () => [
      sel('fck', 'Concreto', [[20, '20 MPa'], [25, '25 MPa'], [30, '30 MPa'], [35, '35 MPa'], [40, '40 MPa']]),
      sel('aderencia', 'Onde está o ferro', [['boa', 'Embaixo da viga, laje fina ou pilar'], ['ma', 'Em cima, em viga alta (má aderência)']], 'Em cima de viga alta o concreto assenta e agarra menos o ferro.'),
      sel('emendadas', 'Barras emendadas no mesmo lugar', Object.keys(EMENDADAS).map(k => [Number(k), Number(k) === 100 ? 'Todas (mais da metade)' : Number(k) === 50 ? 'Até metade (50%)' : `Até ${k}%`]))
    ],
    calcular: calcularAncoragem,
    mostrar(r, f, tecnico) {
      const b = r.linhas.find(l => l.mm === 10);
      return alerta('ok', `Ferro de 10 mm nesse concreto: emende passando ${b.emenda} cm um do outro. Para prender no apoio, ${b.reta} cm reto ou ${b.gancho} cm com gancho.`)
        + cartao('Quanto passar em cada bitola (cm)', tabela(['Ferro', 'Emenda em viga e laje', 'Emenda em pilar', 'Prender reto', 'Prender com gancho', ...(tecnico ? ['lb calculado'] : [])],
          r.linhas.map(l => [`<strong>${curto(l.mm)} mm</strong> (${l.pol})`, `<strong>${l.emenda}</strong>`, l.emendaPilar, l.reta, l.gancho, ...(tecnico ? [n(l.lb, 1)] : [])])))
        + (tecnico ? quadro('Parâmetros (NBR 6118, 9.3 a 9.5)', kpi('fbd', `${n(r.fbd)} MPa`, `fctd = ${n(r.fctd)} MPa`), kpi('Comprimento básico', `${n(r.vezes, 0)} Ø`, 'CA-50 nervurado, barra toda aproveitada')) : '')
        + dicas('Regras da emenda', ['Nunca emende todas as barras no mesmo lugar: desencontre.', 'Na viga, evite emendar o ferro de baixo no meio do vão e o de cima perto do pilar.', 'Emenda de pilar: logo acima da laje, com estribo mais junto nesse trecho.', 'Amarre bem com arame, com as barras encostadas.', 'Ferro acima de 32 mm não se emenda passando um pelo outro.']);
    }
  },
  {
    id: 'rampa', grupo: 'projeto', nome: 'Rampa acessível',
    resumo: 'Comprimento e descansos pela NBR 9050.',
    padrao: { desnivelCm: 60, espaco: 12 },
    campos: () => [
      num('desnivelCm', 'Altura a vencer (cm)', 2, 1200, 1),
      num('espaco', 'Espaço disponível (m)', 2, 300, 0.1, 'Se a rampa fizer volta, some os dois lados')
    ],
    calcular: calcularRampa,
    mostrar(r, f) {
      const m = r.melhor;
      return (m ? alerta('ok', `Cabe com ${m.texto}: ${n(m.inclinado)} m de rampa${m.segmentos > 1 ? ` em ${m.segmentos} trechos` : ''}, ${n(m.total)} m com as partes planas.`)
        : alerta('err', `Não cabe. A rampa mais curta permitida para ${curto(f.desnivelCm)} cm ocupa ${n(r.minimo.total)} m, com as partes planas. Faça a rampa com volta, diminua a altura ou use plataforma.`))
        + cartao('Opções permitidas', tabela(['Inclinação', 'Rampa', 'Trechos', 'Cada trecho sobe', 'Total com planos', 'No seu espaço'],
          r.opcoes.map(o => ({ marcada: o === m, celulas: [`<strong>${o.texto}</strong>`, `${n(o.inclinado)} m`, o.segmentos, `${n(o.cadaCm, 0)} cm`, `<strong>${n(o.total)} m</strong>`, !o.valida ? 'passa de 15 trechos' : o.cabe ? 'cabe' : 'não cabe'] }))))
        + desenho(desenharRampa(m || r.minimo))
        + dicas('O que mais a norma pede', ['Largura livre: 1,20 m no mínimo, 1,50 m recomendado.', 'Parte plana de 1,20 m no começo, no fim e entre os trechos, sem a porta abrir em cima dela.', 'Corrimão dos dois lados, em duas alturas: 70 cm e 92 cm.', 'Proteção na beirada para a roda não cair, e piso que não escorrega molhado.', 'Em reforma sem espaço, a norma aceita trechos curtos mais inclinados: confira na NBR 9050.']);
    }
  },
  {
    id: 'terreno', grupo: 'projeto', nome: 'O que dá para construir no terreno',
    resumo: 'Recuos, ocupação e área máxima.',
    padrao: { frente: 10, fundo: 25, recFrente: 5, recFundo: 1.5, recEsq: 1.5, recDir: 0, to: 60, ca: 1, tp: 20, andares: 2, projTerreo: 0, projTotal: 0 },
    campos: (f, tecnico) => [
      [num('frente', 'Frente (m)', 2, 500, 0.1), num('fundo', 'Fundo (m)', 2, 1000, 0.1)],
      [num('recFrente', 'Recuo da frente (m)', 0, 50, 0.1), num('recFundo', 'Recuo do fundo (m)', 0, 50, 0.1)],
      [num('recEsq', 'Recuo do lado esquerdo (m)', 0, 50, 0.1), num('recDir', 'Recuo do lado direito (m)', 0, 50, 0.1)],
      [num('to', tecnico ? 'Taxa de ocupação, TO (%)' : 'Quanto pode cobrir (%)', 1, 100), num('tp', tecnico ? 'Taxa de permeabilidade (%)' : 'Quanto fica de terra ou grama (%)', 0, 95)],
      [num('ca', 'Coeficiente de aproveitamento', 0.1, 15, 0.1), num('andares', 'Andares permitidos', 1, 40)],
      { t: 'nota', texto: 'Esses números mudam em cada cidade e bairro. Peça a "guia de uso do solo" na prefeitura.' },
      [num('projTerreo', 'Seu projeto: térreo (m²)', 0, 100000, 0.5), num('projTotal', 'Seu projeto: total (m²)', 0, 500000, 0.5)]
    ],
    calcular: calcularTerreno,
    mostrar(r, f) {
      const p = r.projeto;
      const aviso = r.terreo <= 0 ? alerta('err', 'Com esses recuos não sobra lugar para construir. Confira as medidas.')
        : p ? (p.terreoOk && p.totalOk ? alerta('ok', `Seu projeto cabe: ocupa ${n(p.to, 1)}% do terreno e usa coeficiente ${n(p.ca)}.`)
          : alerta('err', `Seu projeto passa do permitido: ${[!p.terreoOk && `o térreo pode ter até ${n(r.terreo, 1)} m²`, !p.totalOk && `o total pode ter até ${n(r.porCA, 1)} m²`].filter(Boolean).join(' e ')}.`))
          : alerta('ok', `Dá para fazer até ${n(r.terreo, 1)} m² no térreo e ${n(r.total, 1)} m² no total.`);
      return aviso
        + quadro('Limites',
          kpi('Térreo, no máximo', `${n(r.terreo, 1)} m²`, `quem limita: ${r.governaTerreo.toLowerCase()}`),
          kpi('Total construído', `${n(r.total, 1)} m²`, `quem limita: ${r.governaTotal.toLowerCase()}`),
          kpi('Terra ou grama', `${n(r.permeavel, 1)} m²`, `de ${n(r.area, 1)} m² de terreno`))
        + desenho(desenharTerreno(f, r))
        + cartao('O que cada regra permite no térreo', tabela(['Regra', 'Área'], Object.entries(r.limites).map(([k, v]) => ({ marcada: k === r.governaTerreo, celulas: [k, `<strong>${n(v, 1)} m²</strong>`] }))))
        + dicas('Fique atento', ['Janela virada para o vizinho precisa ficar a 1,50 m da divisa (Código Civil).', 'Garagem, varanda e beiral podem contar ou não na área: cada cidade tem a sua regra.', 'Antes de construir é preciso o alvará, com projeto assinado por arquiteto ou engenheiro.']);
    }
  }
];

/* ---------- Tela ---------- */

const CHAVE = 'ferramentas';
let aberta = 'esquadro';
let forms = null;

async function carregar() {
  if (forms) return;
  let salvo = null;
  try {
    salvo = await dbGet('meta', CHAVE);
  } catch {
    // sem banco, as ferramentas funcionam do mesmo jeito, só não guardam os números
  }
  forms = Object.fromEntries(FERRAMENTAS.map(x => [x.id, { ...structuredClone(x.padrao), ...(salvo?.forms?.[x.id] || {}) }]));
  if (FERRAMENTAS.some(x => x.id === salvo?.aberta)) aberta = salvo.aberta;
}
const guardar = () => dbPut('meta', { key: CHAVE, aberta, forms }).catch(() => {});

function htmlCampo(c, f) {
  if (!c) return '';
  if (Array.isArray(c)) return `<div class="row-2">${c.map(x => htmlCampo(x, f)).join('')}</div>`;
  if (c.t === 'nota') return `<p class="field-hint ferr-nota">${c.texto}</p>`;
  if (c.t === 'pecas') {
    return `
      <div class="ferr-pecas" role="group" aria-label="Peças para cortar">
        <span class="ferr-cab">Ferro</span><span class="ferr-cab">Medida (cm)</span><span class="ferr-cab">Quantas</span><span></span>
        ${f.pecas.map((p, i) => `
          <select class="select" data-peca="${i}" data-c="mm" aria-label="Bitola da peça ${i + 1}">${[5, 6.3, 8, 10, 12.5, 16, 20, 25].map(mm => `<option value="${mm}" ${p.mm === mm ? 'selected' : ''}>${curto(mm)} mm</option>`).join('')}</select>
          <input class="input" type="number" inputmode="decimal" min="5" max="3000" step="1" value="${p.compCm}" data-peca="${i}" data-c="compCm" aria-label="Medida da peça ${i + 1} em centímetros" />
          <input class="input" type="number" inputmode="numeric" min="1" max="2000" step="1" value="${p.qtd}" data-peca="${i}" data-c="qtd" aria-label="Quantidade da peça ${i + 1}" />
          <button type="button" class="btn btn-secondary btn-sm" data-tirar="${i}" aria-label="Tirar a peça ${i + 1}">✕</button>`).join('')}
      </div>
      <button type="button" class="btn btn-secondary btn-block" data-por>+ Outra medida</button>`;
  }
  const id = `fe-${c.chave}`;
  const dica = c.dica ? `<span class="field-hint">${c.dica}</span>` : '';
  if (c.t === 'sel') {
    return `<div class="field"><label for="${id}">${c.rotulo}</label><select id="${id}" class="select" data-campo="${c.chave}">${c.opcoes.map(([v, nome]) => `<option value="${v}" ${String(v) === String(f[c.chave]) ? 'selected' : ''}>${nome}</option>`).join('')}</select>${dica}</div>`;
  }
  const extra = c.t === 'txt' ? 'type="text" inputmode="text"' : `type="number" inputmode="decimal" min="${c.min}" max="${c.max}" step="${c.passo}"`;
  return `<div class="field"><label for="${id}">${c.rotulo}</label><input id="${id}" class="input" ${extra} data-campo="${c.chave}" value="${escXml(f[c.chave])}" />${dica}</div>`;
}

/** Na folha impressa os campos não saem: este resumo diz com quais números a conta foi feita. */
function resumoImpresso(ferr, f, tecnico) {
  const partes = ferr.campos(f, tecnico).flat().filter(Boolean).flatMap(c => {
    if (c.t === 'nota') return [];
    if (c.t === 'pecas') return f.pecas.map(p => `${p.qtd} peças de ${n(p.compCm / 100)} m em ferro de ${curto(p.mm)} mm`);
    const valor = c.t === 'sel' ? c.opcoes.find(([v]) => String(v) === String(f[c.chave]))?.[1] : c.t === 'num' ? curto(f[c.chave]) : escXml(f[c.chave]);
    return [`${c.rotulo}: <strong>${valor}</strong>`];
  });
  return `<div class="ferr-folha"><h1>${ferr.nome}</h1><p>${partes.join(' • ')}</p></div>`;
}

export async function mountViewFerramentas(container, appState, notify) {
  await carregar();
  if (appState.activeTab !== 'ferramentas') return; // trocou de aba enquanto carregava
  const tecnico = appState.mode === 'tecnico';
  const ferr = FERRAMENTAS.find(x => x.id === aberta);
  const f = forms[aberta];

  container.innerHTML = `
    <div class="stack">
      <div class="card no-print ferr-menu">
        ${GRUPOS.map(([g, nome]) => `
          <div>
            <h2>${nome}</h2>
            <div class="ferr-lista">${FERRAMENTAS.filter(x => x.grupo === g).map(x => `
              <button type="button" class="ferr-botao ${x.id === aberta ? 'active' : ''}" data-ferr="${x.id}" aria-pressed="${x.id === aberta}"><strong>${x.nome}</strong><span>${x.resumo}</span></button>`).join('')}</div>
          </div>`).join('')}
      </div>
      <div class="module-grid" id="ferr-corpo">
        <section class="card stack no-print">
          <h2 class="card-title">${ferr.nome}</h2>
          <div class="stack" data-campos></div>
          ${(ferr.acoes || []).map((a, i) => `<button type="button" class="btn ${a.classe || 'btn-primary'} btn-block" data-acao="${i}">${a.rotulo}</button>`).join('')}
          <button type="button" class="btn btn-secondary btn-block" data-imprimir>Imprimir Folha</button>
        </section>
        <section class="stack" data-resultado aria-live="polite"></section>
      </div>
    </div>`;

  const $ = s => container.querySelector(s);
  let r = null;
  const calcular = () => {
    r = ferr.calcular(f, tecnico);
    $('[data-resultado]').innerHTML = resumoImpresso(ferr, f, tecnico) + ferr.mostrar(r, f, tecnico);
  };

  function desenharCampos() {
    const lista = ferr.campos(f, tecnico);
    $('[data-campos]').innerHTML = lista.map(c => htmlCampo(c, f)).join('');
    const planos = lista.flat().filter(Boolean);
    container.querySelectorAll('[data-campo]').forEach(el => {
      const c = planos.find(x => x.chave === el.dataset.campo);
      if (c.t === 'sel') {
        el.addEventListener('change', () => {
          f[c.chave] = typeof c.opcoes[0][0] === 'number' ? Number(el.value) : el.value;
          c.aoMudar?.(f);
          desenharCampos(); // a escolha pode mudar os outros campos
          $(`#fe-${c.chave}`)?.focus();
          calcular();
          guardar();
        });
        return;
      }
      el.addEventListener('input', () => {
        f[c.chave] = c.t === 'num' ? lerNumero(el, f[c.chave]) : el.value;
        calcular();
      });
      el.addEventListener('change', () => {
        el.value = f[c.chave]; // mostra o número que entrou na conta
        guardar();
      });
    });

    container.querySelectorAll('[data-peca]').forEach(el => {
      const p = f.pecas[Number(el.dataset.peca)];
      const chave = el.dataset.c;
      el.addEventListener(el.tagName === 'SELECT' ? 'change' : 'input', () => {
        p[chave] = el.tagName === 'SELECT' ? Number(el.value) : Math.round(lerNumero(el, p[chave]));
        calcular();
      });
      el.addEventListener('change', () => { el.value = p[chave]; guardar(); });
    });
    container.querySelectorAll('[data-tirar]').forEach(b => b.addEventListener('click', () => {
      f.pecas.splice(Number(b.dataset.tirar), 1);
      desenharCampos();
      calcular();
      guardar();
    }));
    $('[data-por]')?.addEventListener('click', () => {
      f.pecas.push({ mm: f.pecas.at(-1)?.mm || 10, compCm: 300, qtd: 1 });
      desenharCampos();
      calcular();
      guardar();
      [...container.querySelectorAll('[data-c="compCm"]')].at(-1)?.focus();
    });
  }

  container.querySelectorAll('[data-ferr]').forEach(b => b.addEventListener('click', async () => {
    aberta = b.dataset.ferr;
    guardar();
    await mountViewFerramentas(container, appState, notify);
    const alvo = container.querySelector('#ferr-corpo');
    const topo = alvo.getBoundingClientRect().top;
    const cabecalho = document.getElementById('app-header').getBoundingClientRect().height;
    if (topo > window.innerHeight * 0.6) window.scrollBy(0, topo - cabecalho - 10); // no celular o menu ocupa a tela toda
  }));
  container.querySelectorAll('[data-acao]').forEach(b => b.addEventListener('click', () => ferr.acoes[Number(b.dataset.acao)].fazer(f, r, { notify, irPara: appState.irPara })));
  $('[data-imprimir]').addEventListener('click', () => imprimir());

  desenharCampos();
  calcular();
}
