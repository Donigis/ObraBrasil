import { imprimir } from '../core/aparelho.js';
import { calcularLaje, PERFIS_TRELICADA, MALHAS_POP } from '../engines/lajes.js';
import { renderCorteLajeSvg, renderEscoramentoSvg } from '../svg/lajeEscoramentoSvg.js';
import { describeFck, fmtNum, labelFor } from '../core/translator.js';
import { addBudgetEntry } from '../core/budgetBus.js';
import { lerNumero } from '../core/campos.js';
import { escXml } from '../svg/svgHelper.js';
import { montarLajeCalculada } from './simLajePainel.js';

let lajeForm = {
  nome: 'L1 — Laje Sala / Cozinha',
  tipo: 'trelicada',
  vaoVigotaM: 3.8,
  comprimentoFaixaM: 6.5,
  modeloH: 'H8',
  enchimento: 'eps',
  capaCm: 4,
  espMacicaCm: 12,
  perdaPct: 8,
  malhaPop: 'Q92',
  fck: 25,
  temContinuidade: true
};

export function mountViewLajes(container, appState, notify) {
  const mode = appState.mode;
  const res = calcularLaje(lajeForm);
  const fckInfo = describeFck(lajeForm.fck, mode);

  container.innerHTML = `
    <div class="module-grid">
      <section class="card stack no-print">
        <h2 class="card-title">
          <span>${labelFor(mode, 'Dados da Laje na Obra', 'Dimensionamento & Cubagem de Lajes')}</span>
        </h2>

        <div class="field">
          <label for="l-nome">Identificação da Laje</label>
          <input id="l-nome" class="input" type="text" value="${escXml(lajeForm.nome)}" />
        </div>

        <div class="row-2">
          <div class="field">
            <label for="l-tipo">Tipo de Laje</label>
            <select id="l-tipo" class="select">
              <option value="trelicada" ${lajeForm.tipo === 'trelicada' ? 'selected' : ''}>Laje Treliçada (pré-moldada)</option>
              <option value="macica" ${lajeForm.tipo === 'macica' ? 'selected' : ''}>Laje Maciça (toda concretada)</option>
            </select>
          </div>
          <div class="field">
            <label for="l-fck">${labelFor(mode, 'Força do Concreto', 'fck (MPa)')}</label>
            <select id="l-fck" class="select">
              <option value="20" ${lajeForm.fck === 20 ? 'selected' : ''}>20 MPa</option>
              <option value="25" ${lajeForm.fck === 25 ? 'selected' : ''}>25 MPa (Recomendado)</option>
              <option value="30" ${lajeForm.fck === 30 ? 'selected' : ''}>30 MPa</option>
            </select>
          </div>
        </div>

        <div class="row-2">
          <div class="field">
            <label for="l-vao">${labelFor(mode, 'Vão das vigotas (menor lado, m)', 'Vão Lx (m)')}</label>
            <input id="l-vao" class="input" type="number" min="1" max="15" step="0.1" value="${lajeForm.vaoVigotaM}" />
          </div>
          <div class="field">
            <label for="l-comp">${labelFor(mode, 'Outro lado do cômodo (m)', 'Comprimento Ly (m)')}</label>
            <input id="l-comp" class="input" type="number" min="1" max="40" step="0.1" value="${lajeForm.comprimentoFaixaM}" />
          </div>
        </div>

        ${lajeForm.tipo === 'trelicada' ? `
          <div class="row-2">
            <div class="field">
              <label for="l-modelo">Altura da Laje</label>
              <select id="l-modelo" class="select">
                ${Object.entries(PERFIS_TRELICADA).map(([k, p]) => `
                  <option value="${k}" ${lajeForm.modeloH === k ? 'selected' : ''}>${p.nome}</option>
                `).join('')}
              </select>
            </div>
            <div class="field">
              <label for="l-ench">Enchimento</label>
              <select id="l-ench" class="select">
                <option value="eps" ${lajeForm.enchimento === 'eps' ? 'selected' : ''}>EPS (Isopor — mais leve)</option>
                <option value="ceramica" ${lajeForm.enchimento === 'ceramica' ? 'selected' : ''}>Lajota Cerâmica</option>
              </select>
            </div>
          </div>

          <div class="row-2">
            <div class="field">
              <label for="l-capa">Capa de concreto (cm)</label>
              <input id="l-capa" class="input" type="number" min="4" max="10" step="1" value="${lajeForm.capaCm}" />
            </div>
            <div class="field">
              <label for="l-malha">Malha POP</label>
              <select id="l-malha" class="select">
                ${Object.entries(MALHAS_POP).map(([k, m]) => `
                  <option value="${k}" ${lajeForm.malhaPop === k ? 'selected' : ''}>${m.nome}</option>
                `).join('')}
              </select>
            </div>
          </div>
        ` : `
          <div class="field">
            <label for="l-espm">Espessura total da Laje Maciça (cm)</label>
            <input id="l-espm" class="input" type="number" min="8" max="25" step="1" value="${lajeForm.espMacicaCm}" />
          </div>
        `}

        <div class="field">
          <label for="l-perda">Margem de perda de concreto (%)</label>
          <input id="l-perda" class="input" type="number" min="0" max="20" step="1" value="${lajeForm.perdaPct}" />
          <span class="field-hint">Padrão de obra: 5% a 10% (desperdício, bomba e nivelamento).</span>
        </div>

        <label class="checkbox-row">
          <input id="l-neg" type="checkbox" ${lajeForm.temContinuidade ? 'checked' : ''} />
          <span>Incluir armadura negativa (sobre vigas / continuidade)</span>
        </label>

        <div class="row-2">
          <button type="button" id="btn-laje-save" class="btn btn-primary btn-block">+ Salvar no Orçamento</button>
          <button type="button" id="btn-laje-print" class="btn btn-secondary btn-block">Imprimir Folha</button>
        </div>
      </section>

      <section class="stack">
        <div class="stack">
          ${res.alertas.map(a => `<div class="alert alert-${a.nivel}">${mode === 'pedreiro' ? a.pedreiro : a.tecnico}</div>`).join('')}
        </div>

        <!-- ANIMAÇÃO DA LAJE CALCULADA -->
        <div class="card stack no-print" id="l-animacao"></div>

        <div class="card stack">
          <h2 class="card-title">${escXml(lajeForm.nome)} — Quantitativo da Laje</h2>
          <div class="kpi-grid">
            <div class="kpi-box">
              <div class="kpi-label">Área Total</div>
              <div class="kpi-value">${fmtNum(res.resumo.areaM2, 2)} m²</div>
              <div class="kpi-sub">Altura acabada: ${res.resumo.alturaTotalCm} cm</div>
            </div>
            <div class="kpi-box">
              <div class="kpi-label">Concreto (+${lajeForm.perdaPct}% perda)</div>
              <div class="kpi-value">${fmtNum(res.resumo.volumeTotalM3, 2)} m³</div>
              <div class="kpi-sub">Teórico: ${fmtNum(res.resumo.volBaseM3, 2)} m³${lajeForm.tipo === 'trelicada' ? ' • confirme com quem vende a vigota' : ''}</div>
            </div>
            ${lajeForm.tipo === 'trelicada' ? `
              <div class="kpi-box">
                <div class="kpi-label">Vigotas + Enchimento</div>
                <div class="kpi-value">${res.resumo.qtdVigotas} vigotas</div>
                <div class="kpi-sub">${res.resumo.qtdEnchimento} ${lajeForm.enchimento === 'eps' ? 'placas EPS' : 'lajotas cerâmicas'}</div>
              </div>
              <div class="kpi-box">
                <div class="kpi-label">Malha POP (${lajeForm.malhaPop})</div>
                <div class="kpi-value">${res.resumo.paineisMalha6m2} painéis (2×3m)</div>
                <div class="kpi-sub">ou ${res.resumo.paineisMalhaGrandes} tela(s) 2,45×6m ${res.resumo.barrasNegativa12m > 0 ? `• +${res.resumo.barrasNegativa12m} barras Ø6.3 neg.` : ''}</div>
              </div>
            ` : `
              <div class="kpi-box">
                <div class="kpi-label">Ferragem da Maciça</div>
                <div class="kpi-value">${res.resumo.barrasMacica8mm12m} barras Ø8 (12m)</div>
                <div class="kpi-sub">${res.resumo.barrasMacica63mm12m > 0 ? `+ ${res.resumo.barrasMacica63mm12m} barras Ø6.3 • ` : ''}${res.resumo.barrasNegativa12m > 0 ? `+ ${res.resumo.barrasNegativa12m} barras Ø8 neg. • ` : ''}Peso estimado: ${fmtNum(res.resumo.pesoAcoExtraKg, 1)} kg</div>
              </div>
            `}
          </div>
          <div class="kpi-box">
            <div class="kpi-label">${fckInfo.titulo}</div>
            <div class="kpi-sub">${fckInfo.detalhe}</div>
          </div>
        </div>

        <!-- LOGÍSTICA USINADO VS OBRA -->
        <div class="card stack">
          <h2 class="card-title">Logística de Concretagem: Usinado vs Betoneira na Obra</h2>
          <div class="row-2">
            <div class="kpi-box" style="border-color: ${res.logistica.recomendacaoUsinado ? 'var(--ok-border)' : 'var(--border-color)'}">
              <div class="kpi-label">Opção A — Concreto Usinado</div>
              <div class="kpi-value">${res.logistica.caminhoes8m3} caminhão(ões) de 8 m³</div>
              <div class="kpi-sub">Pedido exato: <strong>${fmtNum(res.resumo.volumeTotalM3, 2)} m³</strong> (fck ${lajeForm.fck} MPa, Slump 10±2 ou bombeável).</div>
            </div>
            <div class="kpi-box" style="border-color: ${!res.logistica.recomendacaoUsinado ? 'var(--ok-border)' : 'var(--border-color)'}">
              <div class="kpi-label">Opção B — Virado na Obra (Betoneira 400L)</div>
              <div class="kpi-value">${res.logistica.sacosCimento} sacos de cimento</div>
              <div class="kpi-sub">Areia: ${fmtNum(res.logistica.areiaM3, 2)} m³ • Brita 1: ${fmtNum(res.logistica.britaM3, 2)} m³ • ~${res.logistica.betonadas400L} betonadas (~${res.logistica.horasBetoneira}h).</div>
            </div>
          </div>
        </div>

        <!-- DESENHOS SVG -->
        <div class="card stack">
          <h2 class="card-title">Desenhos Técnicos da Laje e Escoramento</h2>
          <div class="svg-stage">${renderCorteLajeSvg(res, mode)}</div>
          <div class="svg-stage">${renderEscoramentoSvg(res, mode)}</div>
        </div>

        <!-- GUIA DE ESCORAMENTO E CURA -->
        <div class="card stack">
          <h2 class="card-title">Escoramento, Contraflecha e Tempo de Cura</h2>
          <div class="kpi-grid">
            <div class="kpi-box">
              <div class="kpi-label">Total de Escoras / Pontaletes</div>
              <div class="kpi-value">${res.escoramento.totalEscoras} unidades</div>
              <div class="kpi-sub">${res.escoramento.linhasEscoras} linha(s) × ${res.escoramento.escorasPorLinha} escoras</div>
            </div>
            <div class="kpi-box">
              <div class="kpi-label">Guias de Madeira (Caibros)</div>
              <div class="kpi-value">${fmtNum(res.escoramento.metrosGuiaMadeira, 1)} m lineares</div>
              <div class="kpi-sub">Espaçamento entre linhas: ${res.escoramento.espLinhasEscorasM} m</div>
            </div>
            <div class="kpi-box">
              <div class="kpi-label">Contraflecha no Meio</div>
              <div class="kpi-value">+${res.escoramento.contraflechaMm} mm</div>
              <div class="kpi-sub">Elevação no centro do vão (~${(res.escoramento.contraflechaMm / 10).toFixed(1)} cm)</div>
            </div>
          </div>
          <table class="tech-table">
            <thead><tr><th>Prazo após Concretagem</th><th>Procedimento de Cura e Desforma</th></tr></thead>
            <tbody>
              ${res.escoramento.cura.map(c => `<tr><td><strong>${c.dias}</strong></td><td>${c.acao}</td></tr>`).join('')}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  `;

  montarLajeCalculada(container.querySelector('#l-animacao'), res);
  bindLajeEvents(container, appState, res, notify);
}

