import { addBudgetEntry } from '../core/budgetBus.js';
import { carregarMapaPrecos } from '../core/precos.js';
import { fmtNum } from '../core/translator.js';
import {
  CAMADAS_PISO,
  ETAPAS_CASA,
  PERDA_EXTRA_REBOCO,
  TRACOS_CONCRETO_PISO,
  TRACOS_CONTRAPISO,
  calcularCasa,
  calcularParede,
  calcularPiso,
  calcularReboco
} from '../engines/materiais.js';
import { TIPOS_BLOCO, TIPOS_TELHA } from '../engines/obraGeral.js';
import { escXml } from '../svg/svgHelper.js';
import { renderCamadas, renderCompras, renderParede } from '../svg/materiaisSvg.js';
import { seletor } from './simComum.js';

let aba = 'piso'; // 'piso' | 'parede' | 'reboco' | 'casa'

const forms = {
  piso: { comp: 6, larg: 5, camadas: 'farofa', espFarofa: 4, tracoContrapiso: 'arg_contrapiso_5', espConcreto: 5, tracoConcreto: 'conc_magro', malha: false, perda: 8 },
  parede: { comp: 10, alt: 2.8, portas: 1, janelas: 1, blocoId: 'baiano_8', lados: 2, espReboco: 2, perda: 10 },
  reboco: { area: 50, esp: 2, perda: 10 },
  casa: {
    comp: 10, larg: 8, internas: 24, peDireito: 2.8, portas: 5, janelas: 5, blocoId: 'baiano_8', telhaId: 'romana', vaoLaje: 3.5, perda: 10,
    etapas: { estrutura: true, lastro: true, contrapiso: true, paredes: true, reboco: true, laje: true, telhado: true, piso: true, pintura: true }
  }
};

const ABAS = [['piso', 'Contrapiso / Piso'], ['parede', 'Parede'], ['reboco', 'Reboco'], ['casa', 'Casa inteira']];
const CONTAS = { piso: calcularPiso, parede: calcularParede, reboco: calcularReboco, casa: calcularCasa };
const ETAPA_ORCAMENTO = { piso: 'Contrapiso & Pisos', parede: 'Alvenaria & Vedação', reboco: 'Argamassas & Revestimentos' };
const brl = v => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const opcoesBloco = () => Object.entries(TIPOS_BLOCO).map(([k, b]) => [k, b.nome]);

function campo(f, chave, rotulo, { min, max, passo = 1, dica = '' }) {
  return `
    <div class="field">
      <label for="m-${chave}">${rotulo}</label>
      <input id="m-${chave}" class="input" type="number" inputmode="decimal" min="${min}" max="${max}" step="${passo}" value="${f[chave]}" />
      ${dica ? `<span class="field-hint">${dica}</span>` : ''}
    </div>`;
}

