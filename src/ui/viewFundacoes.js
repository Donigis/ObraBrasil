import {
  SOLOS_PRESET,
  calcularSapata,
  calcularBlocoBrocas,
  calcularBaldrame,
  calcularPilar
} from '../engines/fundacoesPilares.js';
import {
  renderSapataSvg,
  renderBaldrameSvg,
  renderBrocaSvg,
  renderPilarSvg
} from '../svg/fundacaoPilarSvg.js';
import { fmtNum, labelFor } from '../core/translator.js';
import { addBudgetEntry } from '../core/budgetBus.js';
import { lerNumero } from '../core/campos.js';
import { escXml } from '../svg/svgHelper.js';
import { montarColunaCalculada } from './simColunaPainel.js';
import { montarSapataCalculada } from './simSapataPainel.js';

let subTab = 'sapata'; // 'sapata' | 'broca' | 'baldrame' | 'pilar'

let sapForm = { nome: 'S1 — Sapatas Principais', Nk: 260, soloId: 'medio', sigmaMpa: 0.20, ap: 15, bp: 30, fck: 25, qtd: 6 };
let brocaForm = { nome: 'B1 — Blocos sobre Brocas', numBrocas: 2, diamBrocaCm: 25, profBrocaM: 4.5, fck: 25, qtdBlocos: 6 };
let baldForm = { nome: 'VB — Viga Baldrame Geral', compM: 38, bw: 15, h: 30, fck: 25 };
let pilarForm = { nome: 'P1 — Pilares Térreo', b: 15, h: 30, L: 3.0, Nk: 260, fck: 25, qtd: 8 };

/** Recebe a carga calculada em Ferramentas e deixa a tela certa aberta. */
export function usarCargaNaFundacao(qual, NkKn) {
  const Nk = Math.ceil(NkKn / 10) * 10;
  subTab = qual;
  if (qual === 'pilar') pilarForm.Nk = Nk;
  else sapForm.Nk = Nk;
}

export function mountViewFundacoes(container, appState, notify) {
  const mode = appState.mode;

  container.innerHTML = `
    <div class="stack">
      <div class="card no-print" style="padding: 10px 14px;">
        <div class="mode-switch" style="width:100%; display:grid; grid-template-columns: repeat(auto-fit, minmax(135px, 1fr)); gap:4px;">
          <button type="button" class="mode-btn ${subTab === 'sapata' ? 'active' : ''}" data-sub="sapata">Sapata Isolada</button>
          <button type="button" class="mode-btn ${subTab === 'broca' ? 'active' : ''}" data-sub="broca">Bloco + Brocas</button>
          <button type="button" class="mode-btn ${subTab === 'baldrame' ? 'active' : ''}" data-sub="baldrame">Viga Baldrame</button>
          <button type="button" class="mode-btn ${subTab === 'pilar' ? 'active' : ''}" data-sub="pilar">Pilares (NBR 6118)</button>
        </div>
      </div>

      <div id="fund-body"></div>
    </div>
  `;

  container.querySelectorAll('[data-sub]').forEach(btn => {
    btn.addEventListener('click', () => {
      subTab = btn.dataset.sub;
      mountViewFundacoes(container, appState, notify);
    });
  });

  const body = container.querySelector('#fund-body');
  if (subTab === 'sapata') renderSapataPanel(body, appState, notify, mode);
  if (subTab === 'broca') renderBrocaPanel(body, appState, notify, mode);
  if (subTab === 'baldrame') renderBaldramePanel(body, appState, notify, mode);
  if (subTab === 'pilar') renderPilarPanel(body, appState, notify, mode);
}

