import {
  TIPOS_BLOCO,
  TIPOS_TELHA,
  calcularAlvenaria,
  calcularEscadaBlondel,
  calcularTelhado,
  calcularAcabamentos
} from '../engines/obraGeral.js';
import { renderEscadaSvg } from '../svg/escadaSvg.js';
import { fmtNum, labelFor } from '../core/translator.js';
import { addBudgetEntry } from '../core/budgetBus.js';
import { lerNumero } from '../core/campos.js';
import { escXml } from '../svg/svgHelper.js';

const CUMEEIRA = {
  fibrocimento: { codigo: 'cumeeira_fibro_un', nome: 'Cumeeira Fibrocimento (1,10m)', un: 'un' },
  metalica: { codigo: 'cumeeira_metalica_m', nome: 'Cumeeira Metálica', un: 'm' }
};
const CUMEEIRA_CERAMICA = { codigo: 'cumeeira_ceramica_un', nome: 'Cumeeira Cerâmica', un: 'un' };

let subTab = 'alvenaria'; // 'alvenaria' | 'escada' | 'telhado' | 'acabamento'

let alvForm = { nome: 'Alvenaria Térreo', blocoId: 'baiano_8', compM: 36, altM: 2.8, qtdPortas: 4, qtdJanelas: 4, outrosVaosM2: 0, perdaPct: 10 };
let escForm = { nome: 'Escada Principal', desnivelCm: 288, larguraCm: 100, espLajeCm: 12, fck: 25, modoPiso: 'auto', pisoManualCm: 28 };
let telForm = { nome: 'Telhado Residência', telhaId: 'romana', larguraM: 8.0, comprimentoM: 10.0, beiralM: 0.6, aguas: 2, inclinacaoPct: 35, perdaPct: 5 };
let acabForm = { areaPisoM2: 65, perdaPisoPct: 10, pecaLadoACm: 60, pecaLadoBCm: 60, juntaMm: 2, tipoArgColante: 'AC-II', areaPinturaM2: 180, demaos: 2, rendimentoM2L: 9, selador: true };

export function mountViewAcabamentos(container, appState, notify) {
  const mode = appState.mode;

  container.innerHTML = `
    <div class="stack">
      <div class="card no-print" style="padding: 10px 14px;">
        <div class="mode-switch" style="width:100%; display:grid; grid-template-columns: repeat(auto-fit, minmax(135px, 1fr)); gap:4px;">
          <button type="button" class="mode-btn ${subTab === 'alvenaria' ? 'active' : ''}" data-sub="alvenaria">Alvenaria</button>
          <button type="button" class="mode-btn ${subTab === 'escada' ? 'active' : ''}" data-sub="escada">Escadas (Blondel)</button>
          <button type="button" class="mode-btn ${subTab === 'telhado' ? 'active' : ''}" data-sub="telhado">Telhados</button>
          <button type="button" class="mode-btn ${subTab === 'acabamento' ? 'active' : ''}" data-sub="acabamento">Pisos & Tinta</button>
        </div>
      </div>

      <div id="geral-body"></div>
    </div>
  `;

  container.querySelectorAll('[data-sub]').forEach(btn => {
    btn.addEventListener('click', () => {
      subTab = btn.dataset.sub;
      mountViewAcabamentos(container, appState, notify);
    });
  });

  const body = container.querySelector('#geral-body');
  if (subTab === 'alvenaria') renderAlvenaria(body, appState, notify, mode);
  if (subTab === 'escada') renderEscada(body, appState, notify, mode);
  if (subTab === 'telhado') renderTelhado(body, appState, notify, mode);
  if (subTab === 'acabamento') renderAcabamento(body, appState, notify, mode);
}

