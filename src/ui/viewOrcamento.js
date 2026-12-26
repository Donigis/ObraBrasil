import { salvarArquivo } from '../core/aparelho.js';
import { BITOLAS_ACO } from '../core/constants.js';
import { carregarMapaPrecos } from '../core/precos.js';
import {
  dbGet,
  dbGetAll,
  dbPut,
  dbDelete,
  dbClear,
  exportFullBackup,
  importFullBackup
} from '../core/storage.js';
import { clearBudget, listBudgetEntries, removeBudgetEntry } from '../core/budgetBus.js';
import { gerarEImprimirRelatorio } from '../core/pdfReport.js';
import { escXml } from '../svg/svgHelper.js';

let orcSubTab = 'resumo'; // 'resumo' | 'precos' | 'fotos' | 'backup'

function fmtBRL(v) {
  return Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

const temMaoDeObra = lista => lista.some(m => m.codigo.startsWith('mao_obra'));

function getPesoBarra12m(codigo) {
  const mapMm = {
    aco_5_0: 5.0,
    aco_6_3: 6.3,
    aco_8_0: 8.0,
    aco_10_0: 10.0,
    aco_12_5: 12.5,
    aco_16_0: 16.0,
    aco_20_0: 20.0,
    aco_25_0: 25.0
  };
  const mm = mapMm[codigo];
  if (!mm) return null;
  const b = BITOLAS_ACO.find(item => item.mm === mm);
  return b ? b.pesoKgM * 12 : null;
}

function consolidarDados(entradas, mapaPrecos) {
  const agg = new Map();
  const etapasMap = new Map();

  for (const ent of entradas) {
    let custoEtapa = 0;

    for (const mat of ent.materiais || []) {
      const ref = mapaPrecos[mat.codigo] || { nome: mat.nome, un: mat.un, preco: mat.preco || 0 }; // mão de obra traz o próprio preço
      const precoUnit = Number(ref.preco) || 0;
      const qtdNum = Number(mat.qtd) || 0;
      custoEtapa += qtdNum * precoUnit;

      if (!agg.has(mat.codigo)) {
        agg.set(mat.codigo, {
          codigo: mat.codigo,
          nome: ref.nome || mat.nome,
          un: mat.un || ref.un || 'un',
          qtd: 0,
          precoUnit
        });
      }
      agg.get(mat.codigo).qtd += qtdNum;
    }

    const etapaNome = ent.etapa || 'Geral';
    etapasMap.set(etapaNome, (etapasMap.get(etapaNome) || 0) + custoEtapa);
  }

  let totalGeral = 0;
  let pesoTotalAcoKg = 0;

  const consolidado = Array.from(agg.values()).map(item => {
    const isInteiro = ['sc', 'barra', 'un'].includes(item.un);
    const qtdFinal = isInteiro ? Math.ceil(item.qtd) : Number(item.qtd.toFixed(2));
    const subtotal = qtdFinal * item.precoUnit;
    totalGeral += subtotal;

    const pesoBarra = getPesoBarra12m(item.codigo);
    const pesoKg = pesoBarra ? qtdFinal * pesoBarra : null;
    if (pesoKg) pesoTotalAcoKg += pesoKg;

    return {
      ...item,
      qtd: qtdFinal,
      qtdFmt: isInteiro ? qtdFinal.toLocaleString('pt-BR') : qtdFinal.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
      subtotal,
      pesoKg
    };
  });

  consolidado.sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));

  const porEtapa = Array.from(etapasMap.entries())
    .map(([etapa, total]) => ({ etapa, total }))
    .sort((a, b) => b.total - a.total);

  return { consolidado, porEtapa, totalGeral, pesoTotalAcoKg };
}