function renderSapataPanel(body, appState, notify, mode) {
  const res = calcularSapata(sapForm);
  const g = res.geometria;
  const q = res.quantitativos;

  body.innerHTML = `
    <div class="module-grid">
      <section class="card stack no-print">
        <h2 class="card-title">Sapata Isolada (Fundação Rasa)</h2>
        <div class="field">
          <label for="s-nome">Identificação</label>
          <input id="s-nome" class="input" type="text" value="${escXml(sapForm.nome)}" />
        </div>
        <div class="row-2">
          <div class="field">
            <label for="s-nk">${labelFor(mode, 'Peso no Pilar (kN — 100 kN ≈ 10t)', 'Carga Axial Nk (kN)')}</label>
            <input id="s-nk" class="input" type="number" min="20" max="3000" step="10" value="${sapForm.Nk}" />
            <span class="field-hint">Ref. prática: Térreo ~120 kN | Sobrado ~250–350 kN</span>
          </div>
          <div class="field">
            <label for="s-qtd">Qtd. de Sapatas Iguais</label>
            <input id="s-qtd" class="input" type="number" min="1" max="100" step="1" value="${sapForm.qtd}" />
          </div>
        </div>
        <div class="field">
          <label for="s-solo">${labelFor(mode, 'Tipo de Terreno', 'Tensão Admissível do Solo')}</label>
          <select id="s-solo" class="select">
            ${SOLOS_PRESET.map(s => `<option value="${s.id}" ${sapForm.soloId === s.id ? 'selected' : ''}>${s.nome}</option>`).join('')}
          </select>
        </div>
        <div class="row-3">
          <div class="field">
            <label for="s-ap">Pilar Lado A (cm)</label>
            <input id="s-ap" class="input" type="number" min="14" max="120" value="${sapForm.ap}" />
          </div>
          <div class="field">
            <label for="s-bp">Pilar Lado B (cm)</label>
            <input id="s-bp" class="input" type="number" min="14" max="120" value="${sapForm.bp}" />
          </div>
          <div class="field">
            <label for="s-fck">fck (MPa)</label>
            <select id="s-fck" class="select">
              <option value="20" ${sapForm.fck === 20 ? 'selected' : ''}>20 MPa</option>
              <option value="25" ${sapForm.fck === 25 ? 'selected' : ''}>25 MPa</option>
              <option value="30" ${sapForm.fck === 30 ? 'selected' : ''}>30 MPa</option>
            </select>
          </div>
        </div>
        <button type="button" id="btn-save-sap" class="btn btn-primary btn-block">+ Salvar ${sapForm.qtd} Sapata(s) no Orçamento</button>
      </section>

      <section class="stack">
        ${res.alertas.map(a => `<div class="alert alert-${a.nivel}">${mode === 'pedreiro' ? a.pedreiro : a.tecnico}</div>`).join('')}

        <div class="card stack">
          <h2 class="card-title">Resultado — ${sapForm.qtd}x ${escXml(sapForm.nome)}</h2>
          <div class="kpi-grid">
            <div class="kpi-box">
              <div class="kpi-label">Dimensões da Base</div>
              <div class="kpi-value">${g.A} × ${g.B} cm</div>
              <div class="kpi-sub">Altura H = ${g.H} cm (borda h0 = ${g.h0} cm)</div>
            </div>
            <div class="kpi-box">
              <div class="kpi-label">Malha Inferior (Grade)</div>
              <div class="kpi-value">${res.armadura.malhaX.qtdBarras} Ø${res.armadura.malhaX.bitola.mm} + ${res.armadura.malhaY.qtdBarras} Ø${res.armadura.malhaY.bitola.mm}</div>
              <div class="kpi-sub">No lado de ${g.A} cm: a cada ${res.armadura.malhaX.espCm} cm | no de ${g.B} cm: a cada ${res.armadura.malhaY.espCm} cm</div>
            </div>
            <div class="kpi-box">
              <div class="kpi-label">Concreto Total (${sapForm.qtd} un)</div>
              <div class="kpi-value">${fmtNum(q.volTotalM3, 2)} m³</div>
              <div class="kpi-sub">+ ${fmtNum(q.volMagroTotalM3, 2)} m³ magro • ~${q.sacosCimento} sacos</div>
            </div>
            <div class="kpi-box">
              <div class="kpi-label">Barras de 12m (Total)</div>
              <div class="kpi-value">${q.barrasX12m + q.barrasY12m} br malha</div>
              <div class="kpi-sub">+ ${q.barrasArranque12m} barra(s) Ø10mm arranque</div>
            </div>
          </div>
        </div>

        <div class="card">
          <div class="svg-stage">${renderSapataSvg(res, mode)}</div>
        </div>
        <div class="card stack no-print" id="s-animacao"></div>
      </section>
    </div>
  `;

  montarSapataCalculada(body.querySelector('#s-animacao'), res);
  const rerender = () => renderSapataPanel(body, appState, notify, mode);
  body.querySelector('#s-nome').addEventListener('change', e => { sapForm.nome = e.target.value; rerender(); });
  body.querySelector('#s-nk').addEventListener('change', e => { sapForm.Nk = lerNumero(e.target, sapForm.Nk); rerender(); });
  body.querySelector('#s-qtd').addEventListener('change', e => { sapForm.qtd = lerNumero(e.target, sapForm.qtd); rerender(); });
  body.querySelector('#s-ap').addEventListener('change', e => { sapForm.ap = lerNumero(e.target, sapForm.ap); rerender(); });
  body.querySelector('#s-bp').addEventListener('change', e => { sapForm.bp = lerNumero(e.target, sapForm.bp); rerender(); });
  body.querySelector('#s-fck').addEventListener('change', e => { sapForm.fck = lerNumero(e.target, sapForm.fck); rerender(); });
  body.querySelector('#s-solo').addEventListener('change', e => {
    sapForm.soloId = e.target.value;
    const solo = SOLOS_PRESET.find(s => s.id === sapForm.soloId);
    if (solo) sapForm.sigmaMpa = solo.sigmaMpa;
    rerender();
  });

  body.querySelector('#btn-save-sap').addEventListener('click', async () => {
    // Os dois sentidos da grade podem sair com bitolas diferentes
    const { malhaX, malhaY } = res.armadura;
    const barraMalha = (mm, qtd) => ({ codigo: `aco_${mm.toFixed(1).replace('.', '_')}`, nome: `Barra ${mm}mm Malha Sapata (12m)`, qtd, un: 'barra' });
    const malha = malhaX.bitola.mm === malhaY.bitola.mm
      ? [barraMalha(malhaX.bitola.mm, q.barrasX12m + q.barrasY12m)]
      : [barraMalha(malhaX.bitola.mm, q.barrasX12m), barraMalha(malhaY.bitola.mm, q.barrasY12m)];
    await addBudgetEntry({
      etapa: 'Infraestrutura — Fundações',
      modulo: 'fundacoes',
      titulo: `${sapForm.qtd}x ${sapForm.nome} (${g.A}×${g.B}×${g.H} cm)`,
      materiais: [
        { codigo: 'cimento_saco', nome: 'Cimento CP-II 50kg', qtd: q.sacosCimento, un: 'sc' },
        { codigo: 'areia_m3', nome: 'Areia Média Lavada', qtd: q.areiaM3, un: 'm³' },
        { codigo: 'brita_m3', nome: 'Brita 1', qtd: q.britaM3, un: 'm³' },
        ...malha,
        { codigo: 'aco_10_0', nome: 'Barra 10.0mm Arranque Pilar (12m)', qtd: q.barrasArranque12m, un: 'barra' }
      ]
    });
    notify(`Sapatas "${sapForm.nome}" salvas no Orçamento!`);
  });
}