function renderAlvenaria(body, appState, notify, mode) {
  const res = calcularAlvenaria(alvForm);

  body.innerHTML = `
    <div class="module-grid">
      <section class="card stack no-print">
        <h2 class="card-title">Cálculo de Alvenaria (Tijolos e Blocos)</h2>
        <div class="field">
          <label for="a-nome">Etapa / Cômodo</label>
          <input id="a-nome" class="input" type="text" value="${escXml(alvForm.nome)}" />
        </div>
        <div class="field">
          <label for="a-bloco">Tipo de Tijolo / Bloco</label>
          <select id="a-bloco" class="select">
            ${Object.entries(TIPOS_BLOCO).map(([k, b]) => `<option value="${k}" ${alvForm.blocoId === k ? 'selected' : ''}>${b.nome}</option>`).join('')}
          </select>
        </div>
        <div class="row-2">
          <div class="field">
            <label for="a-comp">Soma das Paredes (m)</label>
            <input id="a-comp" class="input" type="number" min="1" max="1000" step="0.5" value="${alvForm.compM}" />
          </div>
          <div class="field">
            <label for="a-alt">Altura / Pé-direito (m)</label>
            <input id="a-alt" class="input" type="number" min="1" max="10" step="0.1" value="${alvForm.altM}" />
          </div>
        </div>
        <div class="row-3">
          <div class="field">
            <label for="a-portas">Nº Portas</label>
            <input id="a-portas" class="input" type="number" min="0" max="50" value="${alvForm.qtdPortas}" />
          </div>
          <div class="field">
            <label for="a-janelas">Nº Janelas</label>
            <input id="a-janelas" class="input" type="number" min="0" max="50" value="${alvForm.qtdJanelas}" />
          </div>
          <div class="field">
            <label for="a-perda">Quebra (%)</label>
            <input id="a-perda" class="input" type="number" min="0" max="25" value="${alvForm.perdaPct}" />
          </div>
        </div>
        <div class="field">
          <label for="a-outros">Outros vãos / portões para descontar (m²)</label>
          <input id="a-outros" class="input" type="number" min="0" max="200" step="0.5" value="${alvForm.outrosVaosM2}" />
        </div>
        <button type="button" id="btn-save-alv" class="btn btn-primary btn-block">+ Salvar Alvenaria no Orçamento</button>
      </section>

      <section class="stack">
        ${res.alertas.map(a => `<div class="alert alert-${a.nivel}">${mode === 'pedreiro' ? a.pedreiro : a.tecnico}</div>`).join('')}

        <div class="card stack">
          <h2 class="card-title">Resultado — ${escXml(alvForm.nome)}</h2>
          <div class="kpi-grid">
            <div class="kpi-box">
              <div class="kpi-label">Área de Parede (Líquida)</div>
              <div class="kpi-value">${fmtNum(res.areaLiquidaM2, 2)} m²</div>
              <div class="kpi-sub">Bruta: ${fmtNum(res.areaBrutaM2, 1)} m² (− ${fmtNum(res.areaVaosM2, 1)} m² vãos)</div>
            </div>
            <div class="kpi-box">
              <div class="kpi-label">Quantidade de Peças (+${alvForm.perdaPct}%)</div>
              <div class="kpi-value">${res.qtdBlocos.toLocaleString('pt-BR')} un</div>
              <div class="kpi-sub">${res.bloco.nome}</div>
            </div>
            <div class="kpi-box">
              <div class="kpi-label">Argamassa de Assentamento</div>
              <div class="kpi-value">${fmtNum(res.volArgamassaM3, 2)} m³</div>
              <div class="kpi-sub">${res.sacosCimento} sc cimento • ${res.sacosCal20kg} sc cal • ${fmtNum(res.areiaM3, 2)} m³ areia</div>
            </div>
          </div>
        </div>
      </section>
    </div>
  `;

  const rerender = () => renderAlvenaria(body, appState, notify, mode);
  body.querySelector('#a-nome').addEventListener('change', e => { alvForm.nome = e.target.value; rerender(); });
  body.querySelector('#a-bloco').addEventListener('change', e => { alvForm.blocoId = e.target.value; rerender(); });
  body.querySelector('#a-comp').addEventListener('change', e => { alvForm.compM = lerNumero(e.target, alvForm.compM); rerender(); });
  body.querySelector('#a-alt').addEventListener('change', e => { alvForm.altM = lerNumero(e.target, alvForm.altM); rerender(); });
  body.querySelector('#a-portas').addEventListener('change', e => { alvForm.qtdPortas = lerNumero(e.target, alvForm.qtdPortas); rerender(); });
  body.querySelector('#a-janelas').addEventListener('change', e => { alvForm.qtdJanelas = lerNumero(e.target, alvForm.qtdJanelas); rerender(); });
  body.querySelector('#a-perda').addEventListener('change', e => { alvForm.perdaPct = lerNumero(e.target, alvForm.perdaPct); rerender(); });
  body.querySelector('#a-outros').addEventListener('change', e => { alvForm.outrosVaosM2 = lerNumero(e.target, alvForm.outrosVaosM2); rerender(); });

  body.querySelector('#btn-save-alv').addEventListener('click', async () => {
    await addBudgetEntry({
      etapa: 'Alvenaria & Vedação',
      modulo: 'acabamentos',
      titulo: `${alvForm.nome} (${fmtNum(res.areaLiquidaM2, 1)} m²)`,
      materiais: [
        { codigo: res.bloco.codigoOrc, nome: res.bloco.nome, qtd: res.qtdBlocos, un: 'un' },
        { codigo: 'cimento_saco', nome: 'Cimento CP-II 50kg', qtd: res.sacosCimento, un: 'sc' },
        { codigo: 'cal_saco_20kg', nome: 'Cal Hidratada 20kg', qtd: res.sacosCal20kg, un: 'sc' },
        { codigo: 'areia_m3', nome: 'Areia Média Lavada', qtd: res.areiaM3, un: 'm³' }
      ]
    });
    notify(`Alvenaria "${alvForm.nome}" salva no Orçamento!`);
  });
}

