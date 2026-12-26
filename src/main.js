import { dbGet, dbPut } from './core/storage.js';
import { listBudgetEntries, onBudgetChange } from './core/budgetBus.js';
import { aoImprimir } from './core/aparelho.js';
import { ligarAtalhoResultado } from './ui/atalhoResultado.js';
import { renderBarra, renderHeader, renderMenu, renderNav } from './ui/headerNav.js';
import { mountViewSimulador } from './ui/viewSimulador.js';
import { mountViewMateriais } from './ui/viewMateriais.js';
import { mountViewVigas } from './ui/viewVigas.js';
import { mountViewLajes } from './ui/viewLajes.js';
import { mountViewFundacoes } from './ui/viewFundacoes.js';
import { mountViewTracos } from './ui/viewTracos.js';
import { mountViewAcabamentos } from './ui/viewAcabamentos.js';
import { mountViewFerramentas } from './ui/viewFerramentas.js';
import { mountViewOrcamento } from './ui/viewOrcamento.js';

const appState = {
  mode: 'pedreiro', // 'pedreiro' | 'tecnico'
  theme: 'light',   // 'light' | 'dark'
  activeTab: 'simulador',
  budgetCount: 0
};

const elHeader = document.getElementById('app-header');
const elNav = document.getElementById('app-nav');
const elMain = document.getElementById('app-main');
const elBarra = document.getElementById('app-barra');
const elMenu = document.getElementById('app-menu');
const elToast = document.getElementById('toast-container');

function notify(message) {
  const node = document.createElement('div');
  node.className = 'toast';
  node.textContent = message;
  elToast.appendChild(node);
  setTimeout(() => node.remove(), 3400);
}

function applyTheme() {
  document.documentElement.setAttribute('data-theme', appState.theme);
}

// No papel vale sempre o tema claro: no escuro a letra clara sumiria no branco
aoImprimir(() => document.documentElement.setAttribute('data-theme', 'light'), applyTheme);

async function savePrefs() {
  await dbPut('meta', {
    key: 'prefs',
    mode: appState.mode,
    theme: appState.theme
  });
}

/*
 * Cada troca de aba entra no histórico: o botão Voltar do celular volta para a aba anterior
 * (no mesmo ponto da tela) e, com o menu aberto, só fecha o menu.
 */
const rolagem = {};
let menuAberto = false;

function mostrarAba(tabId, altura = 0) {
  rolagem[appState.activeTab] = window.scrollY;
  appState.activeTab = tabId;
  renderAll();
  window.scrollTo(0, altura);
  // Algumas abas leem o banco antes de desenhar: só depois a página tem altura para rolar
  if (altura) setTimeout(() => { if (appState.activeTab === tabId) window.scrollTo(0, altura); }, 80);
}

function mostrarMenu(abrir) {
  menuAberto = abrir;
  if (abrir === elMenu.open) return;
  if (!abrir) {
    elMenu.close();
    return;
  }
  renderMenu(elMenu, appState, { onTabChange: appState.irPara, onFechar: () => history.back() });
  elMenu.showModal();
}

appState.irPara = tabId => {
  if (tabId === appState.activeTab) {
    if (menuAberto) history.back();
    window.scrollTo(0, 0);
    return;
  }
  if (menuAberto) history.replaceState({ aba: tabId }, '');
  else history.pushState({ aba: tabId }, '');
  mostrarMenu(false);
  mostrarAba(tabId);
};

window.addEventListener('popstate', e => {
  mostrarMenu(Boolean(e.state?.menu));
  const aba = e.state?.aba;
  if (aba && aba !== appState.activeTab) mostrarAba(aba, rolagem[aba]);
});
elMenu.addEventListener('cancel', e => {
  e.preventDefault();
  history.back();
});
elMenu.addEventListener('click', e => { if (e.target === elMenu) history.back(); }); // tocou fora do quadro

function renderNavegacao() {
  const acoes = {
    onTabChange: appState.irPara,
    onMenu: () => {
      history.pushState({ aba: appState.activeTab, menu: true }, '');
      mostrarMenu(true);
    }
  };
  renderNav(elNav, appState, acoes);
  renderBarra(elBarra, appState, acoes);
}

function renderAll() {
  applyTheme();

  renderHeader(elHeader, appState, {
    onModeChange: async (newMode) => {
      appState.mode = newMode;
      await savePrefs();
      renderAll();
    },
    onThemeToggle: async () => {
      appState.theme = appState.theme === 'dark' ? 'light' : 'dark';
      await savePrefs();
      renderAll();
    }
  });

  renderNavegacao();
  renderActiveModule();
}

function renderActiveModule() {
  switch (appState.activeTab) {
    case 'simulador':
      mountViewSimulador(elMain);
      break;
    case 'materiais':
      mountViewMateriais(elMain, appState, notify);
      break;
    case 'vigas':
      mountViewVigas(elMain, appState, notify);
      break;
    case 'lajes':
      mountViewLajes(elMain, appState, notify);
      break;
    case 'fundacoes':
      mountViewFundacoes(elMain, appState, notify);
      break;
    case 'tracos':
      mountViewTracos(elMain, appState, notify);
      break;
    case 'acabamentos':
      mountViewAcabamentos(elMain, appState, notify);
      break;
    case 'ferramentas':
      mountViewFerramentas(elMain, appState, notify);
      break;
    case 'orcamento':
      mountViewOrcamento(elMain, appState, notify);
      break;
    default:
      mountViewVigas(elMain, appState, notify);
  }
}

async function bootstrap() {
  try {
    const prefs = await dbGet('meta', 'prefs');
    if (prefs) {
      appState.mode = prefs.mode || 'pedreiro';
      appState.theme = prefs.theme || 'light';
    }
    const items = await listBudgetEntries();
    appState.budgetCount = items.length;
  } catch (err) {
    console.error('Erro ao iniciar IndexedDB:', err);
  }

  onBudgetChange((items) => {
    appState.budgetCount = items.length;
    renderNavegacao();
  });

  history.scrollRestoration = 'manual';
  history.replaceState({ aba: appState.activeTab }, '');
  ligarAtalhoResultado(elMain, elHeader);
  renderAll();
}

bootstrap();