function renderBrocaPanel(body, appState, notify, mode) {
  const res = calcularBlocoBrocas(brocaForm);
  const q = res.quantitativos;

  body.innerHTML = `
    <div class="module-grid">
      <section class="card stack no-print">
        <h2 class="card-title">Bloco de Coroamento sobre Brocas / Estacas</h2>
        <div class="field">
          <label for="br-nome">Identificação</label>
          <input id="br-nome" class="input" type="text" value="${escXml(brocaForm.nome)}" />
        </div>
        <div class="row-2">
          <div class="field">
            <label for="br-n">Brocas por Bloco</label>
            <select id="br-n" class="select">
              <option value="1" ${brocaForm.numBrocas === 1 ? 'selected' : ''}>1 Broca (Bloco simples)</option>
              <option value="2" ${brocaForm.numBrocas === 2 ? 'selected' : ''}>2 Brocas (Bloco duplo)</option>
              <option value="4" ${brocaForm.numBrocas === 4 ? 'selected' : ''}>4 Brocas (Carga alta)</option>
            </select>
          </div>
          <div class="field">
            <label for="br-qtd">Qtd. de Blocos</label>
            <input id="br-qtd" class="input" type="number" min="1" max="100" value="${brocaForm.qtdBlocos}" />
          </div>
        </div>
        <div class="row-3">
          <div class="field">
            <label for="br-diam">Diâmetro (cm)</label>
            <select id="br-diam" class="select">
              <option value="20" ${brocaForm.diamBrocaCm === 20 ? 'selected' : ''}>Ø20 cm</option>
              <option value="25" ${brocaForm.diamBrocaCm === 25 ? 'selected' : ''}>Ø25 cm</option>
              <option value="30" ${brocaForm.diamBrocaCm === 30 ? 'selected' : ''}>Ø30 cm</option>
            </select>
          </div>
          <div class="field">
            <label for="br-prof">Profund. (m)</label>
            <input id="br-prof" class="input" type="number" min="1.5" max="15" step="0.5" value="${brocaForm.profBrocaM}" />
          </div>
          <div class="field">
            <label for="br-fck">fck (MPa)</label>
            <select id="br-fck" class="select">
              <option value="20" ${brocaForm.fck === 20 ? 'selected' : ''}>20 MPa</option>
              <option value="25" ${brocaForm.fck === 25 ? 'selected' : ''}>25 MPa</option>
            </select>
          </div>
        </div>
        <button type="button" id="btn-save-broca" class="btn btn-primary btn-block">+ Salvar no Orçamento</button>
      </section>

      <section class="stack">
        ${res.alertas.map(a => `<div class="alert alert-${a.nivel}">${mode === 'pedreiro' ? a.pedreiro : a.tecnico}</div>`).join('')}
        <div class="card stack">
          <h2 class="card-title">Cubagem — ${brocaForm.qtdBlocos}x Blocos + ${brocaForm.qtdBlocos * brocaForm.numBrocas} Brocas</h2>
          <div class="kpi-grid">
            <div class="kpi-box">
              <div class="kpi-label">Dimensão do Bloco</div>
              <div class="kpi-value">${res.geometria.blocoA}×${res.geometria.blocoB}×${res.geometria.blocoH} cm</div>
              <div class="kpi-sub">Distância entre eixos: ${res.geometria.distEixosCm} cm</div>
            </div>
            <div class="kpi-box">
              <div class="kpi-label">Concreto Total</div>
              <div class="kpi-value">${fmtNum(q.volTotalM3, 2)} m³</div>
              <div class="kpi-sub">${q.sacosCimento} sacos • Areia ${q.areiaM3}m³ • Brita ${q.britaM3}m³</div>
            </div>
            <div class="kpi-box">
              <div class="kpi-label">Ferragem Total</div>
              <div class="kpi-value">${q.barrasLong10mm12m} br Ø10mm</div>
              <div class="kpi-sub">+ ${q.barrasEst5mm12m} br Ø5.0mm (estribos)</div>
            </div>
          </div>
        </div>
        <div class="card"><div class="svg-stage">${renderBrocaSvg(res)}</div></div>
      </section>
    </div>
  `;

  const rerender = () => renderBrocaPanel(body, appState, notify, mode);
  body.querySelector('#br-nome').addEventListener('change', e => { brocaForm.nome = e.target.value; rerender(); });
  body.querySelector('#br-n').addEventListener('change', e => { brocaForm.numBrocas = lerNumero(e.target, brocaForm.numBrocas); rerender(); });
  body.querySelector('#br-qtd').addEventListener('change', e => { brocaForm.qtdBlocos = lerNumero(e.target, brocaForm.qtdBlocos); rerender(); });
  body.querySelector('#br-diam').addEventListener('change', e => { brocaForm.diamBrocaCm = lerNumero(e.target, brocaForm.diamBrocaCm); rerender(); });
  body.querySelector('#br-prof').addEventListener('change', e => { brocaForm.profBrocaM = lerNumero(e.target, brocaForm.profBrocaM); rerender(); });
  body.querySelector('#br-fck').addEventListener('change', e => { brocaForm.fck = lerNumero(e.target, brocaForm.fck); rerender(); });

  body.querySelector('#btn-save-broca').addEventListener('click', async () => {
    await addBudgetEntry({
      etapa: 'Infraestrutura — Fundações',
      modulo: 'fundacoes',
      titulo: `${brocaForm.qtdBlocos}x ${brocaForm.nome} (${brocaForm.numBrocas} brocas Ø${brocaForm.diamBrocaCm}cm)`,
      materiais: [
        { codigo: 'cimento_saco', nome: 'Cimento CP-II 50kg', qtd: q.sacosCimento, un: 'sc' },
        { codigo: 'areia_m3', nome: 'Areia Média Lavada', qtd: q.areiaM3, un: 'm³' },
        { codigo: 'brita_m3', nome: 'Brita 1', qtd: q.britaM3, un: 'm³' },
        { codigo: 'aco_10_0', nome: 'Barra CA-50 10.0mm (12m)', qtd: q.barrasLong10mm12m, un: 'barra' },
        { codigo: 'aco_5_0', nome: 'Barra CA-60 5.0mm Estribos (12m)', qtd: q.barrasEst5mm12m, un: 'barra' }
      ]
    });
    notify(`Blocos e brocas salvos no Orçamento!`);
  });
}