function renderEscada(body, appState, notify, mode) {
  const res = calcularEscadaBlondel(escForm);
  const g = res.geometria;
  const q = res.quantitativos;

  body.innerHTML = `
    <div class="module-grid">
      <section class="card stack no-print">
        <h2 class="card-title">Escada de Concreto (Fórmula de Blondel)</h2>
        <div class="field">
          <label for="e-nome">Identificação</label>
          <input id="e-nome" class="input" type="text" value="${escXml(escForm.nome)}" />
        </div>
        <div class="row-2">
          <div class="field">
            <label for="e-h">${labelFor(mode, 'Altura piso a piso (cm)', 'Desnível H (cm)')}</label>
            <input id="e-h" class="input" type="number" min="50" max="600" step="1" value="${escForm.desnivelCm}" />
            <span class="field-hint">Ex: pé-direito 270 + laje 18 = 288 cm</span>
          </div>
          <div class="field">
            <label for="e-larg">Largura da Escada (cm)</label>
            <input id="e-larg" class="input" type="number" min="70" max="250" step="5" value="${escForm.larguraCm}" />
          </div>
        </div>
        <div class="row-2">
          <div class="field">
            <label for="e-modop">Largura do Piso (Pisada)</label>
            <select id="e-modop" class="select">
              <option value="auto" ${escForm.modoPiso === 'auto' ? 'selected' : ''}>Automático (Blondel ideal)</option>
              <option value="manual" ${escForm.modoPiso === 'manual' ? 'selected' : ''}>Digitar manual (cm)</option>
            </select>
          </div>
          ${escForm.modoPiso === 'manual' ? `
            <div class="field">
              <label for="e-pman">Piso P (cm)</label>
              <input id="e-pman" class="input" type="number" min="24" max="36" step="0.5" value="${escForm.pisoManualCm}" />
            </div>
          ` : `
            <div class="field">
              <label for="e-esp">Garganta / Laje (cm)</label>
              <input id="e-esp" class="input" type="number" min="10" max="20" step="1" value="${escForm.espLajeCm}" />
            </div>
          `}
        </div>
        <button type="button" id="btn-save-esc" class="btn btn-primary btn-block">+ Salvar Escada no Orçamento</button>
      </section>

      <section class="stack">
        ${res.alertas.map(a => `<div class="alert alert-${a.nivel}">${mode === 'pedreiro' ? a.pedreiro : a.tecnico}</div>`).join('')}

        <div class="card stack">
          <h2 class="card-title">Medidas Exatas da Escada</h2>
          <div class="kpi-grid">
            <div class="kpi-box">
              <div class="kpi-label">Degraus (Espelhos)</div>
              <div class="kpi-value">${g.numEspelhos} espelhos</div>
              <div class="kpi-sub">Altura de cada degrau: <strong>${fmtNum(g.espelhoCm, 1)} cm</strong></div>
            </div>
            <div class="kpi-box">
              <div class="kpi-label">Pisada (Piso)</div>
              <div class="kpi-value">${fmtNum(g.pisoCm, 1)} cm</div>
              <div class="kpi-sub">Blondel (2E+P): <strong>${fmtNum(g.blondel, 1)} cm</strong></div>
            </div>
            <div class="kpi-box">
              <div class="kpi-label">Espaço no Chão</div>
              <div class="kpi-value">${fmtNum(g.comprimentoTotalCm / 100, 2)} m</div>
              <div class="kpi-sub">Inclinação: ${fmtNum(g.inclinacaoGraus, 1)}°</div>
            </div>
            <div class="kpi-box">
              <div class="kpi-label">Concreto + Aço</div>
              <div class="kpi-value">${fmtNum(q.volumeTotalM3, 2)} m³</div>
              <div class="kpi-sub">${q.sacosCimento} sc • ${q.barras10mm12m} br Ø10mm • ${q.barras63mm12m} br Ø6.3mm</div>
            </div>
          </div>
        </div>

        <div class="card">
          <div class="svg-stage">${renderEscadaSvg(res, mode)}</div>
        </div>
      </section>
    </div>
  `;

  const rerender = () => renderEscada(body, appState, notify, mode);
  body.querySelector('#e-nome').addEventListener('change', e => { escForm.nome = e.target.value; rerender(); });
  body.querySelector('#e-h').addEventListener('change', e => { escForm.desnivelCm = lerNumero(e.target, escForm.desnivelCm); rerender(); });
  body.querySelector('#e-larg').addEventListener('change', e => { escForm.larguraCm = lerNumero(e.target, escForm.larguraCm); rerender(); });
  body.querySelector('#e-modop').addEventListener('change', e => { escForm.modoPiso = e.target.value; rerender(); });
  body.querySelector('#e-pman')?.addEventListener('change', e => { escForm.pisoManualCm = lerNumero(e.target, escForm.pisoManualCm); rerender(); });
  body.querySelector('#e-esp')?.addEventListener('change', e => { escForm.espLajeCm = lerNumero(e.target, escForm.espLajeCm); rerender(); });

  body.querySelector('#btn-save-esc').addEventListener('click', async () => {
    await addBudgetEntry({
      etapa: 'Superestrutura — Escadas',
      modulo: 'acabamentos',
      titulo: `${escForm.nome} (${g.numEspelhos} degraus, H=${(escForm.desnivelCm / 100).toFixed(2)}m)`,
      materiais: [
        { codigo: 'cimento_saco', nome: 'Cimento CP-II 50kg', qtd: q.sacosCimento, un: 'sc' },
        { codigo: 'areia_m3', nome: 'Areia Média Lavada', qtd: q.areiaM3, un: 'm³' },
        { codigo: 'brita_m3', nome: 'Brita 1', qtd: q.britaM3, un: 'm³' },
        { codigo: 'aco_10_0', nome: 'Barra CA-50 10.0mm (12m)', qtd: q.barras10mm12m, un: 'barra' },
        { codigo: 'aco_6_3', nome: 'Barra CA-50 6.3mm Distribuição (12m)', qtd: q.barras63mm12m, un: 'barra' },
        { codigo: 'tabua_forma_m2', nome: 'Madeirite / Caixaria Escada', qtd: q.areaFormaM2, un: 'm²' }
      ]
    });
    notify(`Escada "${escForm.nome}" salva no Orçamento!`);
  });
}

