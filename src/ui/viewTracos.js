import { TABELA_TRACOS, calcularTraco } from '../engines/tracos.js';
import { fmtNum, labelFor } from '../core/translator.js';
import { addBudgetEntry } from '../core/budgetBus.js';
import { lerNumero } from '../core/campos.js';

let tracoForm = {
  tracoId: 'conc_25',
  modoVolume: 'volume', // 'volume' | 'area'
  volumeM3: 2.5,
  areaM2: 40,
  espCm: 3.5,
  perdaPct: 8,
  areiaUmida: true
};

export function mountViewTracos(container, appState, notify) {
  const mode = appState.mode;
  const res = calcularTraco(tracoForm);
  const ps = res.porSaco;
  const tot = res.totais;

  const concretos = Object.entries(TABELA_TRACOS).filter(([, v]) => v.categoria === 'concreto');
  const argamassas = Object.entries(TABELA_TRACOS).filter(([, v]) => v.categoria === 'argamassa');

  container.innerHTML = `
    <div class="module-grid">
      <section class="card stack no-print">
        <h2 class="card-title">${labelFor(mode, 'Calculadora de Traço na Obra', 'Dosagem de Concretos e Argamassas')}</h2>

        <div class="field">
          <label for="t-id">Tipo de Concreto ou Argamassa</label>
          <select id="t-id" class="select">
            <optgroup label="Concretos (fck)">
              ${concretos.map(([k, v]) => `<option value="${k}" ${tracoForm.tracoId === k ? 'selected' : ''}>${v.nome}</option>`).join('')}
            </optgroup>
            <optgroup label="Argamassas">
              ${argamassas.map(([k, v]) => `<option value="${k}" ${tracoForm.tracoId === k ? 'selected' : ''}>${v.nome}</option>`).join('')}
            </optgroup>
          </select>
          <span class="field-hint">${res.traco.uso}</span>
        </div>

        <div class="field">
          <label for="t-modo">Como informar a quantidade?</label>
          <select id="t-modo" class="select">
            <option value="volume" ${tracoForm.modoVolume === 'volume' ? 'selected' : ''}>Já sei o Volume em m³</option>
            <option value="area" ${tracoForm.modoVolume === 'area' ? 'selected' : ''}>Calcular por Área (m²) × Espessura (cm)</option>
          </select>
        </div>

        ${tracoForm.modoVolume === 'volume' ? `
          <div class="field">
            <label for="t-vol">Volume desejado (m³)</label>
            <input id="t-vol" class="input" type="number" min="0.05" max="500" step="0.1" value="${tracoForm.volumeM3}" />
          </div>
        ` : `
          <div class="row-2">
            <div class="field">
              <label for="t-area">Área (m²)</label>
              <input id="t-area" class="input" type="number" min="1" max="5000" step="1" value="${tracoForm.areaM2}" />
            </div>
            <div class="field">
              <label for="t-esp">Espessura (cm)</label>
              <input id="t-esp" class="input" type="number" min="0.5" max="40" step="0.5" value="${tracoForm.espCm}" />
            </div>
          </div>
        `}

        <div class="field">
          <label for="t-perda">Margem de perda (%)</label>
          <input id="t-perda" class="input" type="number" min="0" max="25" step="1" value="${tracoForm.perdaPct}" />
        </div>

        <label class="checkbox-row">
          <input id="t-umida" type="checkbox" ${tracoForm.areiaUmida ? 'checked' : ''} />
          <span>Areia úmida de obra (reduz levemente a água da betoneira)</span>
        </label>

        <button type="button" id="btn-traco-save" class="btn btn-primary btn-block">+ Salvar Materiais no Orçamento</button>
      </section>

      <section class="stack">
        ${res.alertas.map(a => `<div class="alert alert-${a.nivel}">${mode === 'pedreiro' ? a.pedreiro : a.tecnico}</div>`).join('')}

        <!-- TABELA CONVERSORA POR 1 SACO DE CIMENTO -->
        <div class="card stack">
          <h2 class="card-title">Receita Exata para 1 Saco de Cimento (50 kg)</h2>
          <div style="overflow-x:auto;">
            <table class="tech-table">
              <thead>
                <tr>
                  <th>Material</th>
                  <th>Latas (18 L)</th>
                  <th>Padiolas (36 L)*</th>
                  <th>Carrinhos (54 L)</th>
                  <th>Peso (kg)</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td><strong>Cimento (50 kg)</strong></td>
                  <td>2 latas (1 saco)</td>
                  <td>1 padiola</td>
                  <td>—</td>
                  <td>50 kg</td>
                </tr>
                <tr>
                  <td><strong>Areia Média</strong></td>
                  <td><strong>${fmtNum(ps.areia.latas, 1)} latas</strong></td>
                  <td>${fmtNum(ps.areia.padiolas, 1)} padiola(s)</td>
                  <td>${fmtNum(ps.areia.carrinhos, 1)} carrinho(s)</td>
                  <td>${ps.areia.kg} kg</td>
                </tr>
                ${ps.brita.latas > 0 ? `
                  <tr>
                    <td><strong>Brita 1</strong></td>
                    <td><strong>${fmtNum(ps.brita.latas, 1)} latas</strong></td>
                    <td>${fmtNum(ps.brita.padiolas, 1)} padiola(s)</td>
                    <td>${fmtNum(ps.brita.carrinhos, 1)} carrinho(s)</td>
                    <td>${ps.brita.kg} kg</td>
                  </tr>
                ` : ''}
                ${ps.cal.latas > 0 ? `
                  <tr>
                    <td><strong>Cal Hidratada</strong></td>
                    <td><strong>${fmtNum(ps.cal.latas, 1)} latas</strong></td>
                    <td>${fmtNum(ps.cal.sacos20kg, 1)} saco(s) 20kg</td>
                    <td>—</td>
                    <td>${ps.cal.kg} kg</td>
                  </tr>
                ` : ''}
                <tr style="background: var(--warn-bg); color: var(--warn-text);">
                  <td><strong>Água (a/c = ${fmtNum(ps.agua.fatorAC, 2)})</strong></td>
                  <td><strong>${fmtNum(ps.agua.latas, 2)} lata(s)</strong></td>
                  <td colspan="2"><strong>${fmtNum(ps.agua.litros, 1)} litros por saco</strong></td>
                  <td>${fmtNum(ps.agua.litros, 1)} kg</td>
                </tr>
              </tbody>
            </table>
          </div>
          <span class="field-hint">*Padiola padrão de madeira (medida interna 35 × 45 × 23 cm = 36 litros = 2 latas de 18L). Rendimento: ~${res.traco.rendimentoSacoL} L por saco.</span>
        </div>

        <!-- TOTAIS PARA COMPRAR -->
        <div class="card stack">
          <h2 class="card-title">Total para ${fmtNum(res.volumeTotalM3, 2)} m³ (já com +${tracoForm.perdaPct}% de perda)</h2>
          <div class="kpi-grid">
            <div class="kpi-box">
              <div class="kpi-label">Cimento (50 kg)</div>
              <div class="kpi-value">${tot.sacosCimento} sacos</div>
              <div class="kpi-sub">~${tot.betonadas} betonada(s) de 1 saco</div>
            </div>
            <div class="kpi-box">
              <div class="kpi-label">Areia Lavada</div>
              <div class="kpi-value">${fmtNum(tot.areiaM3, 2)} m³</div>
              <div class="kpi-sub">≈ ${Math.round(tot.areiaM3 * 1000 / 18)} latas de 18L</div>
            </div>
            ${tot.britaM3 > 0 ? `
              <div class="kpi-box">
                <div class="kpi-label">Brita 1</div>
                <div class="kpi-value">${fmtNum(tot.britaM3, 2)} m³</div>
                <div class="kpi-sub">≈ ${Math.round(tot.britaM3 * 1000 / 18)} latas de 18L</div>
              </div>
            ` : ''}
            ${tot.sacosCal20kg > 0 ? `
              <div class="kpi-box">
                <div class="kpi-label">Cal Hidratada (20 kg)</div>
                <div class="kpi-value">${tot.sacosCal20kg} sacos</div>
                <div class="kpi-sub">Pode substituir por aditivo plastificante</div>
              </div>
            ` : ''}
            <div class="kpi-box">
              <div class="kpi-label">Água Total</div>
              <div class="kpi-value">${tot.aguaTotalL} litros</div>
              <div class="kpi-sub">Dosar rigorosamente por traço</div>
            </div>
          </div>
        </div>
      </section>
    </div>
  `;

  const rerender = () => mountViewTracos(container, appState, notify);
  container.querySelector('#t-id').addEventListener('change', e => { tracoForm.tracoId = e.target.value; rerender(); });
  container.querySelector('#t-modo').addEventListener('change', e => { tracoForm.modoVolume = e.target.value; rerender(); });
  container.querySelector('#t-vol')?.addEventListener('change', e => { tracoForm.volumeM3 = lerNumero(e.target, tracoForm.volumeM3); rerender(); });
  container.querySelector('#t-area')?.addEventListener('change', e => { tracoForm.areaM2 = lerNumero(e.target, tracoForm.areaM2); rerender(); });
  container.querySelector('#t-esp')?.addEventListener('change', e => { tracoForm.espCm = lerNumero(e.target, tracoForm.espCm); rerender(); });
  container.querySelector('#t-perda').addEventListener('change', e => { tracoForm.perdaPct = lerNumero(e.target, tracoForm.perdaPct); rerender(); });
  container.querySelector('#t-umida').addEventListener('change', e => { tracoForm.areiaUmida = e.target.checked; rerender(); });

  container.querySelector('#btn-traco-save').addEventListener('click', async () => {
    const materiais = [
      { codigo: 'cimento_saco', nome: 'Cimento CP-II 50kg', qtd: tot.sacosCimento, un: 'sc' },
      { codigo: 'areia_m3', nome: 'Areia Média Lavada', qtd: tot.areiaM3, un: 'm³' }
    ];
    if (tot.britaM3 > 0) materiais.push({ codigo: 'brita_m3', nome: 'Brita 1', qtd: tot.britaM3, un: 'm³' });
    if (tot.sacosCal20kg > 0) materiais.push({ codigo: 'cal_saco_20kg', nome: 'Cal Hidratada 20kg', qtd: tot.sacosCal20kg, un: 'sc' });

    await addBudgetEntry({
      etapa: res.traco.categoria === 'concreto' ? 'Concretos Avulsos' : 'Argamassas & Revestimentos',
      modulo: 'tracos',
      titulo: `${res.traco.nome} — ${fmtNum(res.volumeTotalM3, 2)} m³`,
      materiais
    });
    notify(`Traço "${res.traco.nome}" salvo no Orçamento Offline!`);
  });
}