function comprimirImagemParaBase64(file, maxLargura = 1280, qualidade = 0.78) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Falha ao ler arquivo de imagem.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Imagem inválida.'));
      img.onload = () => {
        const escala = Math.min(1, maxLargura / img.width);
        const w = Math.round(img.width * escala);
        const h = Math.round(img.height * escala);
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/jpeg', qualidade));
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

export async function mountViewOrcamento(container, appState, notify) {
  const [entradas, mapaPrecos, fotos, obraMeta] = await Promise.all([
    listBudgetEntries(),
    carregarMapaPrecos(),
    dbGetAll('fotos'),
    dbGet('meta', 'obraInfo')
  ]);

  const obraInfo = obraMeta || { key: 'obraInfo', nomeObra: 'Minha Obra Residencial', cliente: 'Obra Própria' };
  const { consolidado, porEtapa, totalGeral, pesoTotalAcoKg } = consolidarDados(entradas, mapaPrecos);

  container.innerHTML = `
    <div class="stack">
      <!-- DADOS DA OBRA + AÇÕES PDF -->
      <section class="card stack no-print">
        <div class="row-2">
          <div class="field">
            <label for="o-nome">Nome da Obra (aparece no PDF)</label>
            <input id="o-nome" class="input" type="text" value="${escXml(obraInfo.nomeObra)}" />
          </div>
          <div class="field">
            <label for="o-cli">Cliente / Endereço</label>
            <input id="o-cli" class="input" type="text" value="${escXml(obraInfo.cliente)}" />
          </div>
        </div>

        <div class="kpi-grid">
          <div class="kpi-box">
            <div class="kpi-label">Custo Total Estimado</div>
            <div class="kpi-value" style="color: var(--brand-primary);">${fmtBRL(totalGeral)}</div>
            <div class="kpi-sub">${entradas.length} cálculo(s) salvo(s) na obra</div>
          </div>
          <div class="kpi-box">
            <div class="kpi-label">Peso Total de Aço (Ferragem)</div>
            <div class="kpi-value">${pesoTotalAcoKg.toFixed(1)} kg</div>
            <div class="kpi-sub">Soma de todas as bitolas de 12m</div>
          </div>
          <div class="kpi-box">
            <div class="kpi-label">Diário de Fotos Offline</div>
            <div class="kpi-value">${fotos.length} foto(s)</div>
            <div class="kpi-sub">Salvas no IndexedDB local</div>
          </div>
        </div>

        <div class="row-2">
          <button type="button" id="btn-pdf-completo" class="btn btn-primary btn-block">
            Gerar PDF / Imprimir Relatório Completo
          </button>
          <button type="button" id="btn-pdf-pedreiro" class="btn btn-accent btn-block">
            Imprimir Folha de Obra (Pedreiro)
          </button>
        </div>
      </section>

      <!-- SUB-ABAS DO MÓDULO 6 -->
      <div class="card no-print" style="padding: 10px 14px;">
        <div class="mode-switch" style="width:100%; display:grid; grid-template-columns: repeat(auto-fit, minmax(145px, 1fr)); gap:4px;">
          <button type="button" class="mode-btn ${orcSubTab === 'resumo' ? 'active' : ''}" data-sub="resumo">Lista de Compras (${consolidado.length})</button>
          <button type="button" class="mode-btn ${orcSubTab === 'precos' ? 'active' : ''}" data-sub="precos">Tabela de Preços (R$)</button>
          <button type="button" class="mode-btn ${orcSubTab === 'fotos' ? 'active' : ''}" data-sub="fotos">Diário de Fotos (${fotos.length})</button>
          <button type="button" class="mode-btn ${orcSubTab === 'backup' ? 'active' : ''}" data-sub="backup">Backup JSON</button>
        </div>
      </div>

      <div id="orc-sub-body"></div>
    </div>
  `;

  // Salvar metadados da obra ao editar
  const salvarMeta = async () => {
    const novo = {
      key: 'obraInfo',
      nomeObra: container.querySelector('#o-nome').value,
      cliente: container.querySelector('#o-cli').value
    };
    await dbPut('meta', novo);
  };
  container.querySelector('#o-nome').addEventListener('change', salvarMeta);
  container.querySelector('#o-cli').addEventListener('change', salvarMeta);

  // Botões PDF
  container.querySelector('#btn-pdf-completo').addEventListener('click', () => {
    gerarEImprimirRelatorio({
      tipoRelatorio: 'completo',
      obraInfo: {
        nomeObra: container.querySelector('#o-nome').value,
        cliente: container.querySelector('#o-cli').value
      },
      consolidado,
      porEtapa,
      entradas,
      fotos,
      totalGeral
    });
  });

  container.querySelector('#btn-pdf-pedreiro').addEventListener('click', () => {
    gerarEImprimirRelatorio({
      tipoRelatorio: 'pedreiro',
      obraInfo: {
        nomeObra: container.querySelector('#o-nome').value,
        cliente: container.querySelector('#o-cli').value
      },
      consolidado: consolidado.filter(m => !m.codigo.startsWith('mao_obra')), // folha de compras: só material
      porEtapa,
      entradas,
      fotos: [],
      totalGeral
    });
  });

  // Navegação sub-abas
  container.querySelectorAll('[data-sub]').forEach(btn => {
    btn.addEventListener('click', () => {
      orcSubTab = btn.dataset.sub;
      mountViewOrcamento(container, appState, notify);
    });
  });

  const subBody = container.querySelector('#orc-sub-body');
  if (orcSubTab === 'resumo') {
    renderSubResumo(subBody, { entradas, consolidado, porEtapa, totalGeral }, () => mountViewOrcamento(container, appState, notify), notify);
  } else if (orcSubTab === 'precos') {
    renderSubPrecos(subBody, mapaPrecos, () => mountViewOrcamento(container, appState, notify), notify);
  } else if (orcSubTab === 'fotos') {
    renderSubFotos(subBody, fotos, () => mountViewOrcamento(container, appState, notify), notify);
  } else if (orcSubTab === 'backup') {
    renderSubBackup(subBody, () => mountViewOrcamento(container, appState, notify), notify);
  }
}

function renderSubResumo(subBody, data, rerender, notify) {
  const { entradas, consolidado, porEtapa, totalGeral } = data;

  if (entradas.length === 0) {
    subBody.innerHTML = `
      <div class="card placeholder-module">
        <h3>Nenhum material salvo ainda</h3>
        <p>Calcule uma Viga, Laje, Sapata, Pilar, Traço ou Alvenaria nas abas anteriores e clique em <strong>"+ Salvar no Orçamento"</strong> para montar automaticamente sua lista de compras e custo em Reais.</p>
      </div>
    `;
    return;
  }

  subBody.innerHTML = `
    <div class="stack">
      <section class="card stack">
        <h3 class="card-title">Lista de Compras Consolidada (Soma de Toda a Obra)</h3>
        <div style="overflow-x:auto;">
          <table class="tech-table">
            <thead>
              <tr>
                <th>Material</th>
                <th>Qtd. Total</th>
                <th>Preço Unit.</th>
                <th>Subtotal (R$)</th>
              </tr>
            </thead>
            <tbody>
              ${consolidado.map(item => `
                <tr>
                  <td>
                    <strong>${escXml(item.nome)}</strong>
                    ${item.pesoKg ? `<div class="field-hint">Peso aprox. do aço: ${item.pesoKg.toFixed(1)} kg</div>` : ''}
                  </td>
                  <td class="mono"><strong>${item.qtdFmt} ${escXml(item.un)}</strong></td>
                  <td class="mono">${fmtBRL(item.precoUnit)}</td>
                  <td class="mono"><strong>${fmtBRL(item.subtotal)}</strong></td>
                </tr>
              `).join('')}
              <tr style="background: var(--bg-elevated);">
                <td colspan="3"><strong>TOTAL GERAL${temMaoDeObra(consolidado) ? ' (materiais e mão de obra)' : ' DE MATERIAIS'}</strong></td>
                <td class="mono" style="font-size:1.08rem;"><strong>${fmtBRL(totalGeral)}</strong></td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <section class="card stack">
        <h3 class="card-title">Custo Dividido por Etapa</h3>
        <table class="tech-table">
          <thead><tr><th>Etapa</th><th>Total (R$)</th><th>Participação</th></tr></thead>
          <tbody>
            ${porEtapa.map(e => {
              const pct = totalGeral > 0 ? (e.total / totalGeral) * 100 : 0;
              return `
                <tr>
                  <td><strong>${escXml(e.etapa)}</strong></td>
                  <td class="mono"><strong>${fmtBRL(e.total)}</strong></td>
                  <td>${pct.toFixed(1)}%</td>
                </tr>
              `;
            }).join('')}
          </tbody>
        </table>
      </section>

      <section class="card stack">
        <div class="card-title">
          <span>Elementos / Cálculos Salvos (${entradas.length})</span>
          <button type="button" id="btn-clear-orc" class="btn btn-secondary btn-sm">Limpar Tudo</button>
        </div>
        <div class="stack">
          ${entradas.map(ent => `
            <div class="kpi-box" style="display:flex; justify-content:space-between; align-items:flex-start; gap:10px; flex-wrap:wrap;">
              <div>
                <div class="kpi-label">${escXml(ent.etapa)}</div>
                <div style="font-weight:800; margin:2px 0;">${escXml(ent.titulo)}</div>
                <div class="field-hint">${ent.materiais.map(m => `${m.nome}: ${m.qtd} ${m.un}`).join(' • ')}</div>
              </div>
              <button type="button" class="btn btn-secondary btn-sm" data-del-entry="${ent.id}">Remover</button>
            </div>
          `).join('')}
        </div>
      </section>
    </div>
  `;

  subBody.querySelectorAll('[data-del-entry]').forEach(btn => {
    btn.addEventListener('click', async () => {
      await removeBudgetEntry(btn.dataset.delEntry);
      notify('Item removido do orçamento.');
      rerender();
    });
  });

  subBody.querySelector('#btn-clear-orc')?.addEventListener('click', async () => {
    if (!confirm('Deseja apagar todos os itens salvos no orçamento atual?')) return;
    await clearBudget();
    notify('Orçamento limpo.');
    rerender();
  });
}

function renderSubPrecos(subBody, mapaPrecos, rerender, notify) {
  const lista = Object.values(mapaPrecos).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));

  subBody.innerHTML = `
    <section class="card stack">
      <div class="card-title">
        <span>Tabela de Preços da Sua Cidade (Editável)</span>
        <button type="button" id="btn-reset-precos" class="btn btn-secondary btn-sm">Restaurar Padrão</button>
      </div>
      <p class="field-hint">Altere qualquer valor abaixo para o preço real da loja de materiais da sua região. O salvamento é automático no banco offline.</p>

      <div style="overflow-x:auto;">
        <table class="tech-table">
          <thead>
            <tr>
              <th>Material</th>
              <th>Unidade</th>
              <th style="width:150px;">Preço Unit. (R$)</th>
            </tr>
          </thead>
          <tbody>
            ${lista.map(p => `
              <tr>
                <td><strong>${escXml(p.nome)}</strong></td>
                <td>${escXml(p.un)}</td>
                <td>
                  <input
                    type="number"
                    min="0"
                    step="0.10"
                    class="input mono"
                    style="min-height:40px; padding:6px 10px;"
                    data-price-code="${p.codigo}"
                    value="${Number(p.preco || 0).toFixed(2)}"
                  />
                </td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    </section>
  `;

  subBody.querySelectorAll('[data-price-code]').forEach(input => {
    input.addEventListener('change', async () => {
      const cod = input.dataset.priceCode;
      const base = mapaPrecos[cod];
      await dbPut('precos', {
        codigo: cod,
        nome: base.nome,
        un: base.un,
        preco: Math.max(0, Number(input.value) || 0)
      });
      notify(`Preço de "${base.nome}" atualizado!`);
      rerender();
    });
  });

  subBody.querySelector('#btn-reset-precos').addEventListener('click', async () => {
    if (!confirm('Restaurar todos os preços para os valores padrão de referência?')) return;
    await dbClear('precos');
    notify('Preços padrão restaurados.');
    rerender();
  });
}

function renderSubFotos(subBody, fotos, rerender, notify) {
  const ordenadas = [...fotos].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

  subBody.innerHTML = `
    <div class="stack">
      <section class="card stack">
        <h3 class="card-title">Adicionar Foto ao Diário de Obra (100% Offline)</h3>
        <div class="row-2">
          <div class="field">
            <label for="f-etapa">Etapa da Obra</label>
            <select id="f-etapa" class="select">
              <option value="Fundação / Sapatas">Fundação / Sapatas</option>
              <option value="Baldrame / Impermeabilização">Baldrame / Impermeabilização</option>
              <option value="Pilares">Pilares</option>
              <option value="Vigas (Ferragem / Caixaria)">Vigas (Ferragem / Caixaria)</option>
              <option value="Laje / Escoramento">Laje / Escoramento</option>
              <option value="Alvenaria / Escada">Alvenaria / Escada</option>
              <option value="Telhado / Acabamento">Telhado / Acabamento</option>
            </select>
          </div>
          <div class="field">
            <label for="f-leg">Legenda / Observação</label>
            <input id="f-leg" class="input" type="text" placeholder="Ex: Conferência dos estribos V1 antes do concreto" />
          </div>
        </div>

        <div class="field">
          <label for="f-file">Tirar Foto ou Escolher da Galeria</label>
          <input id="f-file" class="input" type="file" accept="image/*" capture="environment" style="padding:10px;" />
          <span class="field-hint">As fotos são otimizadas automaticamente e gravadas no IndexedDB do aparelho (não precisam de internet).</span>
        </div>

        <button type="button" id="btn-save-foto" class="btn btn-primary btn-block">Salvar Foto no Diário</button>
      </section>

      <section class="card stack">
        <h3 class="card-title">Galeria da Obra (${ordenadas.length} foto(s))</h3>
        ${ordenadas.length === 0
          ? '<p class="field-hint">Nenhuma foto registrada ainda. Tire fotos das ferragens antes de concretar para manter seu histórico técnico!</p>'
          : `
            <div style="display:grid; grid-template-columns: repeat(auto-fill, minmax(230px, 1fr)); gap:12px;">
              ${ordenadas.map(f => `
                <article class="kpi-box stack" style="padding:10px;">
                  <img src="${f.dataUrl}" alt="${escXml(f.legenda || f.etapa)}" style="width:100%; height:170px; object-fit:cover; border-radius:6px; border:1px solid var(--border-color);" />
                  <div>
                    <div class="kpi-label">${escXml(f.etapa)}</div>
                    <div style="font-weight:700; font-size:0.9rem;">${escXml(f.legenda || 'Registro de obra')}</div>
                    <div class="field-hint">${new Date(f.createdAt).toLocaleString('pt-BR')}</div>
                  </div>
                  <button type="button" class="btn btn-secondary btn-sm" data-del-foto="${f.id}">Excluir Foto</button>
                </article>
              `).join('')}
            </div>
          `}
      </section>
    </div>
  `;

  subBody.querySelector('#btn-save-foto').addEventListener('click', async () => {
    const fileInput = subBody.querySelector('#f-file');
    const file = fileInput.files?.[0];
    if (!file) {
      notify('Selecione ou tire uma foto primeiro.');
      return;
    }
    try {
      const dataUrl = await comprimirImagemParaBase64(file);
      await dbPut('fotos', {
        id: `foto_${Date.now()}`,
        etapa: subBody.querySelector('#f-etapa').value,
        legenda: subBody.querySelector('#f-leg').value.trim(),
        createdAt: new Date().toISOString(),
        dataUrl
      });
      notify('Foto salva no Diário Offline!');
      rerender();
    } catch (err) {
      notify(`Erro ao salvar foto: ${err.message}`);
    }
  });

  subBody.querySelectorAll('[data-del-foto]').forEach(btn => {
    btn.addEventListener('click', async () => {
      await dbDelete('fotos', btn.dataset.delFoto);
      notify('Foto removida.');
      rerender();
    });
  });
}

function renderSubBackup(subBody, rerender, notify) {
  subBody.innerHTML = `
    <section class="card stack">
      <h3 class="card-title">Backup e Restauração Local (.JSON)</h3>
      <p>Exporte todos os dados da sua obra (cálculos salvos, tabela de preços personalizada, preferências e fotos do diário) em um único arquivo <strong>.json</strong> para guardar no computador, pen drive ou transferir para outro celular.</p>

      <div class="row-2">
        <button type="button" id="btn-export-json" class="btn btn-primary btn-block">
          Exportar Backup Completo (.json)
        </button>

        <label class="btn btn-secondary btn-block" style="cursor:pointer;">
          Importar Backup (.json)
          <input id="inp-import-json" type="file" accept=".json,application/json" style="display:none;" />
        </label>
      </div>
    </section>
  `;

  subBody.querySelector('#btn-export-json').addEventListener('click', async () => {
    const backup = await exportFullBackup();
    const dataStr = new Date().toISOString().slice(0, 10);
    try {
      const salvou = await salvarArquivo(`obramaster-backup-${dataStr}.json`, JSON.stringify(backup, null, 2));
      notify(salvou ? 'Backup .json exportado com sucesso!' : 'O backup não foi salvo.');
    } catch (err) {
      notify(`Falha ao salvar o backup: ${err.message}`);
    }
  });

  subBody.querySelector('#inp-import-json').addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const texto = await file.text();
      const obj = JSON.parse(texto);
      await importFullBackup(obj);
      notify('Backup restaurado com sucesso! Recarregando dados...');
      setTimeout(() => window.location.reload(), 700);
    } catch (err) {
      notify(`Falha ao importar backup: ${err.message}`);
    }
  });
}