const FORMULARIO = {
  piso: f => `
    <h2 class="card-title">Quero fazer um piso</h2>
    <div class="row-2">${campo(f, 'comp', 'Comprimento (m)', { min: 0.5, max: 500, passo: 0.1 })}${campo(f, 'larg', 'Largura (m)', { min: 0.5, max: 500, passo: 0.1 })}</div>
    ${seletor({ id: 'm-camadas', rotulo: 'O que vai fazer', valor: f.camadas, opcoes: Object.entries(CAMADAS_PISO) })}
    ${f.camadas !== 'farofa' ? `
      ${campo(f, 'espConcreto', 'Grossura do concreto (cm)', { min: 3, max: 30, passo: 0.5, dica: 'Base de casa 5, calçada 6 a 7, garagem 8 a 10' })}
      ${seletor({ id: 'm-tracoConcreto', rotulo: 'Força do concreto', valor: f.tracoConcreto, opcoes: TRACOS_CONCRETO_PISO })}
      <label class="checkbox-row"><input id="m-malha" type="checkbox" ${f.malha ? 'checked' : ''} /><span>Colocar malha de ferro (garagem)</span></label>` : ''}
    ${f.camadas !== 'concreto' ? `
      ${campo(f, 'espFarofa', 'Grossura do contrapiso (cm)', { min: 2, max: 12, passo: 0.5, dica: 'O comum é 3 a 5 cm' })}
      ${seletor({ id: 'm-tracoContrapiso', rotulo: 'Traço do contrapiso (cimento por areia)', valor: f.tracoContrapiso, opcoes: TRACOS_CONTRAPISO })}` : ''}`,

  parede: f => `
    <h2 class="card-title">Quero levantar uma parede</h2>
    <div class="row-2">${campo(f, 'comp', 'Comprimento (m)', { min: 1, max: 1000, passo: 0.1 })}${campo(f, 'alt', 'Altura (m)', { min: 1, max: 10, passo: 0.1 })}</div>
    ${seletor({ id: 'm-blocoId', rotulo: 'Tijolo ou bloco', valor: f.blocoId, opcoes: opcoesBloco() })}
    <div class="row-2">${campo(f, 'portas', 'Portas (0,80 × 2,10)', { min: 0, max: 50 })}${campo(f, 'janelas', 'Janelas (1,20 × 1,20)', { min: 0, max: 50 })}</div>
    <div class="row-2">
      ${seletor({ id: 'm-lados', rotulo: 'Chapisco e reboco', valor: f.lados, opcoes: [[0, 'Não vou rebocar'], [1, 'Um lado'], [2, 'Dois lados']] })}
      ${Number(f.lados) > 0 ? campo(f, 'espReboco', 'Grossura do reboco (cm)', { min: 1, max: 5, passo: 0.5 }) : ''}
    </div>`,

  reboco: f => `
    <h2 class="card-title">Quero rebocar</h2>
    ${campo(f, 'area', 'Área para rebocar (m²)', { min: 1, max: 5000, dica: 'Comprimento × altura. Se for dos dois lados, conte duas vezes.' })}
    ${campo(f, 'esp', 'Grossura do reboco (cm)', { min: 1, max: 5, passo: 0.5, dica: 'Dentro de casa 1,5 a 2 cm, fora 2 a 2,5 cm' })}`,

  casa: f => `
    <h2 class="card-title">Quero construir uma casa</h2>
    <div class="row-2">${campo(f, 'comp', 'Comprimento (m)', { min: 2, max: 100, passo: 0.5 })}${campo(f, 'larg', 'Largura (m)', { min: 2, max: 100, passo: 0.5 })}</div>
    ${campo(f, 'internas', 'Paredes de dentro, somadas (m)', { min: 0, max: 500, dica: 'Some o comprimento de todas as divisórias' })}
    <div class="row-3">${campo(f, 'peDireito', 'Altura (m)', { min: 2, max: 6, passo: 0.1 })}${campo(f, 'portas', 'Portas', { min: 0, max: 50 })}${campo(f, 'janelas', 'Janelas', { min: 0, max: 50 })}</div>
    ${seletor({ id: 'm-blocoId', rotulo: 'Tijolo ou bloco', valor: f.blocoId, opcoes: opcoesBloco() })}
    ${f.etapas.telhado ? seletor({ id: 'm-telhaId', rotulo: 'Telha', valor: f.telhaId, opcoes: Object.entries(TIPOS_TELHA).map(([k, t]) => [k, t.nome]) }) : ''}
    ${f.etapas.laje ? campo(f, 'vaoLaje', 'Maior vão da laje (m)', { min: 1.5, max: 8.5, passo: 0.1, dica: 'Distância entre as paredes que seguram a vigota' }) : ''}
    <div class="field"><label>O que entra na conta</label>
      <div class="stack" style="gap:6px;">${ETAPAS_CASA.map(([id, nome]) => `
        <label class="checkbox-row"><input type="checkbox" data-etapa="${id}" ${f.etapas[id] ? 'checked' : ''} /><span>${nome}</span></label>`).join('')}</div>
    </div>`
};

function desenho(f, r) {
  if (aba === 'piso') return renderCamadas({ ...f, area: r.area });
  if (aba === 'parede') return renderParede({ ...f, fiadas: r.fiadas });
  return '';
}

