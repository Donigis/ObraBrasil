import { dbGet, dbPut } from './core/storage.js';
import { listBudgetEntries, onBudgetChange } from './core/budgetBus.js';
import { renderHeader, renderNav } from './ui/headerNav.js';
import { mountViewSimulador } from './ui/viewSimulador.js';
import { mountViewMateriais } from './ui/viewMateriais.js';
import { mountViewVigas } from './ui/viewVigas.js';
import { mountViewLajes } from './ui/viewLajes.js';
import { mountViewFundacoes } from './ui/viewFundacoes.js';
import { mountViewTracos } from './ui/viewTracos.js';
import { mountViewAcabamentos } from './ui/viewAcabamentos.js';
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

async function savePrefs() {
  await dbPut('meta', {
    key: 'prefs',
    mode: appState.mode,
    theme: appState.theme
  });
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

  renderNav(elNav, appState, {
    onTabChange: (tabId) => {
      appState.activeTab = tabId;
      renderAll();
    }
  });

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
    renderNav(elNav, appState, {
      onTabChange: (tabId) => {
        appState.activeTab = tabId;
        renderAll();
      }
    });
  });

  renderAll();
}

bootstrap();