import { aoImprimir, imprimir } from './aparelho.js';
import { escXml } from '../svg/svgHelper.js';

/**
 * Gera relatório A4 offline (Modo Técnico Completo ou Folha de Obra Simplificada para o Pedreiro)
 * injetando uma folha dedicada no DOM antes de abrir a impressão.
 * Compatível com Navegadores, Electron e Android WebView (Capacitor) sem bloqueio de pop-up.
 */

const mostrarApp = () => document.body.classList.remove('printing-report');
aoImprimir(() => {}, mostrarApp);

function fmtBRL(v) {
  return Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

export function gerarEImprimirRelatorio({
  tipoRelatorio = 'completo', // 'completo' | 'pedreiro'
  obraInfo,
  consolidado,
  porEtapa,
  entradas,
  fotos,
  totalGeral
}) {
  let root = document.getElementById('report-print-root');
  if (!root) {
    root = document.createElement('div');
    root.id = 'report-print-root';
    document.body.appendChild(root);
  }

  const hoje = new Date().toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });

  const isPedreiro = tipoRelatorio === 'pedreiro';

  const tabelaConsolidadoHtml = consolidado.map(item => `
    <tr>
      <td>${escXml(item.nome)}${item.pesoKg ? ` <small>(~${item.pesoKg.toFixed(1)} kg)</small>` : ''}</td>
      <td style="text-align:right;"><strong>${item.qtdFmt} ${escXml(item.un)}</strong></td>
      ${!isPedreiro ? `
        <td style="text-align:right;">${fmtBRL(item.precoUnit)}</td>
        <td style="text-align:right;"><strong>${fmtBRL(item.subtotal)}</strong></td>
      ` : '<td style="text-align:center;">[ &nbsp;&nbsp; ] Conferido</td>'}
    </tr>
  `).join('');

  const etapasHtml = !isPedreiro ? `
    <h3 class="rpt-sec">Resumo de Custos por Etapa</h3>
    <table class="rpt-table">
      <thead><tr><th>Etapa da Obra</th><th style="text-align:right;">Custo Estimado (R$)</th></tr></thead>
      <tbody>
        ${porEtapa.map(e => `<tr><td>${escXml(e.etapa)}</td><td style="text-align:right;"><strong>${fmtBRL(e.total)}</strong></td></tr>`).join('')}
        <tr class="rpt-total-row"><td>TOTAL GERAL ESTIMADO ${consolidado.some(m => m.codigo.startsWith('mao_obra')) ? '(MATERIAIS E MÃO DE OBRA)' : 'DE MATERIAIS'}</td><td style="text-align:right;">${fmtBRL(totalGeral)}</td></tr>
      </tbody>
    </table>
  ` : '';

  const detalhamentoEntradasHtml = entradas.map(ent => `
    <div class="rpt-entry">
      <strong>[${escXml(ent.etapa)}] ${escXml(ent.titulo)}</strong>
      <div class="rpt-entry-items">
        ${ent.materiais.map(m => `${escXml(m.nome)}: <b>${m.qtd} ${escXml(m.un)}</b>`).join(' • ')}
      </div>
    </div>
  `).join('');

  const fotosHtml = !isPedreiro && fotos.length > 0 ? `
    <h3 class="rpt-sec" style="page-break-before: auto;">Registro Fotográfico da Obra (${fotos.length} foto(s))</h3>
    <div class="rpt-photo-grid">
      ${fotos.map(f => `
        <figure class="rpt-photo-card">
          <img src="${f.dataUrl}" alt="${escXml(f.legenda || f.etapa)}" />
          <figcaption><strong>${escXml(f.etapa)}</strong> — ${escXml(f.legenda || 'Sem legenda')} (${new Date(f.createdAt).toLocaleDateString('pt-BR')})</figcaption>
        </figure>
      `).join('')}
    </div>
  ` : '';

  root.innerHTML = `
    <div class="rpt-doc">
      <header class="rpt-header">
        <div>
          <h1>ObraMaster PRO — ${isPedreiro ? 'FOLHA DE OBRA (PEDREIRO)' : 'RELATÓRIO DE ORÇAMENTO E QUANTITATIVOS'}</h1>
          <p><strong>Obra:</strong> ${escXml(obraInfo.nomeObra || 'Minha Obra')} &nbsp;|&nbsp; <strong>Cliente / Local:</strong> ${escXml(obraInfo.cliente || '—')}</p>
        </div>
        <div class="rpt-date">Emitido em<br/><strong>${hoje}</strong></div>
      </header>

      <h3 class="rpt-sec">Lista Consolidada de Compras e Materiais</h3>
      <table class="rpt-table">
        <thead>
          <tr>
            <th>Material</th>
            <th style="text-align:right;">Quantidade Total</th>
            ${!isPedreiro
              ? '<th style="text-align:right;">Preço Unit.</th><th style="text-align:right;">Subtotal</th>'
              : '<th style="text-align:center;">Check Obra</th>'}
          </tr>
        </thead>
        <tbody>
          ${tabelaConsolidadoHtml || '<tr><td colspan="4">Nenhum item cadastrado no orçamento.</td></tr>'}
        </tbody>
      </table>

      ${etapasHtml}

      <h3 class="rpt-sec">Itens / Elementos Calculados na Obra</h3>
      ${detalhamentoEntradasHtml || '<p>Nenhum cálculo salvo até o momento.</p>'}

      ${fotosHtml}

      <footer class="rpt-legal">
        <strong>AVISO LEGAL OBRIGATÓRIO:</strong> Este documento foi gerado pelo ObraMaster PRO (Motor FlexViga) como ferramenta de pré-dimensionamento, estudo e estimativa de obra (NBR 6118 / NBR 6120). Não substitui o projeto estrutural executivo nem a emissão de ART/RRT por engenheiro civil ou arquiteto legalmente habilitado.
      </footer>
    </div>
  `;

  document.body.classList.add('printing-report');

  // Pequeno atraso garante renderização das imagens antes da caixa de impressão
  setTimeout(async () => {
    try {
      await imprimir(`ObraMaster - ${obraInfo.nomeObra || 'Minha Obra'}`);
    } finally {
      setTimeout(mostrarApp, 1500); // caso o ambiente não avise que a impressão terminou
    }
  }, 120);
}