/** Sacos por traço e grossura: deixa o pedreiro achar o jeito dele e conferir a conta. */
function tabelaComparar(c) {
  return `
    <div style="overflow-x:auto;"><table class="tech-table">
      <thead><tr><th>${c.titulo}</th>${c.grossuras.map(e => `<th>${fmtNum(e, Number.isInteger(e) ? 0 : 1)} cm</th>`).join('')}</tr></thead>
      <tbody>${c.linhas.map(l => `<tr><td>${l.escolhido ? `<strong>${l.nome}</strong>` : l.nome}</td>${l.sacos.map((s, i) => {
        const atual = l.escolhido && c.grossuras[i] === c.esp;
        return `<td${atual ? ' style="background:var(--ok-bg);color:var(--ok-text);"' : ''}>${atual ? `<strong>${s} sacos</strong>` : `${s} sacos`}</td>`;
      }).join('')}</tr>`).join('')}</tbody>
    </table></div>
    ${c.sacosOficial ? `<p class="field-hint">Chão torto ou massa muito socada gasta mais. Pelo consumo da tabela oficial (SINAPI), o contrapiso marcado daria ${c.sacosOficial} sacos.</p>` : ''}`;
}

function receita(m) {
  const { areiaLatas, britaLatas, calSacos, aguaL } = m.receita;
  const n = v => fmtNum(v, Number.isInteger(v) ? 0 : 1);
  return `
    <div class="kpi-box">
      <div class="kpi-label">${escXml(m.servico)}</div>
      <strong class="qtd">${fmtNum(m.tracos, 1)} ${m.tracos < 1.95 ? 'traço' : 'traços'}</strong>
      ${m.rendeM2 ? `<div class="kpi-sub">1 traço faz uns ${fmtNum(m.rendeM2, m.rendeM2 < 10 ? 1 : 0)} m²</div>` : ''}
      <div class="kpi-sub">Em cada traço vai:</div>
      <ul>
        <li>1 saco de cimento</li>
        <li>${n(areiaLatas)} latas de areia (${n(areiaLatas / 3)} carrinhos)</li>
        ${britaLatas > 0 ? `<li>${n(britaLatas)} latas de pedra (${n(britaLatas / 3)} carrinhos)</li>` : ''}
        ${calSacos > 0 ? `<li>${n(calSacos)} sacos de cal de 20 kg</li>` : ''}
        <li>até ${n(aguaL)} litros de água</li>
      </ul>
    </div>`;
}

