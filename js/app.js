// Aplicação Principal Copa Federações 2026
import { store } from './data/store.js';
import { firebaseService } from './data/firebaseClient.js';
import { initAuthUI, showLoginPortal, hideLoginPortal, auth } from './modules/auth.js';
import { renderDashboard } from './modules/dashboard.js';
import { initCategoryView, renderCategoryView } from './modules/categoryView.js';
import { initBracketView, renderBracket } from './modules/bracketView.js';
import { initRankingView, renderRanking } from './modules/rankingView.js';
import { initSeedView, renderSeedView } from './modules/seedView.js';
import { initTeamsAthletesView, renderTeamsAthletes } from './modules/teamsAthletesView.js';
import { initConfigView, renderConfig } from './modules/configView.js';
import { initReportView, renderReportView } from './modules/reportView.js';
import { openMatchModal, openScheduleModal, openConfigureFirstRoundModal, openEditFirstRoundCardModal } from './modules/modal.js';

const GUEST_ALLOWED_TABS = ['chaveamento', 'ranking', 'atletas', 'relatorios', 'cabecas'];
let activeTab = 'home';

export function updateNavTabsAccess() {
  const isAdmin = Boolean(window.auth && typeof window.auth.isAdmin === 'function' && window.auth.isAdmin());

  // Atualiza botões da barra de navegação principal e botões da barra superior
  const tabButtons = document.querySelectorAll('.nav-tab, .btn-topbar[data-tab]');
  tabButtons.forEach(btn => {
    const tab = btn.dataset.tab;
    if (isAdmin) {
      btn.style.display = '';
      btn.removeAttribute('disabled');
      btn.classList.remove('nav-tab-restricted');
    } else {
      if (GUEST_ALLOWED_TABS.includes(tab)) {
        btn.style.display = '';
        btn.removeAttribute('disabled');
        btn.classList.remove('nav-tab-restricted');
      } else {
        btn.style.display = 'none';
        btn.setAttribute('disabled', 'true');
        btn.classList.add('nav-tab-restricted');
      }
    }
  });

  // Se o visitante estiver numa aba restrita, redireciona para 'chaveamento'
  if (!isAdmin && !GUEST_ALLOWED_TABS.includes(activeTab)) {
    switchTab('chaveamento');
  }
}

function switchTab(tabId) {
  const isAdmin = Boolean(window.auth && typeof window.auth.isAdmin === 'function' && window.auth.isAdmin());

  // Bloqueio rigoroso de navegação no modo visitante/espectador
  if (!isAdmin && !GUEST_ALLOWED_TABS.includes(tabId)) {
    if (window.toast && typeof window.toast.show === 'function') {
      window.toast.show({
        title: 'Acesso Restrito',
        message: 'No modo visitante/espectador, os menus Confrontos, Classificação e Atletas estão liberados para consulta.',
        type: 'warning'
      });
    }
    tabId = 'chaveamento';
  }

  activeTab = tabId;

  // Atualiza botões da barra de navegação
  const tabs = document.querySelectorAll('.nav-tab');
  tabs.forEach(tab => {
    if (tab.dataset.tab === tabId) {
      tab.classList.add('active');
    } else {
      tab.classList.remove('active');
    }
  });

  // Atualiza views visíveis
  const views = document.querySelectorAll('.app-view');
  views.forEach(v => {
    if (v.id === `view-${tabId}`) {
      v.classList.add('active');
    } else {
      v.classList.remove('active');
    }
  });

  // Renderiza a view correspondente
  renderCurrentView();
}

function renderCurrentView() {
  try {
    if (activeTab === 'home') renderDashboard();
    else if (activeTab === 'categorias') renderCategoryView();
    else if (activeTab === 'atletas' || activeTab === 'cadastro') renderTeamsAthletes();
    else if (activeTab === 'chaveamento') renderBracket();
    else if (activeTab === 'ranking') renderRanking();
    else if (activeTab === 'cabecas' || activeTab === 'cabeca-chave') renderSeedView();
    else if (activeTab === 'relatorios') renderReportView();
    else if (activeTab === 'configuracoes') renderConfig();
  } catch (err) {
    console.error(`Erro ao renderizar view ${activeTab}:`, err);
  }

  updateBadges();
}

function updateBadges() {
  const allGames = store.getAllGames();
  const liveCount = allGames.filter(g => g.status === 'em andamento').length;

  const topLiveBadge = document.getElementById('topbar-live-count');
  if (topLiveBadge) {
    topLiveBadge.textContent = liveCount > 0 ? `${liveCount} AO VIVO` : 'SEM JOGOS AO VIVO';
  }
}

