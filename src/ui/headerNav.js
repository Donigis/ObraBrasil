/**
 * Barra superior com alternância de Modo (Pedreiro / Técnico), Tema (Sol / Escuro)
 * e navegação entre os 9 módulos do ObraMaster PRO.
 * No computador: abas no alto. No celular: barra fixa embaixo, ao alcance do polegar, e o menu com tudo.
 */

const traco = d => `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;

export const MODULES = [
  { id: 'simulador',   label: '1. Simulador: Aguenta?', curto: 'Aguenta?',    icone: traco('<path d="M3 11h18v4H3zM6 15v6M18 15v6M12 2v6M9 5l3 3 3-3"/>') },
  { id: 'materiais',   label: '2. Quanto Vou Gastar',   curto: 'Gastos',      icone: traco('<path d="M3 8l9-5 9 5v8l-9 5-9-5zM3 8l9 5 9-5M12 13v8"/>') },
  { id: 'vigas',       label: '3. Vigas (FlexViga)',    curto: 'Vigas',       icone: traco('<path d="M2 8h20v7H2zM2 12.500h20M7 8v7M12 8v7M17 8v7"/>') },
  { id: 'lajes',       label: '4. Lajes',               curto: 'Lajes',       icone: traco('<path d="M12 4l10 5-10 5L2 9zM2 14l10 5 10-5"/>') },
  { id: 'fundacoes',   label: '5. Bases & Pilares',     curto: 'Bases e pilares', topo: 'Bases', icone: traco('<path d="M9 3h6v11H9zM4 18l5-4h6l5 4v3H4z"/>') },
  { id: 'tracos',      label: '6. Concreto & Traço',    curto: 'Concreto',    icone: traco('<path d="M4 8h16l-2 13H6zM4 8a8 3 0 0 1 16 0M9 13h6"/>') },
  { id: 'acabamentos', label: '7. Obra Geral',          curto: 'Obra geral',  icone: traco('<path d="M3 11l9-8 9 8M5 10v11h14V10M10 21v-7h4v7"/>') },
  { id: 'ferramentas', label: '8. Ferramentas',         curto: 'Ferramentas', icone: traco('<path d="M4 3v17h17zM8 13v3h3M4 7h2M4 11h2"/>') },
  { id: 'orcamento',   label: '9. Orçamento & PDF',     curto: 'Orçamento',   icone: traco('<path d="M6 2h9l4 4v16H6zM9 10h7M9 14h7M9 18h4"/>') }
];

const NA_BARRA = ['simulador', 'materiais', null, 'ferramentas', 'orcamento']; // null = botão Menu
const ICONE_MENU = traco('<path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z"/>');
const ICONE_SOL = traco('<circle cx="12" cy="12" r="4"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M5 19l2-2M17 7l2-2"/>');
const ICONE_LUA = traco('<path d="M20 14A8.500 8.500 0 1 1 10 4a7 7 0 0 0 10 10z"/>');

const contagem = (id, state) => (id === 'orcamento' && state.budgetCount > 0 ? `<span class="nav-badge">${state.budgetCount}</span>` : '');
const ligar = (container, aoEscolher) => container.querySelectorAll('[data-tab]').forEach(btn => {
  btn.addEventListener('click', () => aoEscolher(btn.dataset.tab));
});

export function renderHeader(container, state, handlers) {
  const escuro = state.theme === 'dark';
  const aberto = MODULES.find(m => m.id === state.activeTab);
  container.innerHTML = `
    <div class="brand-box">
      <div class="brand-logo" aria-hidden="true">OM</div>
      <div class="brand-nomes">
        <h1 class="brand-title">ObraMaster PRO</h1>
        <span class="brand-sub">Motor FlexViga • 100% Offline</span>
        <span class="brand-aba" aria-hidden="true">${aberto?.topo || aberto?.curto || ''}</span>
      </div>
    </div>

    <div class="header-controls">
      <div class="mode-switch" role="group" aria-label="Modo de exibição">
        <button type="button" class="mode-btn ${state.mode === 'pedreiro' ? 'active' : ''}" data-mode="pedreiro" aria-pressed="${state.mode === 'pedreiro'}">
          <span class="so-computador">Modo</span> Pedreiro
        </button>
        <button type="button" class="mode-btn ${state.mode === 'tecnico' ? 'active' : ''}" data-mode="tecnico" aria-pressed="${state.mode === 'tecnico'}">
          <span class="so-computador">Modo</span> Técnico
        </button>
      </div>

      <button type="button" id="btn-theme-toggle" class="btn btn-secondary btn-sm" title="Alternar tema de alto contraste" aria-label="${escuro ? 'Tema Sol' : 'Tema Escuro'}">
        <span class="so-computador">${escuro ? 'Tema Sol' : 'Tema Escuro'}</span><span class="so-celular">${escuro ? ICONE_SOL : ICONE_LUA}</span>
      </button>
    </div>
  `;

  container.querySelectorAll('[data-mode]').forEach(btn => {
    btn.addEventListener('click', () => handlers.onModeChange(btn.dataset.mode));
  });

  container.querySelector('#btn-theme-toggle').addEventListener('click', handlers.onThemeToggle);
}

export function renderNav(container, state, handlers) {
  container.innerHTML = MODULES.map(mod => `
      <button type="button" class="nav-tab ${state.activeTab === mod.id ? 'active' : ''}" data-tab="${mod.id}">
        ${mod.label}${contagem(mod.id, state)}
      </button>
    `).join('');
  ligar(container, handlers.onTabChange);
}

/** Celular: barra fixa embaixo. */
export function renderBarra(container, state, handlers) {
  const noMenu = !NA_BARRA.includes(state.activeTab);
  container.innerHTML = NA_BARRA.map(id => {
    if (!id) {
      return `<button type="button" class="barra-item ${noMenu ? 'active' : ''}" data-menu aria-haspopup="dialog">${ICONE_MENU}<span>Menu</span></button>`;
    }
    const mod = MODULES.find(m => m.id === id);
    const aberta = state.activeTab === id;
    return `<button type="button" class="barra-item ${aberta ? 'active' : ''}" data-tab="${id}" ${aberta ? 'aria-current="page"' : ''}>${mod.icone}<span>${mod.curto}</span>${contagem(id, state)}</button>`;
  }).join('');
  ligar(container, handlers.onTabChange);
  container.querySelector('[data-menu]').addEventListener('click', handlers.onMenu);
}

/** Celular: todos os módulos em botões grandes. */
export function renderMenu(dialogo, state, handlers) {
  dialogo.innerHTML = `
    <div class="menu-topo">
      <h2>O que você quer fazer?</h2>
      <button type="button" class="btn btn-secondary btn-sm" data-fechar>Fechar</button>
    </div>
    <div class="menu-grade">
      ${MODULES.map(mod => `<button type="button" class="menu-item ${state.activeTab === mod.id ? 'active' : ''}" data-tab="${mod.id}">${mod.icone}<span>${mod.curto}</span>${contagem(mod.id, state)}</button>`).join('')}
    </div>`;
  ligar(dialogo, handlers.onTabChange);
  dialogo.querySelector('[data-fechar]').addEventListener('click', handlers.onFechar);
}
