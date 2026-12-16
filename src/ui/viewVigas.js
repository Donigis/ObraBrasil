import { CARGAS_PRESET_OBRA, NBR6118 } from '../core/constants.js';
import { calcularFlexViga } from '../engines/flexViga.js';
import { renderCorteVigaSvg, renderLongitudinalVigaSvg } from '../svg/vigaSvg.js';
import { describeFck, formatBarras, fmtNum, labelFor } from '../core/translator.js';
import { addBudgetEntry } from '../core/budgetBus.js';
import { montarVigaCalculada } from './simVigaPainel.js';

const defaultFormState = {
  nomeViga: 'V1 — Viga Principal',
  tipoSecao: 'retangular',
  bw: 15,
  h: 40,
  bf: 45,
  hf: 10,
  L: 4.0,
  apoio: 'biapoiada',
  cargaPreset: 'laje_parede',
  qCarga: 22.0,
  somarPesoProprio: true,
  fck: 25,
  acoLong: 'CA-50',
  phiEstribo: 5.0,
  caa: 2,
  brita: 1
};

let formState = { ...defaultFormState };

export function mountViewVigas(container, appState, notify) {
  const mode = appState.mode;
  const res = calcularFlexViga(formState);
  const fckInfo = describeFck(formState.fck, mode);

  container.innerHTML = `
    <div class="module-grid">
      <!-- COLUNA DE ENTRADAS -->
      <section class="card stack no-print">
        <h2 class="card-title">
          <span>${labelFor(mode, 'Dados da Viga na Obra', 'Parâmetros — Motor FlexViga (NBR 6118)')}</span>
        </h2>

        <div class="field">
          <label for="v-nome">Identificação da Viga</label>
          <input id="v-nome" class="input" type="text" value="${formState.nomeViga}" />
        </div>

        <div class="row-2">
          <div class="field">
            <label for="v-tipo">${labelFor(mode, 'Formato da Viga', 'Seção Transversal')}</label>
            <select id="v-tipo" class="select">
              <option value="retangular" ${formState.tipoSecao === 'retangular' ? 'selected' : ''}>Retangular (comum)</option>
              <option value="T" ${formState.tipoSecao === 'T' ? 'selected' : ''}>Viga T (com laje/mesa)</option>
            </select>
          </div>
          <div class="field">
            <label for="v-apoio">${labelFor(mode, 'Como está apoiada', 'Condição de Apoio')}</label>
            <select id="v-apoio" class="select">
              <option value="biapoiada" ${formState.apoio === 'biapoiada' ? 'selected' : ''}>Biapoiada (entre 2 pilares)</option>
              <option value="engastada" ${formState.apoio === 'engastada' ? 'selected' : ''}>Contínua / Engastada</option>
              <option value="balanco" ${formState.apoio === 'balanco' ? 'selected' : ''}>Em Balanço (marquise/sacada)</option>
            </select>
          </div>
        </div>

        <div class="row-3">
          <div class="field">
            <label for="v-bw">${labelFor(mode, 'Largura (cm)', 'bw (cm)')}</label>
            <input id="v-bw" class="input" type="number" min="12" max="100" step="1" value="${formState.bw}" />
          </div>
          <div class="field">
            <label for="v-h">${labelFor(mode, 'Altura (cm)', 'h (cm)')}</label>
            <input id="v-h" class="input" type="number" min="20" max="200" step="1" value="${formState.h}" />
          </div>
          <div class="field">
            <label for="v-L">${labelFor(mode, 'Vão livre (m)', 'Vão L (m)')}</label>
            <input id="v-L" class="input" type="number" min="0.5" max="18" step="0.1" value="${formState.L}" />
          </div>
        </div>

        ${formState.tipoSecao === 'T' ? `
          <div class="row-2">
            <div class="field">
              <label for="v-bf">${labelFor(mode, 'Largura da mesa/laje (cm)', 'Mesa colaborante bf (cm)')}</label>
              <input id="v-bf" class="input" type="number" min="${formState.bw}" max="300" step="1" value="${formState.bf}" />
            </div>
            <div class="field">
              <label for="v-hf">${labelFor(mode, 'Espessura da laje (cm)', 'Altura da mesa hf (cm)')}</label>
              <input id="v-hf" class="input" type="number" min="7" max="40" step="1" value="${formState.hf}" />
            </div>
          </div>
        ` : ''}

        ${mode === 'pedreiro' ? `
          <div class="field">
            <label for="v-preset">O que vai em cima dessa viga?</label>
            <select id="v-preset" class="select">
              ${CARGAS_PRESET_OBRA.map(p => `
                <option value="${p.id}" ${formState.cargaPreset === p.id ? 'selected' : ''}>${p.label}</option>
              `).join('')}
              <option value="custom" ${formState.cargaPreset === 'custom' ? 'selected' : ''}>Digitar peso manual (kN/m)</option>
            </select>
            <span class="field-hint">
              ${(CARGAS_PRESET_OBRA.find(p => p.id === formState.cargaPreset)?.detalhe) || 'Carga definida manualmente abaixo.'}
            </span>
          </div>
        ` : ''}

        <div class="field">
          <label for="v-carga">${labelFor(mode, 'Carga distribuída (kN/m — 1 kN ≈ 100 kg)', 'Carga distribuída qk (kN/m)')}</label>
          <input id="v-carga" class="input" type="number" min="0.5" max="300" step="0.5" value="${formState.qCarga}" />
        </div>

        <label class="checkbox-row">
          <input id="v-pp" type="checkbox" ${formState.somarPesoProprio ? 'checked' : ''} />
          <span>Somar automaticamente o peso do concreto da viga (+${fmtNum(res.esforcos.pesoProprioKnM)} kN/m)</span>
        </label>

        <div class="row-2">
          <div class="field">
            <label for="v-fck">${labelFor(mode, 'Força do Concreto', 'fck do Concreto')}</label>
            <select id="v-fck" class="select">
              <option value="20" ${formState.fck === 20 ? 'selected' : ''}>20 MPa (Padrão)</option>
              <option value="25" ${formState.fck === 25 ? 'selected' : ''}>25 MPa (Forte — Recomendado)</option>
              <option value="30" ${formState.fck === 30 ? 'selected' : ''}>30 MPa (Estrutural Pesado)</option>
              <option value="35" ${formState.fck === 35 ? 'selected' : ''}>35 MPa (Alta Resistência)</option>
              <option value="40" ${formState.fck === 40 ? 'selected' : ''}>40 MPa (Especial)</option>
            </select>
          </div>
          <div class="field">
            <label for="v-caa">${labelFor(mode, 'Local da Obra (Cobrimento)', 'Classe de Agressividade')}</label>
            <select id="v-caa" class="select">
              ${Object.entries(NBR6118.COBRIMENTO_VIGA_CM).map(([k, info]) => `
                <option value="${k}" ${String(formState.caa) === k ? 'selected' : ''}>${info.nome} (${info.cm} cm)</option>
              `).join('')}
            </select>
          </div>
        </div>

        <div class="row-3">
          <div class="field">
            <label for="v-aco">Aço Long.</label>
            <select id="v-aco" class="select">
              <option value="CA-50" ${formState.acoLong === 'CA-50' ? 'selected' : ''}>CA-50</option>
              <option value="CA-60" ${formState.acoLong === 'CA-60' ? 'selected' : ''}>CA-60</option>
            </select>
          </div>
          <div class="field">
            <label for="v-est">Estribo</label>
            <select id="v-est" class="select">
              <option value="5" ${formState.phiEstribo === 5 ? 'selected' : ''}>5.0mm (3/16")</option>
              <option value="6.3" ${formState.phiEstribo === 6.3 ? 'selected' : ''}>6.3mm (1/4")</option>
            </select>
          </div>
          <div class="field">
            <label for="v-brita">Brita</label>
            <select id="v-brita" class="select">
              <option value="1" ${formState.brita === 1 ? 'selected' : ''}>Brita 1 (19mm)</option>
              <option value="2" ${formState.brita === 2 ? 'selected' : ''}>Brita 2 (25mm)</option>
            </select>
          </div>
        </div>

        <div class="row-2">
          <button type="button" id="btn-add-budget" class="btn btn-primary btn-block">
            + Salvar no Orçamento
          </button>
          <button type="button" id="btn-print-viga" class="btn btn-secondary btn-block">
            Imprimir Folha
          </button>
        </div>
      </section>

      <!-- COLUNA DE RESULTADOS E DESENHOS -->
      <section class="stack">
        <!-- ALERTAS DE CONFORMIDADE -->
        <div class="stack">
          ${res.alertas.map(a => `
            <div class="alert alert-${a.nivel}">
              ${mode === 'pedreiro' ? a.pedreiro : a.tecnico}
            </div>
          `).join('')}
        </div>

        <!-- ANIMAÇÃO DA VIGA CALCULADA -->
        <div class="card stack no-print" id="v-animacao"></div>

        <!-- RESUMO PRINCIPAL -->
        <div class="card stack">
          <h2 class="card-title">
            <span>${formState.nomeViga} — ${labelFor(mode, 'Resumo de Ferragem e Concreto', 'Memorial Resumido NBR 6118')}</span>
          </h2>

          <div class="kpi-grid">
            <div class="kpi-box">
              <div class="kpi-label">${labelFor(mode, 'Ferros de Baixo (Positivo)', 'Armadura Inferior (As+)')}</div>
              <div class="kpi-value">${formatBarras(res.flexao.detInf.qtd, res.flexao.detInf.bitola.mm, res.flexao.detInf.areaEf, mode)}</div>
              <div class="kpi-sub">${res.flexao.detInf.camadas > 1 ? `Dispor em ${res.flexao.detInf.camadas} camadas` : 'Cabe em 1 camada'} • ${res.quantitativos.barrasInf12m} barra(s) de 12m</div>
            </div>

            <div class="kpi-box">
              <div class="kpi-label">${labelFor(mode, 'Ferros de Cima (Negativo)', 'Armadura Superior (As-)')}</div>
              <div class="kpi-value">${formatBarras(res.flexao.detSup.qtd, res.flexao.detSup.bitola.mm, res.flexao.detSup.areaEf, mode)}</div>
              <div class="kpi-sub">${res.quantitativos.barrasSup12m} barra(s) de 12m</div>
            </div>

            <div class="kpi-box">
              <div class="kpi-label">${labelFor(mode, 'Estribos (Amarradores)', 'Cisalhamento (Asw/s)')}</div>
              <div class="kpi-value">Ø${res.cisalhamento.bitolaEst.mm.toFixed(1)}mm c/ ${res.cisalhamento.sAdotado} cm</div>
              <div class="kpi-sub">${res.quantitativos.qtdEstribos} peças (${res.quantitativos.barrasEstribo12m} barras de 12m)</div>
            </div>

            <div class="kpi-box">
              <div class="kpi-label">${labelFor(mode, 'Concreto + Forma', 'Volume e Peso de Aço')}</div>
              <div class="kpi-value">${fmtNum(res.quantitativos.volumeConcretoM3, 2)} m³</div>
              <div class="kpi-sub">~${res.quantitativos.sacosCimento} sacos cimento • ${fmtNum(res.quantitativos.pesoTotalAcoKg, 1)} kg aço</div>
            </div>
          </div>

          ${res.flexao.pele.necessaria ? `
            <div class="alert alert-warn">
              <strong>Armadura de Pele Obrigatória (altura maior que 60 cm):</strong>
              Colocar <strong>${res.flexao.pele.qtdPorFace} barras de 8.0mm (5/16") em cada lateral</strong> da viga (total ${res.flexao.pele.qtdPorFace * 2} barras ao longo da altura) para evitar fissuras nas faces laterais.
            </div>
          ` : ''}

          <div class="kpi-box">
            <div class="kpi-label">${fckInfo.titulo}</div>
            <div class="kpi-sub">${fckInfo.detalhe}</div>
          </div>
        </div>

        <!-- DESENHOS SVG EM TEMPO REAL -->
        <div class="card stack">
          <h2 class="card-title">Desenhos Técnicos Dinâmicos</h2>
          <div class="svg-stage">${renderCorteVigaSvg(res, mode)}</div>
          <div class="svg-stage">${renderLongitudinalVigaSvg(res, mode)}</div>
        </div>

        <!-- DETALHAMENTO ESPECÍFICO DO MODO -->
        ${mode === 'pedreiro' ? renderDicasPedreiro(res) : renderTabelaTecnica(res)}
      </section>
    </div>
  `;

  montarVigaCalculada(container.querySelector('#v-animacao'), res);
  bindEvents(container, appState, res, notify);
}

function renderDicasPedreiro(res) {
  const cob = res.entrada.cobrimento;
  return `
    <div class="card stack">
      <h2 class="card-title">Guia Prático de Execução na Obra</h2>
      <ul class="tip-list">
        <li><strong>Gancho do estribo a 135°:</strong> Nunca deixe o estribo apenas encostado a 90°. Dobre as pontas para dentro do concreto (gancho de 135° com 5 cm) para o estribo não abrir sob peso.</li>
        <li><strong>Espaçadores (cocadas):</strong> Use espaçadores de <strong>${cob} cm</strong> embaixo e nas laterais da forma para o ferro não encostar na madeira e enferrujar depois.</li>
        <li><strong>Dobras nas pontas:</strong> As barras longitudinais devem entrar dentro dos pilares e fazer dobra de 90° (ancoragem) para travar a viga.</li>
        <li><strong>Vibração e cura:</strong> Vibre bem o concreto (ou bata com martelo de borracha na forma) para não dar bicheira. Molhe a viga por pelo menos 7 dias após concretar.</li>
        <li><strong>Caixaria:</strong> Você precisará de aproximadamente <strong>${fmtNum(res.quantitativos.areaFormaM2, 2)} m²</strong> de tábuas/madeirite e <strong>${fmtNum(res.quantitativos.arameRecozidoKg, 1)} kg</strong> de arame recozido nº 18.</li>
      </ul>
    </div>
  `;
}

function renderTabelaTecnica(res) {
  const e = res.esforcos;
  const f = res.flexao;
  const c = res.cisalhamento;
  const fl = res.flecha;

  return `
    <div class="card stack">
      <h2 class="card-title">Memória de Cálculo — NBR 6118:2023</h2>
      <div style="overflow-x:auto;">
        <table class="tech-table mono">
          <thead>
            <tr>
              <th>Parâmetro</th>
              <th>Valor Calculado</th>
              <th>Verificação / Referência</th>
            </tr>
          </thead>
          <tbody>
            <tr><td>Carga total (qk)</td><td>${fmtNum(e.qTotal)} kN/m</td><td>Externa ${fmtNum(res.entrada.qExterna)} + PP ${fmtNum(e.pesoProprioKnM)}</td></tr>
            <tr><td>Momento Positivo (Mk / Md)</td><td>${fmtNum(e.MkPos)} / ${fmtNum(e.MdPos)} kN·m</td><td>γf = 1,40</td></tr>
            <tr><td>Momento Negativo (Mk / Md)</td><td>${fmtNum(e.MkNeg)} / ${fmtNum(e.MdNeg)} kN·m</td><td>γf = 1,40</td></tr>
            <tr><td>Cortante Máximo (Vk / Vd)</td><td>${fmtNum(e.Vk)} / ${fmtNum(e.Vd)} kN</td><td>VRd2 = ${fmtNum(c.VRd2)} kN (${c.bielaOk ? 'OK' : 'FALHA'})</td></tr>
            <tr><td>Altura útil (d)</td><td>${fmtNum(f.d, 1)} cm</td><td>c = ${res.entrada.cobrimento} cm</td></tr>
            <tr><td>Linha Neutra Pos. (x / x/d)</td><td>${fmtNum(f.pos.x)} cm / ${fmtNum(f.pos.xd, 3)}</td><td>${f.pos.dominio}</td></tr>
            <tr><td>Linha Neutra Neg. (x / x/d)</td><td>${fmtNum(f.neg.x)} cm / ${fmtNum(f.neg.xd, 3)}</td><td>${f.neg.dominio}</td></tr>
            <tr><td>As mín / As máx</td><td>${fmtNum(f.AsMin)} / ${fmtNum(f.AsMax)} cm²</td><td>As,inf ef = ${fmtNum(f.detInf.areaEf)} cm² | As,sup ef = ${fmtNum(f.detSup.areaEf)} cm²</td></tr>
            <tr><td>Cisalhamento (Vc0 / Vsw)</td><td>${fmtNum(c.Vc0)} / ${fmtNum(c.Vsw)} kN</td><td>Asw/s = ${fmtNum(c.aswSFinal)} cm²/m (mín ${fmtNum(c.aswSMin)})</td></tr>
            <tr><td>Estribo Adotado</td><td>Ø${c.bitolaEst.mm.toFixed(1)} c/ ${c.sAdotado} cm</td><td>s,máx norma = ${fmtNum(c.sMaxNorma, 1)} cm</td></tr>
            <tr><td>Flecha Estimada (ELS)</td><td>${fmtNum(fl.flechaTotalCm, 2)} cm</td><td>Limite = ${fmtNum(fl.flechaLimiteCm, 2)} cm (${fl.flechaOk ? 'OK' : 'EXCEDE'})</td></tr>
            <tr><td>Espaçamento livre (ah)</td><td>${fmtNum(f.detInf.espacoReal, 1)} cm</td><td>ah,mín = ${fmtNum(f.detInf.ahMin, 1)} cm (Brita ${res.entrada.brita})</td></tr>
          </tbody>
        </table>
      </div>
    </div>
  `;
}

function bindEvents(container, appState, res, notify) {
  const rerender = () => mountViewVigas(container, appState, notify);

  const bindVal = (id, key, isNum = true) => {
    const el = container.querySelector(id);
    if (!el) return;
    el.addEventListener('change', () => {
      formState[key] = isNum ? Number(el.value) : el.value;
      if (key === 'qCarga') formState.cargaPreset = 'custom';
      rerender();
    });
  };

  bindVal('#v-nome', 'nomeViga', false);
  bindVal('#v-tipo', 'tipoSecao', false);
  bindVal('#v-apoio', 'apoio', false);
  bindVal('#v-bw', 'bw', true);
  bindVal('#v-h', 'h', true);
  bindVal('#v-L', 'L', true);
  bindVal('#v-bf', 'bf', true);
  bindVal('#v-hf', 'hf', true);
  bindVal('#v-carga', 'qCarga', true);
  bindVal('#v-fck', 'fck', true);
  bindVal('#v-caa', 'caa', true);
  bindVal('#v-aco', 'acoLong', false);
  bindVal('#v-est', 'phiEstribo', true);
  bindVal('#v-brita', 'brita', true);

  const presetEl = container.querySelector('#v-preset');
  if (presetEl) {
    presetEl.addEventListener('change', () => {
      formState.cargaPreset = presetEl.value;
      const preset = CARGAS_PRESET_OBRA.find(p => p.id === presetEl.value);
      if (preset) formState.qCarga = preset.qKnM;
      rerender();
    });
  }

  const ppEl = container.querySelector('#v-pp');
  if (ppEl) {
    ppEl.addEventListener('change', () => {
      formState.somarPesoProprio = ppEl.checked;
      rerender();
    });
  }

  container.querySelector('#btn-print-viga')?.addEventListener('click', () => window.print());

  container.querySelector('#btn-add-budget')?.addEventListener('click', async () => {
    const q = res.quantitativos;
    const codInf = `aco_${String(res.flexao.detInf.bitola.mm.toFixed(1)).replace('.', '_')}`;
    const codSup = `aco_${String(res.flexao.detSup.bitola.mm.toFixed(1)).replace('.', '_')}`;
    const codEst = `aco_${String(res.cisalhamento.bitolaEst.mm.toFixed(1)).replace('.', '_')}`;

    const materiais = [
      { codigo: 'cimento_saco', nome: 'Cimento CP-II 50kg', qtd: q.sacosCimento, un: 'sc' },
      { codigo: 'areia_m3', nome: 'Areia Média Lavada', qtd: q.areiaM3, un: 'm³' },
      { codigo: 'brita_m3', nome: 'Brita 1', qtd: q.britaM3, un: 'm³' },
      { codigo: codInf, nome: `Barra ${res.flexao.detInf.bitola.mm}mm (12m)`, qtd: q.barrasInf12m, un: 'barra' },
      { codigo: codSup, nome: `Barra ${res.flexao.detSup.bitola.mm}mm (12m)`, qtd: q.barrasSup12m, un: 'barra' },
      { codigo: codEst, nome: `Barra Estribo ${res.cisalhamento.bitolaEst.mm}mm (12m)`, qtd: q.barrasEstribo12m, un: 'barra' },
      { codigo: 'arame_recozido_kg', nome: 'Arame Recozido nº 18', qtd: Number(q.arameRecozidoKg.toFixed(1)), un: 'kg' },
      { codigo: 'tabua_forma_m2', nome: 'Madeirite / Tábuas p/ Caixaria', qtd: Number(q.areaFormaM2.toFixed(2)), un: 'm²' }
    ];

    if (q.barrasPele12m > 0) {
      materiais.push({ codigo: 'aco_8_0', nome: 'Barra 8.0mm Pele (12m)', qtd: q.barrasPele12m, un: 'barra' });
    }

    await addBudgetEntry({
      etapa: 'Superestrutura — Vigas',
      modulo: 'vigas',
      titulo: `${formState.nomeViga} (${formState.bw}x${formState.h} cm, L=${formState.L}m)`,
      materiais
    });

    notify(`"${formState.nomeViga}" salva no Orçamento Offline!`);
  });
}