// Inicialização da Aplicação
function initApp() {
  console.log('INIT APP EXECUTING');
  // Exposição global de funções para eventos HTML inline
  window.switchTab = switchTab;
  window.openMatchScore = (code, catId = 'prof') => openMatchModal(code, catId);
  window.openScheduleDetails = (code, catId = 'prof') => openScheduleModal(code, catId);
  window.openConfigureFirstRoundModal = (catId = 'prof') => openConfigureFirstRoundModal(catId);
  window.openEditFirstRoundCardModal = (code, catId = 'prof') => openEditFirstRoundCardModal(code, catId);

  // Exposição global de autenticação
  window.showLoginPortal = showLoginPortal;
  window.hideLoginPortal = hideLoginPortal;
  window.auth = auth;

  // Inicializa submódulos de eventos
  initCategoryView();
  initBracketView();
  initSeedView();
  initRankingView();
  initReportView();
  initTeamsAthletesView();
  initConfigView();
  initAuthUI();

  // Configura cliques nos botões de tabs
  const tabButtons = document.querySelectorAll('.nav-tab');
  tabButtons.forEach(btn => {
    btn.addEventListener('click', () => {
      switchTab(btn.dataset.tab);
    });
  });

  // Reatividade: quando os dados mudam no Store, re-renderiza a view atual
  store.subscribe(() => {
    renderCurrentView();
  });

  // Notificação global de atualização em tempo real para todos os usuários
  window.showLiveUpdateToast = (summary) => {
    if (window.toast && typeof window.toast.show === 'function') {
      window.toast.show({
        title: '⚡ Arbitragem CBT (Baumann)',
        message: summary || 'Placar e chaveamento atualizados em tempo real.',
        type: 'info',
        duration: 5000
      });
    }
  };


  // Inicializa o serviço do Firebase e vincula status visual na Topbar
  firebaseService.onStatusChange((status, msg) => {
    updateSyncPill(status, msg);
  });
  firebaseService.init(store);

  // Inicializa o controle de zoom da aplicação (Padrão 85%)
  initZoomController();

  window.updateNavTabsAccess = updateNavTabsAccess;
  updateNavTabsAccess();

  // Render inicial conforme perfil de acesso
  if (!auth.isAdmin()) {
    switchTab('chaveamento');
  } else {
    switchTab('home');
  }

  // Fechar modal ao pressionar ESC
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      const overlay = document.getElementById('match-modal-overlay');
      if (overlay) overlay.classList.remove('active');
    }
  });
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initApp);
} else {
  initApp();
}

function initZoomController() {
  const DEFAULT_ZOOM = 85;
  const MIN_ZOOM = 70;
  const MAX_ZOOM = 110;
  const STEP = 5;

  let currentZoom = parseInt(localStorage.getItem('copa_zoom_level'), 10);
  if (isNaN(currentZoom) || currentZoom < MIN_ZOOM || currentZoom > MAX_ZOOM) {
    currentZoom = DEFAULT_ZOOM;
  }

  const zoomText = document.getElementById('zoom-level-display');
  const btnOut = document.getElementById('btn-zoom-out');
  const btnIn = document.getElementById('btn-zoom-in');
  const btnReset = document.getElementById('btn-zoom-reset');

  function applyZoom(zoom) {
    currentZoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom));
    document.documentElement.style.zoom = (currentZoom / 100).toString();
    if (zoomText) zoomText.textContent = `${currentZoom}%`;
    localStorage.setItem('copa_zoom_level', currentZoom.toString());
  }

  if (btnOut) {
    btnOut.addEventListener('click', () => applyZoom(currentZoom - STEP));
  }
  if (btnIn) {
    btnIn.addEventListener('click', () => applyZoom(currentZoom + STEP));
  }
  if (btnReset) {
    btnReset.addEventListener('click', () => applyZoom(DEFAULT_ZOOM));
  }

  // Aplica imediatamente
  applyZoom(currentZoom);

  window.setAppZoom = applyZoom;
}

function updateSyncPill(status, message) {
  const container = document.getElementById('topbar-sync-status');
  if (!container) return;

  let label = 'Firebase Conectado';
  let cssClass = 'connected';
  let tooltip = 'Sincronização em tempo real ativa com o Firebase Realtime Database.';

  if (status === 'connected') {
    label = 'Firebase Conectado';
    cssClass = 'connected';
    tooltip = 'Sincronização em tempo real ativa. Atualizações instantâneas entre todos os aparelhos.';
  } else if (status === 'syncing') {
    label = 'Sincronizando...';
    cssClass = 'syncing';
    tooltip = 'Enviando alterações para o Firebase...';
  } else if (status === 'connecting') {
    label = 'Conectando...';
    cssClass = 'connecting';
    tooltip = 'Conectando ao Firebase Realtime Database...';
  } else if (status === 'error') {
    label = 'Firebase Desconectado';
    cssClass = 'error';
    tooltip = message ? `Erro: ${message}. Clique para configurar.` : 'Falha na conexão com o Firebase. Clique para configurar.';
  } else {
    label = 'Firebase Offline';
    cssClass = 'disconnected';
    tooltip = 'Firebase não configurado. Clique para configurar.';
  }

  container.innerHTML = `
    <div class="pill-supabase ${cssClass}" onclick="window.switchTab('configuracoes')" title="${tooltip}">
      <span class="pill-supabase-dot"></span>
      <span>${label}</span>
    </div>
  `;
}

// Função Global para Limpar Cache do Aplicativo e deixar execução mais rápida e leve
window.clearAppCache = async () => {
  try {
    if ('caches' in window) {
      const cacheNames = await caches.keys();
      await Promise.all(cacheNames.map(name => caches.delete(name)));
    }

    if ('serviceWorker' in navigator) {
      const registrations = await navigator.serviceWorker.getRegistrations();
      for (const reg of registrations) {
        await reg.unregister();
      }
    }

    try {
      sessionStorage.clear();
    } catch (e) { }

    if (window.toast && typeof window.toast.show === 'function') {
      window.toast.show({
        title: 'Cache Limpo com Sucesso! 🧹',
        message: 'Aplicativo descarregado da memória. Recarregando versão mais recente e leve...',
        type: 'success',
        duration: 1800
      });
    }

    setTimeout(() => {
      const cleanUrl = window.location.origin + window.location.pathname + '?clear=' + Date.now();
      window.location.replace(cleanUrl);
    }, 350);
  } catch (err) {
    console.warn('Erro ao limpar cache:', err);
    window.location.reload(true);
  }
};