function renderTelhado(body, appState, notify, mode) {
  const res = calcularTelhado(telForm);

  body.innerHTML = `
    <div class="module-grid">
      <section class="card stack no-print">
        <h2 class="card-title">Cálculo de Telhados e Inclinação</h2>
        <div class="field">
          <label for="tl-tipo">Tipo de Telha</label>
          <select id="tl-tipo" class="select">
            ${Object.entries(TIPOS_TELHA).map(([k, t]) => `<option value="${k}" ${telForm.telhaId === k ? 'selected' : ''}>${t.nome}</option>`).join('')}
          </select>
        </div>
        <div class="row-2">
          <div class="field">
            <label for="tl-larg">Largura da Casa (sentido da queda, m)</label>
            <input id="tl-larg" class="input" type="number" min="1" max="50" step="0.5" value="${telForm.larguraM}" />
          </div>
          <div class="field">
            <label for="tl-comp">Comprimento (cumeeira, m)</label>
            <input id="tl-comp" class="input" type="number" min="1" max="60" step="0.5" value="${telForm.comprimentoM}" />
          </div>
        </div>
        <div class="row-3">
          <div class="field">
            <label for="tl-aguas">Águas</label>
            <select id="tl-aguas" class="select">
              <option value="2" ${telForm.aguas === 2 ? 'selected' : ''}>2 Águas</option>
              <option value="1" ${telForm.aguas === 1 ? 'selected' : ''}>1 Água</option>
            </select>
          </div>
          <div class="field">
            <label for="tl-incl">Inclinação (%)</label>
            <input id="tl-incl" class="input" type="number" min="3" max="80" step="1" value="${telForm.inclinacaoPct}" />
          </div>
          <div class="field">
            <label for="tl-beiral">Beiral (m)</label>
            <input id="tl-beiral" class="input" type="number" min="0" max="2" step="0.1" value="${telForm.beiralM}" />
          </div>
        </div>
        <button type="button" id="btn-save-tel" class="btn btn-primary btn-block">+ Salvar Telhado no Orçamento</button>
      </section>

      <section class="stack">
        ${res.alertas.map(a => `<div class="alert alert-${a.nivel}">${mode === 'pedreiro' ? a.pedreiro : a.tecnico}</div>`).join('')}
        <div class="card stack">
          <h2 class="card-title">Quantitativo do Telhado</h2>
          <div class="kpi-grid">
            <div class="kpi-box">
              <div class="kpi-label">Altura da Cumeeira</div>
              <div class="kpi-value">${fmtNum(res.alturaCumeeiraM, 2)} m</div>
              <div class="kpi-sub">Caimento ${res.inclinacaoPct}% (${fmtNum(res.anguloGraus, 1)}°)</div>
            </div>
            <div class="kpi-box">
              <div class="kpi-label">Área Inclinada Real</div>
              <div class="kpi-value">${fmtNum(res.areaInclinadaM2, 2)} m²</div>
              <div class="kpi-sub">Planta c/ beiral: ${fmtNum(res.areaPlantaM2, 1)} m² • Caibro: ${fmtNum(res.compCaibroAguaM, 2)} m</div>
            </div>
            <div class="kpi-box">
              <div class="kpi-label">Quantidade de Telhas (+5%)</div>
              <div class="kpi-value">${res.qtdTelhas.toLocaleString('pt-BR')} ${telForm.telhaId === 'metalica' ? 'm²' : 'un'}</div>
              <div class="kpi-sub">${res.qtdCumeeiras > 0 ? `+ ${res.qtdCumeeiras} cumeeiras` : 'Telhado 1 água (prever rufo no topo)'}</div>
            </div>
          </div>
        </div>
      </section>
    </div>
  `;

  const rerender = () => renderTelhado(body, appState, notify, mode);
  body.querySelector('#tl-tipo').addEventListener('change', e => {
    telForm.telhaId = e.target.value;
    telForm.inclinacaoPct = TIPOS_TELHA[telForm.telhaId].inclRecPct;
    rerender();
  });
  body.querySelector('#tl-larg').addEventListener('change', e => { telForm.larguraM = lerNumero(e.target, telForm.larguraM); rerender(); });
  body.querySelector('#tl-comp').addEventListener('change', e => { telForm.comprimentoM = lerNumero(e.target, telForm.comprimentoM); rerender(); });
  body.querySelector('#tl-aguas').addEventListener('change', e => { telForm.aguas = lerNumero(e.target, telForm.aguas); rerender(); });
  body.querySelector('#tl-incl').addEventListener('change', e => { telForm.inclinacaoPct = lerNumero(e.target, telForm.inclinacaoPct); rerender(); });
  body.querySelector('#tl-beiral').addEventListener('change', e => { telForm.beiralM = lerNumero(e.target, telForm.beiralM); rerender(); });

  body.querySelector('#btn-save-tel').addEventListener('click', async () => {
    await addBudgetEntry({
      etapa: 'Cobertura — Telhado',
      modulo: 'acabamentos',
      titulo: `${res.telha.nome} (${fmtNum(res.areaInclinadaM2, 1)} m², ${res.inclinacaoPct}%)`,
      materiais: [
        { codigo: res.telha.codigoOrc, nome: res.telha.nome, qtd: res.qtdTelhas, un: telForm.telhaId === 'metalica' ? 'm²' : 'un' },
        ...(res.qtdCumeeiras > 0 ? [{ ...(CUMEEIRA[telForm.telhaId] || CUMEEIRA_CERAMICA), qtd: res.qtdCumeeiras }] : [])
      ]
    });
    notify('Telhado salvo no Orçamento Offline!');
  });
}