function bindLajeEvents(container, appState, res, notify) {
  const rerender = () => mountViewLajes(container, appState, notify);

  const bind = (id, key, isNum = true) => {
    const el = container.querySelector(id);
    if (!el) return;
    el.addEventListener('change', () => {
      lajeForm[key] = isNum ? lerNumero(el, lajeForm[key]) : el.value;
      if (key === 'modeloH') {
        lajeForm.capaCm = PERFIS_TRELICADA[lajeForm.modeloH].capaMinCm;
      }
      rerender();
    });
  };

  bind('#l-nome', 'nome', false);
  bind('#l-tipo', 'tipo', false);
  bind('#l-fck', 'fck', true);
  bind('#l-vao', 'vaoVigotaM', true);
  bind('#l-comp', 'comprimentoFaixaM', true);
  bind('#l-modelo', 'modeloH', false);
  bind('#l-ench', 'enchimento', false);
  bind('#l-capa', 'capaCm', true);
  bind('#l-malha', 'malhaPop', false);
  bind('#l-espm', 'espMacicaCm', true);
  bind('#l-perda', 'perdaPct', true);

  container.querySelector('#l-neg')?.addEventListener('change', (e) => {
    lajeForm.temContinuidade = e.target.checked;
    rerender();
  });

  container.querySelector('#btn-laje-print')?.addEventListener('click', () => imprimir());

  container.querySelector('#btn-laje-save')?.addEventListener('click', async () => {
    const r = res.resumo;
    const lg = res.logistica;
    const materiais = [];

    if (lg.recomendacaoUsinado) {
      materiais.push({ codigo: 'concreto_usinado_m3', nome: `Concreto Usinado fck ${lajeForm.fck} MPa`, qtd: Number(r.volumeTotalM3.toFixed(2)), un: 'm³' });
    } else {
      materiais.push(
        { codigo: 'cimento_saco', nome: 'Cimento CP-II 50kg', qtd: lg.sacosCimento, un: 'sc' },
        { codigo: 'areia_m3', nome: 'Areia Média Lavada', qtd: lg.areiaM3, un: 'm³' },
        { codigo: 'brita_m3', nome: 'Brita 1', qtd: lg.britaM3, un: 'm³' }
      );
    }

    if (lajeForm.tipo === 'trelicada') {
      materiais.push(
        { codigo: 'laje_trelicada_m2', nome: `Kit Laje Treliçada ${lajeForm.modeloH} (${lajeForm.enchimento === 'eps' ? 'EPS' : 'Cerâmica'})`, qtd: Number(r.areaM2.toFixed(2)), un: 'm²' },
        { codigo: 'malha_pop_painel', nome: `Malha POP ${lajeForm.malhaPop} (Painel 2×3m)`, qtd: r.paineisMalha6m2, un: 'un' }
      );
    } else {
      materiais.push(
        { codigo: 'aco_8_0', nome: 'Barra CA-50 8.0mm Laje Maciça (12m)', qtd: r.barrasMacica8mm12m + r.barrasNegativa12m, un: 'barra' },
        { codigo: 'tabua_forma_m2', nome: 'Madeirite / Forma Fundo de Laje', qtd: Number((r.areaM2 * 1.1).toFixed(2)), un: 'm²' }
      );
    }

    const barras63 = lajeForm.tipo === 'macica' ? r.barrasMacica63mm12m : r.barrasNegativa12m;
    if (barras63 > 0) {
      materiais.push({ codigo: 'aco_6_3', nome: `Barra CA-50 6.3mm ${lajeForm.tipo === 'macica' ? 'Distribuição' : 'Negativa'} (12m)`, qtd: barras63, un: 'barra' });
    }

    await addBudgetEntry({
      etapa: 'Superestrutura — Lajes',
      modulo: 'lajes',
      titulo: `${lajeForm.nome} (${fmtNum(r.areaM2, 1)} m² — ${lajeForm.tipo === 'trelicada' ? lajeForm.modeloH : 'Maciça'})`,
      materiais
    });
    notify(`"${lajeForm.nome}" salva no Orçamento Offline!`);
  });
}