export async function mountViewMateriais(container, appState, notify) {
  const precos = await carregarMapaPrecos();
  if (appState.activeTab !== 'materiais') return; // trocou de aba enquanto os preços carregavam
  const f = forms[aba];
  const r = CONTAS[aba](f);
  const preco = m => Number(precos[m.codigo]?.preco) || 0;
  const custo = lista => lista.reduce((s, m) => s + m.qtd * preco(m), 0);
  const total = custo(r.materiais);
  const qtd = codigo => r.materiais.find(m => m.codigo === codigo)?.qtd || 0;
  const tracos = r.massas.reduce((s, m) => s + m.tracos, 0);
  const img = desenho(f, r);

  container.innerHTML = `
    <div class="stack">
      <div class="card no-print" style="padding: 10px 14px;">
        <div class="mode-switch sim-troca" role="group" aria-label="O que você vai fazer">
          ${ABAS.map(([id, nome]) => `<button type="button" class="mode-btn ${aba === id ? 'active' : ''}" data-aba="${id}">${nome}</button>`).join('')}
        </div>
      </div>
      <div class="module-grid">
        <section class="card stack no-print">
          ${FORMULARIO[aba](f)}
          ${campo(f, 'perda', 'Sobra para perda e quebra (%)', { min: 0, max: 25, dica: aba === 'piso' || (aba === 'parede' && Number(f.lados) === 0) ? '' : `No chapisco e reboco a conta já soma mais ${PERDA_EXTRA_REBOCO}%, da massa que cai no chão` })}
          <button type="button" id="m-salvar" class="btn btn-primary btn-block">+ Salvar no Orçamento</button>
        </section>

        <section class="stack">
          <div class="card stack">
            <div class="mat-total"><span>Material para ${escXml(r.titulo.toLowerCase())}</span><strong>${brl(total)}</strong></div>
            ${r.massas.length ? `<div class="mat-desenho">${renderCompras({ sacos: qtd('cimento_saco'), areiaM3: qtd('areia_m3'), britaM3: qtd('brita_m3'), blocos: r.blocos || 0 })}</div>` : ''}
            <p class="field-hint">Só material, sem mão de obra. Os preços são os da aba Orçamento: troque lá pelos da sua cidade.</p>
          </div>

          ${img ? `<div class="card mat-desenho">${img}</div>` : ''}

          ${r.massas.length ? `
            <div class="card stack">
              <h2 class="card-title">Quantos traços bater <span>${fmtNum(tracos, 1)} no total</span></h2>
              <div class="mat-receita">${r.massas.map(receita).join('')}</div>
              <p class="field-hint">1 traço = 1 saco de cimento. Lata de 18 litros. Comece com menos água e vá completando: massa mole demais fica fraca.</p>
            </div>` : ''}

          ${r.comparar ? `
            <div class="card stack">
              <h2 class="card-title">Sacos de cimento para ${fmtNum(r.area, 1)} m², conforme o traço</h2>
              ${r.comparar.map(tabelaComparar).join('')}
            </div>` : ''}

          ${r.etapas ? `
            <div class="card stack">
              <h2 class="card-title">Quanto custa cada etapa</h2>
              <div style="overflow-x:auto;"><table class="tech-table">
                <thead><tr><th>Etapa</th><th>O que foi contado</th><th>Material</th></tr></thead>
                <tbody>${r.etapas.map(e => `<tr><td><strong>${e.nome}</strong></td><td>${escXml(e.detalhe)}</td><td><strong>${brl(custo(e.materiais))}</strong></td></tr>`).join('')}</tbody>
              </table></div>
              <div class="alert alert-warn">Não entram aqui: sapatas, aluguel das escoras, madeira do telhado, elétrica, encanamento, portas, janelas e mão de obra. As medidas de baldrame, colunas e cinta são as mais comuns em casa térrea; as suas quem define é o projeto do engenheiro.</div>
            </div>` : ''}

          <div class="card stack">
            <h2 class="card-title">Lista de compras</h2>
            <div style="overflow-x:auto;"><table class="tech-table">
              <thead><tr><th>Material</th><th>Quantidade</th><th>Preço</th><th>Total</th></tr></thead>
              <tbody>${r.materiais.map(m => `<tr><td><strong>${escXml(m.nome)}</strong></td><td>${fmtNum(m.qtd, Number.isInteger(m.qtd) ? 0 : 2)} ${m.un}</td><td>${brl(preco(m))}</td><td><strong>${brl(m.qtd * preco(m))}</strong></td></tr>`).join('')}</tbody>
              <tfoot><tr><td colspan="3">Total de material</td><td>${brl(total)}</td></tr></tfoot>
            </table></div>
          </div>
        </section>
      </div>
    </div>`;

  const refazer = () => mountViewMateriais(container, appState, notify);
  container.querySelectorAll('[data-aba]').forEach(b => b.addEventListener('click', () => { aba = b.dataset.aba; refazer(); }));
  container.querySelectorAll('[data-etapa]').forEach(c => c.addEventListener('change', () => { f.etapas[c.dataset.etapa] = c.checked; refazer(); }));
  container.querySelectorAll('[id^="m-"]').forEach(node => {
    const chave = node.id.slice(2);
    if (!(chave in f)) return;
    node.addEventListener('change', () => {
      if (node.type === 'checkbox') f[chave] = node.checked;
      else if (node.type === 'number') {
        // Campo vazio ou fora da faixa volta para um valor que a conta aceita
        const v = node.value === '' ? f[chave] : Number(node.value);
        f[chave] = Math.min(Number(node.max), Math.max(Number(node.min), v));
      } else f[chave] = node.value;
      refazer();
    });
  });

  container.querySelector('#m-salvar').addEventListener('click', async () => {
    if (!r.materiais.length) {
      notify('Marque pelo menos uma etapa para salvar.');
      return;
    }
    const partes = r.etapas
      ? r.etapas.map(e => ({ etapa: `Casa — ${e.nome}`, titulo: `${e.nome} (${e.detalhe})`, materiais: e.materiais }))
      : [{ etapa: ETAPA_ORCAMENTO[aba], titulo: r.titulo, materiais: r.materiais }];
    for (const p of partes) await addBudgetEntry({ ...p, modulo: 'materiais' });
    notify(`${r.titulo} salvo no Orçamento!`);
  });
}
