/**
 * Barra superior com alternância de Modo (Pedreiro / Técnico), Tema (Sol / Escuro)
 * e navegação entre os 8 módulos do ObraMaster PRO.
 */

export const MODULES = [
  { id: 'simulador',   label: '1. Simulador: Aguenta?', ready: true },
  { id: 'materiais',   label: '2. Quanto Vou Gastar', ready: true },
  { id: 'vigas',       label: '3. Vigas (FlexViga)', ready: true },
  { id: 'lajes',       label: '4. Lajes',            ready: true },
  { id: 'fundacoes',   label: '5. Bases & Pilares',  ready: true },
  { id: 'tracos',      label: '6. Concreto & Traço', ready: true },
  { id: 'acabamentos', label: '7. Obra Geral',       ready: true },
  { id: 'orcamento',   label: '8. Orçamento & PDF',  ready: true }
];

export function renderHeader(container, state, handlers) {
  container.innerHTML = `
    <div class="brand-box">
      <div class="brand-logo" aria-hidden="true">OM</div>
      <div>
        <h1 class="brand-title">ObraMaster PRO</h1>
        <span class="brand-sub">Motor FlexViga • 100% Offline</span>
      </div>
    </div>

    <div class="header-controls">
      <div class="mode-switch" role="group" aria-label="Modo de exibição">
        <button type="button" class="mode-btn ${state.mode === 'pedreiro' ? 'active' : ''}" data-mode="pedreiro">
          Modo Pedreiro
        </button>
        <button type="button" class="mode-btn ${state.mode === 'tecnico' ? 'active' : ''}" data-mode="tecnico">
          Modo Técnico
        </button>
      </div>

      <button type="button" id="btn-theme-toggle" class="btn btn-secondary btn-sm" title="Alternar tema de alto contraste">
        ${state.theme === 'dark' ? 'Tema Sol' : 'Tema Escuro'}
      </button>
    </div>
  `;

  container.querySelectorAll('[data-mode]').forEach(btn => {
    btn.addEventListener('click', () => handlers.onModeChange(btn.dataset.mode));
  });

  container.querySelector('#btn-theme-toggle').addEventListener('click', handlers.onThemeToggle);
}

export function renderNav(container, state, handlers) {
  container.innerHTML = MODULES.map(mod => {
    const badge = mod.id === 'orcamento' && state.budgetCount > 0
      ? `<span class="nav-badge">${state.budgetCount}</span>`
      : '';
    return `
      <button type="button" class="nav-tab ${state.activeTab === mod.id ? 'active' : ''}" data-tab="${mod.id}">
        ${mod.label}${badge}
      </button>
    `;
  }).join('');

  container.querySelectorAll('[data-tab]').forEach(btn => {
    btn.addEventListener('click', () => handlers.onTabChange(btn.dataset.tab));
  });

  // No celular as abas não cabem todas: deixa a aberta à vista
  const aberta = container.querySelector('.nav-tab.active');
  if (aberta) container.scrollLeft = aberta.offsetLeft - (container.clientWidth - aberta.offsetWidth) / 2;
}