function renderBaldramePanel(body, appState, notify, mode) {
  const res = calcularBaldrame(baldForm);
  const q = res.quantitativos;

  body.innerHTML = `
    <div class="module-grid">
      <section class="card stack no-print">
        <h2 class="card-title">Viga Baldrame & Impermeabilização</h2>
        <div class="field">
          <label for="vb-nome">Identificação</label>
          <input id="vb-nome" class="input" type="text" value="${escXml(baldForm.nome)}" />
        </div>
        <div class="field">
          <label for="vb-comp">Comprimento Total de Paredes / Baldrame (m)</label>
          <input id="vb-comp" class="input" type="number" min="1" max="500" step="1" value="${baldForm.compM}" />
        </div>
        <div class="row-3">
          <div class="field">
            <label for="vb-bw">Largura (cm)</label>
            <input id="vb-bw" class="input" type="number" min="14" max="50" value="${baldForm.bw}" />
          </div>
          <div class="field">
            <label for="vb-h">Altura (cm)</label>
            <input id="vb-h" class="input" type="number" min="20" max="80" value="${baldForm.h}" />
          </div>
          <div class="field">
            <label for="vb-fck">fck (MPa)</label>
            <select id="vb-fck" class="select">
              <option value="20" ${baldForm.fck === 20 ? 'selected' : ''}>20 MPa</option>
              <option value="25" ${baldForm.fck === 25 ? 'selected' : ''}>25 MPa</option>
            </select>
          </div>
        </div>
        <button type="button" id="btn-save-vb" class="btn btn-primary btn-block">+ Salvar Baldrame no Orçamento</button>
      </section>

      <section class="stack">
        ${res.alertas.map(a => `<div class="alert alert-${a.nivel}">${mode === 'pedreiro' ? a.pedreiro : a.tecnico}</div>`).join('')}
        <div class="card stack">
          <h2 class="card-title">Materiais — ${baldForm.compM} m de Baldrame (${baldForm.bw}×${baldForm.h} cm)</h2>
          <div class="kpi-grid">
            <div class="kpi-box">
              <div class="kpi-label">Concreto (+8%)</div>
              <div class="kpi-value">${fmtNum(q.volConcretoM3, 2)} m³</div>
              <div class="kpi-sub">${q.sacosCimento} sc cimento • Areia ${q.areiaM3}m³ • Brita ${q.britaM3}m³</div>
            </div>
            <div class="kpi-box">
              <div class="kpi-label">Ferragem (${q.nBarrasLong} Ø10mm)</div>
              <div class="kpi-value">${q.barras10mm12m} br Ø10mm</div>
              <div class="kpi-sub">+ ${q.barras5mm12m} br Ø5.0mm (${q.qtdEstribos} estribos c/ 15cm)</div>
            </div>
            <div class="kpi-box">
              <div class="kpi-label">Impermeabilização (${q.areaImpermM2} m²)</div>
              <div class="kpi-value">${q.argPolimericaKg} kg arg. polimérica</div>
              <div class="kpi-sub">ou ${q.tintaAsfalticaL} L de tinta asfáltica (Neutrol/similar)</div>
            </div>
          </div>
        </div>
        <div class="card"><div class="svg-stage">${renderBaldrameSvg(res, mode)}</div></div>
      </section>
    </div>
  `;

  const rerender = () => renderBaldramePanel(body, appState, notify, mode);
  body.querySelector('#vb-nome').addEventListener('change', e => { baldForm.nome = e.target.value; rerender(); });
  body.querySelector('#vb-comp').addEventListener('change', e => { baldForm.compM = lerNumero(e.target, baldForm.compM); rerender(); });
  body.querySelector('#vb-bw').addEventListener('change', e => { baldForm.bw = lerNumero(e.target, baldForm.bw); rerender(); });
  body.querySelector('#vb-h').addEventListener('change', e => { baldForm.h = lerNumero(e.target, baldForm.h); rerender(); });
  body.querySelector('#vb-fck').addEventListener('change', e => { baldForm.fck = lerNumero(e.target, baldForm.fck); rerender(); });

  body.querySelector('#btn-save-vb').addEventListener('click', async () => {
    await addBudgetEntry({
      etapa: 'Infraestrutura — Baldrame',
      modulo: 'fundacoes',
      titulo: `${baldForm.nome} (${baldForm.compM}m, ${baldForm.bw}×${baldForm.h} cm)`,
      materiais: [
        { codigo: 'cimento_saco', nome: 'Cimento CP-II 50kg', qtd: q.sacosCimento, un: 'sc' },
        { codigo: 'areia_m3', nome: 'Areia Média Lavada', qtd: q.areiaM3, un: 'm³' },
        { codigo: 'brita_m3', nome: 'Brita 1', qtd: q.britaM3, un: 'm³' },
        { codigo: 'aco_10_0', nome: 'Barra CA-50 10.0mm (12m)', qtd: q.barras10mm12m, un: 'barra' },
        { codigo: 'aco_5_0', nome: 'Barra CA-60 5.0mm Estribo (12m)', qtd: q.barras5mm12m, un: 'barra' },
        { codigo: 'impermeabilizante_kg', nome: 'Impermeabilizante Argamassa Polimérica', qtd: q.argPolimericaKg, un: 'kg' },
        { codigo: 'tabua_forma_m2', nome: 'Madeirite / Tábuas Caixaria', qtd: q.areaFormaM2, un: 'm²' }
      ]
    });
    notify(`Baldrame salvo no Orçamento Offline!`);
  });
}