function renderAcabamento(body, appState, notify) {
  const res = calcularAcabamentos(acabForm);

  body.innerHTML = `
    <div class="module-grid">
      <section class="card stack no-print">
        <h2 class="card-title">Pisos, Porcelanatos e Pintura</h2>

        <div class="row-2">
          <div class="field">
            <label for="ac-ap">Área de Piso / Parede (m²)</label>
            <input id="ac-ap" class="input" type="number" min="0" max="2000" step="1" value="${acabForm.areaPisoM2}" />
          </div>
          <div class="field">
            <label for="ac-perda">Perda de Recorte (%)</label>
            <select id="ac-perda" class="select">
              <option value="10" ${acabForm.perdaPisoPct === 10 ? 'selected' : ''}>10% (Assentamento Reto)</option>
              <option value="15" ${acabForm.perdaPisoPct === 15 ? 'selected' : ''}>15% (Diagonal / Muitos recortes)</option>
              <option value="20" ${acabForm.perdaPisoPct === 20 ? 'selected' : ''}>20% (Paginação complexa)</option>
            </select>
          </div>
        </div>

        <div class="row-3">
          <div class="field">
            <label for="ac-pa">Peça Lado A (cm)</label>
            <input id="ac-pa" class="input" type="number" min="10" max="150" value="${acabForm.pecaLadoACm}" />
          </div>
          <div class="field">
            <label for="ac-pb">Peça Lado B (cm)</label>
            <input id="ac-pb" class="input" type="number" min="10" max="150" value="${acabForm.pecaLadoBCm}" />
          </div>
          <div class="field">
            <label for="ac-junta">Junta (mm)</label>
            <input id="ac-junta" class="input" type="number" min="1" max="10" value="${acabForm.juntaMm}" />
          </div>
        </div>

        <hr style="width:100%; border:none; border-top:1px solid var(--border-color);" />

        <div class="row-3">
          <div class="field">
            <label for="ac-pint">Área Pintura (m²)</label>
            <input id="ac-pint" class="input" type="number" min="0" max="5000" step="5" value="${acabForm.areaPinturaM2}" />
          </div>
          <div class="field">
            <label for="ac-dem">Nº Demãos</label>
            <select id="ac-dem" class="select">
              <option value="2" ${acabForm.demaos === 2 ? 'selected' : ''}>2 demãos</option>
              <option value="3" ${acabForm.demaos === 3 ? 'selected' : ''}>3 demãos</option>
            </select>
          </div>
          <div class="field">
            <label for="ac-rend">Rendim. (m²/L)</label>
            <input id="ac-rend" class="input" type="number" min="4" max="18" value="${acabForm.rendimentoM2L}" />
          </div>
        </div>

        <label class="checkbox-row"><input id="ac-sel" type="checkbox" ${acabForm.selador ? 'checked' : ''} /><span>Parede nova: levar o selador para o orçamento</span></label>

        <button type="button" id="btn-save-acab" class="btn btn-primary btn-block">+ Salvar Acabamentos no Orçamento</button>
      </section>

      <section class="stack">
        <div class="card stack">
          <h2 class="card-title">Materiais de Revestimento e Pisos</h2>
          <div class="kpi-grid">
            <div class="kpi-box">
              <div class="kpi-label">Piso / Porcelanato (+${acabForm.perdaPisoPct}%)</div>
              <div class="kpi-value">${fmtNum(res.piso.pisoComprarM2, 2)} m²</div>
              <div class="kpi-sub">Peça ${acabForm.pecaLadoACm}×${acabForm.pecaLadoBCm} cm</div>
            </div>
            <div class="kpi-box">
              <div class="kpi-label">Argamassa Colante (20 kg)</div>
              <div class="kpi-value">${res.piso.sacosArgamassa20kg} sacos</div>
              <div class="kpi-sub">${res.piso.duplaColagem ? 'Dupla colagem (peça maior que 30×30)' : 'Colagem simples'}: ~${res.piso.consumoArgKgM2} kg/m²</div>
            </div>
            <div class="kpi-box">
              <div class="kpi-label">Rejunte (Junta ${acabForm.juntaMm} mm)</div>
              <div class="kpi-value">${res.piso.rejunteTotalKg} kg</div>
              <div class="kpi-sub">Inclui +15% de margem de aplicação</div>
            </div>
          </div>
        </div>

        <div class="card stack">
          <h2 class="card-title">Materiais de Pintura</h2>
          <div class="kpi-grid">
            <div class="kpi-box">
              <div class="kpi-label">Tinta Total (${acabForm.demaos} demãos)</div>
              <div class="kpi-value">${fmtNum(res.pintura.litrosTinta, 1)} litros</div>
              <div class="kpi-sub">
                ${res.pintura.latas18L > 0 ? `${res.pintura.latas18L} lata(s) 18L` : ''}
                ${res.pintura.latas18L > 0 && res.pintura.galoes36L > 0 ? ' + ' : ''}
                ${res.pintura.galoes36L > 0 ? `${res.pintura.galoes36L} galão(ões) 3,6L` : ''}
              </div>
            </div>
            <div class="kpi-box">
              <div class="kpi-label">Selador Acrílico (Parede Nova)</div>
              <div class="kpi-value">${fmtNum(res.pintura.litrosSelador, 1)} litros</div>
              <div class="kpi-sub">1 demão antes da massa corrida / tinta</div>
            </div>
          </div>
        </div>
      </section>
    </div>
  `;

  const rerender = () => renderAcabamento(body, appState, notify);
  body.querySelector('#ac-ap').addEventListener('change', e => { acabForm.areaPisoM2 = lerNumero(e.target, acabForm.areaPisoM2); rerender(); });
  body.querySelector('#ac-perda').addEventListener('change', e => { acabForm.perdaPisoPct = lerNumero(e.target, acabForm.perdaPisoPct); rerender(); });
  body.querySelector('#ac-pa').addEventListener('change', e => { acabForm.pecaLadoACm = lerNumero(e.target, acabForm.pecaLadoACm); rerender(); });
  body.querySelector('#ac-pb').addEventListener('change', e => { acabForm.pecaLadoBCm = lerNumero(e.target, acabForm.pecaLadoBCm); rerender(); });
  body.querySelector('#ac-junta').addEventListener('change', e => { acabForm.juntaMm = lerNumero(e.target, acabForm.juntaMm); rerender(); });
  body.querySelector('#ac-pint').addEventListener('change', e => { acabForm.areaPinturaM2 = lerNumero(e.target, acabForm.areaPinturaM2); rerender(); });
  body.querySelector('#ac-dem').addEventListener('change', e => { acabForm.demaos = lerNumero(e.target, acabForm.demaos); rerender(); });
  body.querySelector('#ac-rend').addEventListener('change', e => { acabForm.rendimentoM2L = lerNumero(e.target, acabForm.rendimentoM2L); rerender(); });

  body.querySelector('#ac-sel').addEventListener('change', e => { acabForm.selador = e.target.checked; });

  body.querySelector('#btn-save-acab').addEventListener('click', async () => {
    const materiais = [];
    if (res.piso.areaPisoM2 > 0) {
      materiais.push(
        { codigo: 'piso_m2', nome: `Piso / Porcelanato (${acabForm.pecaLadoACm}×${acabForm.pecaLadoBCm})`, qtd: res.piso.pisoComprarM2, un: 'm²' },
        { codigo: 'argamassa_colante_sc', nome: 'Argamassa Colante 20kg', qtd: res.piso.sacosArgamassa20kg, un: 'sc' },
        { codigo: 'rejunte_kg', nome: 'Rejunte Flexível', qtd: res.piso.rejunteTotalKg, un: 'kg' }
      );
    }
    if (res.pintura.areaPinturaM2 > 0) {
      materiais.push({ codigo: 'tinta_litro', nome: 'Tinta Acrílica Premium', qtd: Math.ceil(res.pintura.litrosTinta), un: 'L' });
      if (acabForm.selador) materiais.push({ codigo: 'selador_litro', nome: 'Selador Acrílico', qtd: Math.ceil(res.pintura.litrosSelador), un: 'L' });
    }
    await addBudgetEntry({
      etapa: 'Acabamentos — Pisos & Pintura',
      modulo: 'acabamentos',
      titulo: `Pisos (${acabForm.areaPisoM2} m²) + Pintura (${acabForm.areaPinturaM2} m²)`,
      materiais
    });
    notify('Acabamentos salvos no Orçamento Offline!');
  });
}