function renderPilarPanel(body, appState, notify, mode) {
  const res = calcularPilar(pilarForm);
  const v = res.verificacao;
  const q = res.quantitativos;

  body.innerHTML = `
    <div class="module-grid">
      <section class="card stack no-print">
        <h2 class="card-title">Pilares de Concreto Armado (NBR 6118)</h2>
        <div class="field">
          <label for="p-nome">Identificação</label>
          <input id="p-nome" class="input" type="text" value="${escXml(pilarForm.nome)}" />
        </div>
        <div class="row-3">
          <div class="field">
            <label for="p-b">Lado b (cm)</label>
            <input id="p-b" class="input" type="number" min="12" max="100" value="${pilarForm.b}" />
          </div>
          <div class="field">
            <label for="p-h">Lado h (cm)</label>
            <input id="p-h" class="input" type="number" min="14" max="150" value="${pilarForm.h}" />
          </div>
          <div class="field">
            <label for="p-L">Altura (m)</label>
            <input id="p-L" class="input" type="number" min="2" max="8" step="0.1" value="${pilarForm.L}" />
          </div>
        </div>
        <div class="row-3">
          <div class="field">
            <label for="p-nk">${labelFor(mode, 'Carga (kN)', 'Nk (kN)')}</label>
            <input id="p-nk" class="input" type="number" min="20" max="3000" step="10" value="${pilarForm.Nk}" />
          </div>
          <div class="field">
            <label for="p-fck">fck (MPa)</label>
            <select id="p-fck" class="select">
              <option value="20" ${pilarForm.fck === 20 ? 'selected' : ''}>20 MPa</option>
              <option value="25" ${pilarForm.fck === 25 ? 'selected' : ''}>25 MPa</option>
              <option value="30" ${pilarForm.fck === 30 ? 'selected' : ''}>30 MPa</option>
            </select>
          </div>
          <div class="field">
            <label for="p-qtd">Qtd. Pilares</label>
            <input id="p-qtd" class="input" type="number" min="1" max="100" value="${pilarForm.qtd}" />
          </div>
        </div>
        <button type="button" id="btn-save-pilar" class="btn btn-primary btn-block">+ Salvar ${pilarForm.qtd} Pilar(es) no Orçamento</button>
      </section>

      <section class="stack">
        ${res.alertas.map(a => `<div class="alert alert-${a.nivel}">${mode === 'pedreiro' ? a.pedreiro : a.tecnico}</div>`).join('')}

        <div class="card stack">
          <h2 class="card-title">Detalhamento — ${pilarForm.qtd}x ${escXml(pilarForm.nome)}</h2>
          <div class="kpi-grid">
            <div class="kpi-box">
              <div class="kpi-label">Ferros em Pé (Longitudinal)</div>
              <div class="kpi-value">${v.escolha.qtdBarras} Ø${v.escolha.bitola.mm}mm (${v.escolha.bitola.pol})</div>
              <div class="kpi-sub">${q.barrasLong12m} barras de 12m (c/ espera 60cm)</div>
            </div>
            <div class="kpi-box">
              <div class="kpi-label">Estribos</div>
              <div class="kpi-value">Ø${v.phiEstMm}mm c/ ${v.sAdotado} cm</div>
              <div class="kpi-sub">${q.qtdEstribosUnit} un/pilar (${q.barrasEst12m} barras 12m)</div>
            </div>
            <div class="kpi-box">
              <div class="kpi-label">Concreto (${pilarForm.qtd} pilares)</div>
              <div class="kpi-value">${fmtNum(q.volTotalM3, 2)} m³</div>
              <div class="kpi-sub">${fmtNum(q.volUnitM3, 3)} m³/pilar • ${q.sacosCimento} sacos</div>
            </div>
            <div class="kpi-box">
              <div class="kpi-label">${labelFor(mode, 'Caixaria', 'Verificação NBR 6118')}</div>
              <div class="kpi-value">${labelFor(mode, `${fmtNum(q.areaFormaM2, 1)} m² forma`, `Ac = ${v.Ac} cm²`)}</div>
              <div class="kpi-sub">${labelFor(mode, 'Verifique o prumo nas 2 faces!', `λ = ${fmtNum(v.lambda, 1)} | γn = ${fmtNum(v.gammaN, 2)}`)}</div>
            </div>
          </div>
        </div>

        <div class="card"><div class="svg-stage">${renderPilarSvg(res, mode)}</div></div>
        <div class="card stack no-print" id="p-animacao"></div>
      </section>
    </div>
  `;

  montarColunaCalculada(body.querySelector('#p-animacao'), res);
  const rerender = () => renderPilarPanel(body, appState, notify, mode);
  body.querySelector('#p-nome').addEventListener('change', e => { pilarForm.nome = e.target.value; rerender(); });
  body.querySelector('#p-b').addEventListener('change', e => { pilarForm.b = lerNumero(e.target, pilarForm.b); rerender(); });
  body.querySelector('#p-h').addEventListener('change', e => { pilarForm.h = lerNumero(e.target, pilarForm.h); rerender(); });
  body.querySelector('#p-L').addEventListener('change', e => { pilarForm.L = lerNumero(e.target, pilarForm.L); rerender(); });
  body.querySelector('#p-nk').addEventListener('change', e => { pilarForm.Nk = lerNumero(e.target, pilarForm.Nk); rerender(); });
  body.querySelector('#p-fck').addEventListener('change', e => { pilarForm.fck = lerNumero(e.target, pilarForm.fck); rerender(); });
  body.querySelector('#p-qtd').addEventListener('change', e => { pilarForm.qtd = lerNumero(e.target, pilarForm.qtd); rerender(); });

  body.querySelector('#btn-save-pilar').addEventListener('click', async () => {
    const codLong = `aco_${String(v.escolha.bitola.mm.toFixed(1)).replace('.', '_')}`;
    const codEst = `aco_${String(v.phiEstMm.toFixed(1)).replace('.', '_')}`;
    await addBudgetEntry({
      etapa: 'Superestrutura — Pilares',
      modulo: 'fundacoes',
      titulo: `${pilarForm.qtd}x ${pilarForm.nome} (${pilarForm.b}×${pilarForm.h} cm, H=${pilarForm.L}m)`,
      materiais: [
        { codigo: 'cimento_saco', nome: 'Cimento CP-II 50kg', qtd: q.sacosCimento, un: 'sc' },
        { codigo: 'areia_m3', nome: 'Areia Média Lavada', qtd: q.areiaM3, un: 'm³' },
        { codigo: 'brita_m3', nome: 'Brita 1', qtd: q.britaM3, un: 'm³' },
        { codigo: codLong, nome: `Barra CA-50 ${v.escolha.bitola.mm}mm (12m)`, qtd: q.barrasLong12m, un: 'barra' },
        { codigo: codEst, nome: `Barra Estribo ${v.phiEstMm}mm (12m)`, qtd: q.barrasEst12m, un: 'barra' },
        { codigo: 'tabua_forma_m2', nome: 'Madeirite / Tábuas Caixaria', qtd: q.areaFormaM2, un: 'm²' }
      ]
    });
    notify(`Pilares "${pilarForm.nome}" salvos no Orçamento!`);
  });
}