// Módulo de Visualização e Interação do Chaveamento
import { store } from '../data/store.js';
import { calculateCategoryPlacements, isSlotVagaLivre, isFirstRoundGame, clearPostFirstRoundPropagation } from './bracketEngine.js';
import { openMatchModal, openEditFirstRoundCardModal, openMatchLineupModal } from './modal.js';
import { toast } from './toast.js';
import { applyProRealResults } from '../data/copaProReal.js';

export const UF_TO_STATE_NAME = {
  AC: 'Acre',
  AL: 'Alagoas',
  AP: 'Amapá',
  AM: 'Amazonas',
  BA: 'Bahia',
  CE: 'Ceará',
  DF: 'Distrito Federal',
  ES: 'Espírito Santo',
  GO: 'Goiás',
  MA: 'Maranhão',
  MT: 'Mato Grosso',
  MS: 'Mato Grosso do Sul',
  MG: 'Minas Gerais',
  PA: 'Pará',
  PB: 'Paraíba',
  PR: 'Paraná',
  PE: 'Pernambuco',
  PI: 'Piauí',
  RJ: 'Rio de Janeiro',
  RN: 'Rio Grande do Norte',
  RS: 'Rio Grande do Sul',
  RO: 'Rondônia',
  RR: 'Roraima',
  SC: 'Santa Catarina',
  SP: 'São Paulo',
  SE: 'Sergipe',
  TO: 'Tocantins'
};

export function getStateName(team) {
  if (!team) return '';
  const uf = (team.uf || '').toUpperCase();
  return UF_TO_STATE_NAME[uf] || team.nome || team.uf || '';
}

export function getMatchSlotLineBadge(game, slot) {
  if (!game || !game.code) return '';
  const code = game.code;
  // 1ª Fase (C1 a C16): Linhas 1 a 32 oficiais da chave
  const m1 = code.match(/^C([1-9]|1[0-6])$/);
  if (m1) {
    const matchNum = parseInt(m1[1], 10);
    const lineNum = slot === 'A' ? ((matchNum - 1) * 2 + 1) : ((matchNum - 1) * 2 + 2);
    return `<span class="slot-line-tag" style="background: #028090; color: #ffffff; font-weight: 800; font-size: 0.72rem; padding: 2px 7px; border-radius: 4px; margin-right: 6px; flex-shrink: 0; box-shadow: 0 1px 2px rgba(0,0,0,0.12);" title="Posição oficial na chave (Linha ${lineNum})">Linha ${lineNum}</span>`;
  }
  // Oitavas (C17 a C24)
  const m2 = code.match(/^C(1[7-9]|2[0-4])$/);
  if (m2) {
    const matchNum = parseInt(m2[1], 10);
    const lStart = slot === 'A' ? ((matchNum - 17) * 4 + 1) : ((matchNum - 17) * 4 + 3);
    const lEnd = lStart + 1;
    return `<span class="slot-line-tag" style="background: #0369a1; color: #ffffff; font-weight: 800; font-size: 0.68rem; padding: 2px 6px; border-radius: 4px; margin-right: 6px; flex-shrink: 0;" title="Vencedor das Linhas ${lStart}-${lEnd}">L${lStart}-${lEnd}</span>`;
  }
  return '';
}

let currentCategory = 'prof';
let currentSubtab = 'principal'; // principal | reversa_5_8 | reversa_9_16 | reversa_13_16 | reversa_17_24 | reversa_25_27
let currentViewMode = 'tree'; // tree | table
let bracketFitScreen = true; // Por padrão, tudo em 1 tela única sem rolagem horizontal
let lastRenderedViewKey = null;
let lastInteractionMatchCode = null;
let pendingFocusTarget = null;

export function initBracketView() {
  window.openEditFirstRoundCardModal = (code, catId) => openEditFirstRoundCardModal(code, catId || currentCategory);
  window.openMatchScore = (code, catId) => openMatchModal(code, catId || currentCategory);
  window.openMatchLineupModal = (code, catId, slot = 'A') => openMatchLineupModal(code, catId || currentCategory, slot);

  // Atualização direta do resultado ao lado de cada estado
  window.handleTeamScoreChange = (code, catId, slot, rawVal, keepSelfFocus = false) => {
    if (!window.auth || typeof window.auth.isAdmin !== 'function' || !window.auth.isAdmin()) {
      toast.show({ title: 'Acesso Restrito', message: 'Apenas administradores podem atualizar placares.', type: 'warning' });
      return;
    }
    const cat = catId || currentCategory;
    const game = store.getGames(cat).find(g => g.code === code);
    if (!game) return;

    lastInteractionMatchCode = code;
    if (keepSelfFocus) {
      pendingFocusTarget = { code, cat, slot };
    }

    const trimmed = String(rawVal ?? '').trim();
    const numVal = trimmed === '' ? null : parseInt(trimmed, 10);

    let scoreA = slot === 'A' ? numVal : (game.vitorias_a != null ? Number(game.vitorias_a) : null);
    let scoreB = slot === 'B' ? numVal : (game.vitorias_b != null ? Number(game.vitorias_b) : null);

    if (scoreA === null && scoreB === null) {
      window.clearDirectMatchScore(code, cat);
      return;
    }

    const valA = scoreA === null ? 0 : scoreA;
    const valB = scoreB === null ? 0 : scoreB;

    game.vitorias_a = valA;
    game.vitorias_b = valB;
    game.placar_confronto = `${valA} x ${valB}`;

    let winnerChoice = null;
    if (valA > valB) {
      winnerChoice = 'a';
    } else if (valB > valA) {
      winnerChoice = 'b';
    }

    if (winnerChoice) {
      const isA = winnerChoice === 'a';
      const winnerTeam = isA ? game.lado_a : game.lado_b;
      const loserTeam = isA ? game.lado_b : game.lado_a;

      const scoresObj = {
        resultado_jogo1: winnerChoice,
        placar_jogo1: `${valA} x ${valB}`,
        vitorias_a: valA,
        vitorias_b: valB,
        resultado_jogo2: null,
        placar_jogo2: '',
        resultado_jogo3: null,
        placar_jogo3: ''
      };
      const summary = `${winnerTeam?.nome || winnerTeam?.uf || 'Vencedor'} venceu ${code} (${valA} x ${valB})`;
      store.recordMatchResult(cat, code, scoresObj, summary);
      toast.show({ title: 'Resultado Salvo', message: `${getStateName(winnerTeam)} venceu o confronto ${code} (${valA} x ${valB})!`, type: 'success' });
    } else {
      const scoresObj = {
        resultado_jogo1: null,
        placar_jogo1: `${valA} x ${valB}`,
        vitorias_a: valA,
        vitorias_b: valB,
        resultado_jogo2: null,
        placar_jogo2: '',
        resultado_jogo3: null,
        placar_jogo3: '',
        status: (valA > 0 || valB > 0) ? 'em andamento' : 'aguardando'
      };
      const summary = `Placar do jogo ${code} definido como ${valA} x ${valB}`;
      store.recordMatchResult(cat, code, scoresObj, summary);
    }

    if (window.renderRanking && document.getElementById('view-ranking')?.classList.contains('active')) {
      window.renderRanking();
    }
  };

  window.handleLoadProRealResults = () => {
    if (!window.auth || typeof window.auth.isAdmin !== 'function' || !window.auth.isAdmin()) {
      toast.show({ title: 'Acesso Restrito', message: 'Apenas administradores podem carregar resultados.', type: 'warning' });
      return;
    }
    if (!confirm('Carregar a chave principal REAL da categoria Profissional (súmula oficial CBT, 17–21/11/2026)? Isso substitui os confrontos e resultados atuais da categoria e distribui vencedores e perdedores nas chaves reversas.')) return;
    const res = applyProRealResults(store, 'prof');
    toast.show({
      title: 'Chave real carregada',
      message: `${res.aplicados} resultados aplicados${res.falhas.length ? ` (não aplicados: ${res.falhas.join(', ')})` : ''}.`,
      type: res.falhas.length ? 'warning' : 'success'
    });
    window.switchBracketCategory('prof');
  };

  window.clearDirectMatchScore = (code, catId) => {
    if (!window.auth || typeof window.auth.isAdmin !== 'function' || !window.auth.isAdmin()) return;
    const cat = catId || currentCategory;
    const games = store.getGames(cat);
    const game = games.find(g => g.code === code);
    if (!game) return;

    lastInteractionMatchCode = code;

    const oldWinnerId = game.vencedor_id;
    const oldLoserId = game.perdedor_id;
    if (oldWinnerId || oldLoserId) {
      clearPostFirstRoundPropagation(games, game, oldWinnerId, oldLoserId);
    }

    game.placar_confronto = '';
    game.resultado_jogo1 = null;
    game.placar_jogo1 = '';
    game.resultado_jogo2 = null;
    game.placar_jogo2 = '';
    game.resultado_jogo3 = null;
    game.placar_jogo3 = '';
    game.vitorias_a = 0;
    game.vitorias_b = 0;
    game.vencedor_id = null;
    game.perdedor_id = null;
    game.status = (game.lado_a && game.lado_b) ? 'em espera' : 'aguardando';

    store.save(true, `Placar do jogo ${code} limpo`);
    toast.show({ title: 'Placar Limpo', message: `Confronto ${code} reiniciado para aguardando.`, type: 'info' });
    if (window.renderRanking && document.getElementById('view-ranking')?.classList.contains('active')) {
      window.renderRanking();
    }
  };

  window.switchBracketCategory = (catId) => {
    currentCategory = catId;
    if (catId) {
      window.selectedTournamentCategory = catId;
    }
    renderBracket();
  };

  window.switchBracketSubtab = (subtab) => {
    currentSubtab = subtab;
    renderBracket();
  };

  window.switchBracketViewMode = (mode) => {
    currentViewMode = mode;
    renderBracket();
  };

  window.toggleBracketFitScreen = () => {
    bracketFitScreen = !bracketFitScreen;
    renderBracket();
    if (bracketFitScreen) {
      setTimeout(() => {
        if (typeof window.autoFitBracketToScreen === 'function') {
          window.autoFitBracketToScreen();
        }
      }, 50);
    }
  };

  window.autoFitBracketToScreen = () => {
    if (!bracketFitScreen || currentViewMode !== 'tree') return;
    const container = document.getElementById('bracketTreeContainer');
    const wrapper = document.getElementById('bracketRoundsWrapper');
    if (!container || !wrapper) return;

    wrapper.style.transform = '';
    wrapper.style.transformOrigin = 'top left';

    const containerWidth = container.clientWidth;
    const wrapperWidth = wrapper.scrollWidth;

    if (wrapperWidth > containerWidth && containerWidth > 320) {
      const scale = Math.max(0.55, (containerWidth - 6) / wrapperWidth);
      wrapper.style.transform = `scale(${scale})`;
      wrapper.style.transformOrigin = 'top left';
      wrapper.style.width = `${Math.round(100 / scale)}%`;
    } else {
      wrapper.style.transform = '';
      wrapper.style.width = '100%';
    }
  };

  // Função para permitir clicar e arrastar com o mouse para navegar em qualquer direção (360° pan horizontal e vertical)
  window.initBracketDragScroll = () => {
    const container = document.getElementById('bracketTreeContainer');
    if (!container) return;

    if (container._dragCleanup) {
      container._dragCleanup();
    }

    let isDown = false;
    let lastClientX = 0;
    let lastClientY = 0;
    let totalMovedX = 0;
    let totalMovedY = 0;
    let hasMoved = false;

    const onMouseDown = (e) => {
      // Apenas botão principal (esquerdo) do mouse
      if (e.button !== 0) return;

      // Não inicia arraste se clicou em elementos interativos
      const tag = e.target.tagName ? e.target.tagName.toLowerCase() : '';
      if (['input', 'select', 'button', 'a', 'label', 'textarea'].includes(tag)) return;
      if (e.target.closest && e.target.closest('input, select, button, a, .qatar-pill-score-wrap, .qatar-btn-edit-match, .qatar-reset-btn')) {
        return;
      }

      isDown = true;
      hasMoved = false;
      totalMovedX = 0;
      totalMovedY = 0;
      lastClientX = e.clientX;
      lastClientY = e.clientY;
      container.classList.add('is-dragging');
    };

    const onMouseMove = (e) => {
      if (!isDown) return;

      const deltaX = e.clientX - lastClientX;
      const deltaY = e.clientY - lastClientY;
      lastClientX = e.clientX;
      lastClientY = e.clientY;

      totalMovedX += Math.abs(deltaX);
      totalMovedY += Math.abs(deltaY);

      if (totalMovedX > 3 || totalMovedY > 3) {
        hasMoved = true;
        e.preventDefault();

        // ROLAGEM HORIZONTAL (esquerda e direita)
        container.scrollLeft -= deltaX * 1.35;

        // ROLAGEM VERTICAL (cima e baixo)
        const canScrollContainerY = container.scrollHeight > container.clientHeight;
        if (canScrollContainerY) {
          const prevTop = container.scrollTop;
          container.scrollTop -= deltaY * 1.35;
          if (container.scrollTop === prevTop) {
            window.scrollBy({ top: -deltaY * 1.25, left: 0, behavior: 'instant' });
          }
        } else {
          window.scrollBy({ top: -deltaY * 1.35, left: 0, behavior: 'instant' });
        }
      }
    };

    const onMouseUp = () => {
      if (isDown) {
        isDown = false;
        container.classList.remove('is-dragging');
      }
    };

    const onClickCapture = (e) => {
      if (hasMoved) {
        e.preventDefault();
        e.stopPropagation();
        hasMoved = false;
      }
    };

    container.addEventListener('mousedown', onMouseDown);
    window.addEventListener('mousemove', onMouseMove, { passive: false });
    window.addEventListener('mouseup', onMouseUp);
    container.addEventListener('click', onClickCapture, true);

    container._dragCleanup = () => {
      container.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
      container.removeEventListener('click', onClickCapture, true);
    };
  };

  if (!window._bracketResizeBound) {
    window._bracketResizeBound = true;
    window.addEventListener('resize', () => {
      if (bracketFitScreen && currentViewMode === 'tree') {
        if (typeof window.autoFitBracketToScreen === 'function') {
          window.autoFitBracketToScreen();
        }
      }
    });
  }

  window.goToCategoryManager = (catId) => {
    window.switchTab('categorias');
    if (window.selectCategoryTab) {
      window.selectCategoryTab(catId);
    }
  };

  window.clearAllResults = () => {
    if (confirm('Tem certeza que deseja apagar TODOS os resultados da categoria ' + currentCategory + '? A 1ª fase será mantida, mas os placares e o avanço nas chaves serão reiniciados.')) {
      const res = store.clearCategoryResults(currentCategory);
      if (res.success) {
        toast.show({ title: 'Resultados Limpos', message: res.message, type: 'success' });
        renderBracket();
      }
    }
  };

  window.handleOpenConfigureFirstRound = () => {
    if (window.openConfigureFirstRoundModal) {
      window.openConfigureFirstRoundModal(currentCategory);
    }
  };

  window.handleRemoveAllByesBracket = () => {
    if (confirm(`Deseja remover todos os confrontos de BYE da categoria ${currentCategory} e liberar a chave para organização manual?`)) {
      store.removeAllByes(currentCategory);
      toast.show({ title: 'BYEs Removidos', message: 'Confrontos de BYE removidos com sucesso.', type: 'success' });
      renderBracket();
    }
  };

  window.handleClearCurrentCategoryMatchups = () => {
    if (confirm(`Deseja limpar todos os confrontos da 1ª rodada da categoria ${currentCategory} para montagem 100% manual?`)) {
      store.clearCategoryMatchups(currentCategory);
      toast.show({ title: 'Confrontos Limpos', message: 'Confrontos da categoria liberados para montagem manual.', type: 'info' });
      renderBracket();
    }
  };

  window.handleClearPostFirstRoundMatchups = () => {
    if (confirm(`Deseja limpar todos os confrontos após a 1ª Fase (Oitavas, Quartas, Semis, Finais e Chaves Reversas) da categoria ${currentCategory} para montagem 100% manual? A 1ª Fase será preservada.`)) {
      const res = store.clearPostFirstRoundMatchups(currentCategory);
      if (res && res.success) {
        toast.show({ title: 'Pós-1ª Fase Limpa', message: 'Confrontos após a 1ª Fase liberados para preenchimento manual.', type: 'success' });
        renderBracket();
      }
    }
  };
}

export function getBracketSubtabHeaderInfo(subtab) {
  if (subtab === 'principal') {
    return {
      title: '1º a 4º',
      tag: 'Chave Principal',
      badge: '🏆',
      desc: 'Confrontos da Chave Principal — Disputa pelo Título de Campeão Brasileiro CBT e Pódio (Ouro, Prata e Bronze)'
    };
  } else if (subtab === 'reversa_5_8') {
    return {
      title: 'Perdedor P3',
      tag: 'Chave Reversa 5º–8º Lugar',
      badge: '🔄',
      desc: 'Confrontos dos Perdedores da 3ª Rodada da Chave Principal / Quartas de Final (P3) — Disputas de 5º/6º e 7º/8º Lugar'
    };
  } else if (subtab === 'reversa_9_16') {
    return {
      title: 'Perdedor P2',
      tag: 'Chave Reversa 9º–16º Lugar',
      badge: '🔄',
      desc: 'Confrontos dos Perdedores da 2ª Rodada da Chave Principal / Oitavas de Final (P2) — Quartas de 9º-16º, semifinais e finais de 9º e 11º Lugar. Os perdedores das quartas seguem para a aba 13º–16º'
    };
  } else if (subtab === 'reversa_13_16') {
    return {
      title: 'Perdedores 9º–16º',
      tag: 'Chave Reversa 13º–16º Lugar',
      badge: '🔄',
      desc: 'Perdedores das Quartas 9º–16º — Semifinais (R9_1×R9_2 e R9_3×R9_4, espelho da árvore) e disputas de 13º/14º e 15º/16º Lugar'
    };
  } else if (subtab === 'reversa_17_24' || subtab === 'reversa_17_27') {
    return {
      title: 'Perdedor P1',
      tag: 'Chave Reversa 17º–24º Lugar',
      badge: '🔄',
      desc: 'Confrontos dos Perdedores da 1ª Rodada da Chave Principal / 1ª Fase (P1) — Disputas de 17º ao 24º Lugar (17º-20º e 21º-24º)'
    };
  } else if (subtab === 'reversa_25_27') {
    return {
      title: '25º a 27º',
      tag: 'Chave Reversa 25º–27º Lugar',
      badge: '🔄',
      desc: 'Confrontos dos Perdedores da 1ª Rodada da Chave Principal / 1ª Fase (P1) — Disputa pelas posições de 25º a 27º Lugar'
    };
  }
  return {
    title: '1º a 4º',
    tag: 'Chave Principal',
    badge: '🏆',
    desc: 'Confrontos do Torneio'
  };
}

export function renderBracket() {
  const container = document.getElementById('view-chaveamento');
  if (!container) return;

  const categories = store.getActiveCategories();
  const allCategoryGames = store.getGames(currentCategory);
  const currentCatObj = categories.find(c => c.id === currentCategory) || categories[0];
  const participatingFeds = store.getCategoryParticipatingFeds(currentCategory);
  const pointsTable = store.getPointsTable();
  const catByes = store.getCategoryByes(currentCategory);
  const catSeeds = store.getCategorySeeds(currentCategory);
  const placements = calculateCategoryPlacements(allCategoryGames, pointsTable, participatingFeds, catByes, catSeeds);

  const totalPart = participatingFeds.length;
  const activeByesCount = allCategoryGames.filter(g => g.is_bye).length;
  const realMatches = allCategoryGames.filter(g => (g.fase === '1ª Fase' || /^C([1-9]|1[0-6])$/.test(g.code || '')) && g.lado_a && g.lado_b).length;

  // Filtra jogos de acordo com a sub-aba selecionada
  let filteredGames = [];
  if (currentSubtab === 'principal') {
    filteredGames = allCategoryGames.filter(g => g.bracket === 'principal');
    // Garante que os confrontos da Chave Principal estejam na ordem correta de fases:
    // 1ª Fase (C1-C16) -> Oitavas (C17-C24) -> Quartas (C25-C28) -> Semifinais (C29-C30) -> Finais (C31 Grande Final, C32 3º Lugar)
    filteredGames.sort((a, b) => {
      const numA = parseInt((a.code || '').replace(/\D/g, ''), 10) || 0;
      const numB = parseInt((b.code || '').replace(/\D/g, ''), 10) || 0;
      return numA - numB;
    });
  } else if (currentSubtab === 'reversa_5_8') {
    filteredGames = allCategoryGames.filter(g => g.bracket === 'reversa_5_8');
  } else if (currentSubtab === 'reversa_9_16') {
    filteredGames = allCategoryGames.filter(g => ['reversa_9_16', 'reversa_9_12'].includes(g.bracket));
  } else if (currentSubtab === 'reversa_13_16') {
    filteredGames = allCategoryGames.filter(g => g.bracket === 'reversa_13_16');
  } else if (currentSubtab === 'reversa_17_24' || currentSubtab === 'reversa_17_27') {
    filteredGames = allCategoryGames.filter(g => 
      ['reversa_17_24', 'reversa_17_27', 'reversa_17_20', 'reversa_21_24'].includes(g.bracket) &&
      !(g.code && g.code.startsWith('R25_'))
    );
  } else if (currentSubtab === 'reversa_25_27') {
    filteredGames = allCategoryGames.filter(g => 
      g.bracket === 'reversa_25_27' || (g.code && g.code.startsWith('R25_'))
    );
  }

  const isAdmin = Boolean(window.auth && typeof window.auth.isAdmin === 'function' && window.auth.isAdmin());

  const isViewVisible = container.classList.contains('active');
  const viewKey = `${currentCategory}|${currentSubtab}|${currentViewMode}|${bracketFitScreen}`;
  const isSameView = isViewVisible && lastRenderedViewKey === viewKey;
  lastRenderedViewKey = viewKey;

  const prevWinX = isSameView ? (window.scrollX || window.pageXOffset || 0) : 0;
  const prevWinY = isSameView ? (window.scrollY || window.pageYOffset || 0) : 0;

  const prevTree = isSameView ? document.getElementById('bracketTreeContainer') : null;
  const prevTreeScrollLeft = prevTree ? prevTree.scrollLeft : 0;
  const prevTreeScrollTop = prevTree ? prevTree.scrollTop : 0;

  const prevTable = isSameView ? container.querySelector('.bracket-table-wrapper') : null;
  const prevTableScrollLeft = prevTable ? prevTable.scrollLeft : 0;
  const prevTableScrollTop = prevTable ? prevTable.scrollTop : 0;

  // Preserva foco no campo de placar ou botão que o usuário acabou de clicar/tabear
  let focusToRestore = isSameView ? pendingFocusTarget : null;
  pendingFocusTarget = null;
  const activeEl = isSameView ? document.activeElement : null;
  if (!focusToRestore && activeEl && container.contains(activeEl)) {
    if (activeEl.dataset && activeEl.dataset.scoreCode && activeEl.dataset.scoreSlot) {
      focusToRestore = {
        code: activeEl.dataset.scoreCode,
        cat: activeEl.dataset.scoreCat || currentCategory,
        slot: activeEl.dataset.scoreSlot
      };
    } else if (activeEl.id) {
      focusToRestore = { id: activeEl.id };
    }
  }

  // Âncora visual do card que recebeu a digitação para mantê-lo exatamente no mesmo ponto da tela
  const anchorCode = isSameView
    ? (focusToRestore?.code || lastInteractionMatchCode || activeEl?.closest?.('[data-match-code]')?.dataset?.matchCode || null)
    : null;
  lastInteractionMatchCode = null;
  let anchorRectBefore = null;
  if (anchorCode) {
    const anchorEl = container.querySelector(`.qatar-match-card[data-match-code="${anchorCode}"]`);
    if (anchorEl) {
      anchorRectBefore = anchorEl.getBoundingClientRect();
    }
  }

  if (isSameView && container.offsetHeight > 0) {
    container.style.minHeight = `${container.offsetHeight}px`;
  }

  container.innerHTML = `
    <!-- BARRA DE CONTROLE SUPERIOR -->
    <div class="bracket-controls-bar">
      <div class="bracket-controls-left">
        <label style="font-weight: 700; font-size: 0.9rem; color: var(--accent-dark-blue);">Categoria:</label>
        <select class="form-select" style="width: auto; font-weight: 700;" onchange="window.switchBracketCategory(this.value)">
          ${categories.map(cat => `
            <option value="${cat.id}" ${cat.id === currentCategory ? 'selected' : ''}>${cat.nome}</option>
          `).join('')}
        </select>
        <span class="bracket-category-badge">
          🎾 ${currentCatObj?.formato || 'Melhor de 3 (F, M, DX)'}
        </span>
      </div>

      <div class="bracket-controls-right" style="display: flex; align-items: center; gap: 0.5rem; flex-wrap: wrap;">
        <span style="font-size: 0.75rem; color: #a5f3fc; font-weight: 700; background: rgba(2, 128, 144, 0.25); border: 1px solid rgba(2, 128, 144, 0.45); padding: 0.35rem 0.65rem; border-radius: 4px; display: inline-flex; align-items: center; gap: 0.35rem;" title="Clique e arraste com o mouse em qualquer parte da chave para navegar livremente em qualquer direção (horizontal e vertical)">
          🖐️ Clique e arraste para qualquer direção
        </span>
        ${isAdmin ? `
          <button class="btn btn-outline btn-sm" style="color: #ea580c; border-color: #fdba74; background: #fff7ed; font-weight: 700; height: 32px;" onclick="window.handleClearCurrentCategoryMatchups()" title="Limpa todos os confrontos desta categoria para montagem manual">
            🧹 Limpar Confrontos
          </button>
          <button class="btn btn-outline btn-sm" style="color: #0284c7; border-color: #7dd3fc; background: #f0f9ff; font-weight: 700; height: 32px;" onclick="window.handleClearPostFirstRoundMatchups()" title="Limpa apenas os confrontos após a 1ª Fase (mantém C1..C16) para preenchimento manual">
            🧹 Limpar Pós-1ª Fase
          </button>
          <button class="btn btn-outline btn-sm" style="color: #dc2626; border-color: #fca5a5; background: #fef2f2; font-weight: 700; height: 32px;" onclick="window.clearAllResults()" title="Limpa os placares mantendo a 1ª fase">
            🗑️ Limpar Resultados
          </button>
        ` : ''}
        <!-- BOTÃO TUDO EM 1 TELA (ENQUADRAMENTO TOTAL) -->
        <button class="btn btn-sm ${bracketFitScreen ? 'btn-primary' : 'btn-outline'}" 
                style="height: 32px; font-weight: 800; display: inline-flex; align-items: center; gap: 0.35rem; font-size: 0.8rem; box-shadow: ${bracketFitScreen ? '0 2px 6px rgba(2, 128, 144, 0.3)' : 'none'};" 
                onclick="window.toggleBracketFitScreen()" 
                title="${bracketFitScreen ? 'Modo Tela Única ativado (sem rolagem horizontal). Clique para modo expandido.' : 'Ativar modo Tudo em 1 Tela'}">
          ${bracketFitScreen ? '🖥️ Tudo em 1 Tela' : '↔️ Modo Expandido'}
        </button>

        <!-- SELETOR DE MODO (ÁRVORE / TABELA) -->
        <div class="view-mode-toggle">
          <button class="view-mode-btn ${currentViewMode === 'tree' ? 'active' : ''}" onclick="window.switchBracketViewMode('tree')">
            🌳 Árvore
          </button>
          <button class="view-mode-btn ${currentViewMode === 'table' ? 'active' : ''}" onclick="window.switchBracketViewMode('table')">
            📋 Tabela
          </button>
        </div>
      </div>
    </div>

    <!-- BANNER INFORMATIVO: IMPACTO DA QUANTIDADE DE ESTADOS PARTICIPANTES E BYES -->
    <div style="background: rgba(15, 28, 48, 0.92); border: 1px solid rgba(16, 185, 129, 0.45); backdrop-filter: blur(10px); border-radius: var(--radius-md); padding: 0.85rem 1.25rem; margin-bottom: 1.25rem; display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 0.75rem; box-shadow: 0 4px 16px rgba(0,0,0,0.3);">
      <div style="display: flex; align-items: center; gap: 0.75rem; flex-wrap: wrap;">
        <span style="font-weight: 800; color: #ffb703; font-size: 0.95rem;">
          📊 Categoria ${currentCatObj?.nome}:
        </span>
        <span style="background: rgba(255, 255, 255, 0.12); padding: 0.25rem 0.65rem; border-radius: var(--radius-xs); border: 1px solid rgba(255, 255, 255, 0.2); font-size: 0.85rem; font-weight: 700; color: #ffffff;">
          🏛️ ${totalPart} estados participantes
        </span>
        <span style="background: rgba(16, 185, 129, 0.2); padding: 0.25rem 0.65rem; border-radius: var(--radius-xs); border: 1px solid rgba(16, 185, 129, 0.4); font-size: 0.85rem; font-weight: 700; color: #34d399;">
          ${activeByesCount > 0 ? `⏩ ${activeByesCount} BYE(s) ativos` : '🖐️ Organização 100% Manual (Livre de BYEs)'}
        </span>
        <span style="background: rgba(56, 189, 248, 0.2); padding: 0.25rem 0.65rem; border-radius: var(--radius-xs); border: 1px solid rgba(56, 189, 248, 0.4); font-size: 0.85rem; font-weight: 700; color: #38bdf8;">
          ⚔️ ${realMatches} confrontos definidos na 1ª fase
        </span>
      </div>

      <div style="display: flex; gap: 0.5rem; flex-wrap: wrap;">
        ${isAdmin ? `
          <button class="btn btn-sm" style="background: #028090; color: #ffffff; border: none; font-weight: 700; padding: 0.4rem 0.8rem;" onclick="window.handleOpenConfigureFirstRound()">
            ✏️ Definir Confrontos Manualmente
          </button>
          <button class="btn btn-sm" style="background: #dc2626; color: #ffffff; border: none; font-weight: 700; padding: 0.4rem 0.8rem;" onclick="window.handleRemoveAllByesBracket()">
            🚫 Remover BYEs
          </button>
          ${currentCategory === 'prof' ? `<button class="btn btn-sm" style="background: #16a34a; color: #ffffff; border: none; font-weight: 700; padding: 0.4rem 0.8rem;" onclick="window.handleLoadProRealResults()">
            📥 Carregar chave real (PRO)
          </button>` : ''}
        ` : ''}
        <button class="btn btn-outline btn-sm" style="color: #ffffff; border-color: rgba(255,255,255,0.35); background: rgba(255,255,255,0.08);" onclick="window.goToCategoryManager('${currentCategory}')">
          ${isAdmin ? '🏷️ Gerenciar Estados Participantes' : '🏷️ Ver Estados Participantes'}
        </button>
      </div>
    </div>

    <!-- SUB-ABAS DE CHAVES COM OS TÍTULOS 1º A 4º, PERDEDOR P3, PERDEDOR P2, PERDEDOR P1 -->
    <div class="bracket-subtabs">
      <button class="bracket-subtab-btn ${currentSubtab === 'principal' ? 'active' : ''}" onclick="window.switchBracketSubtab('principal')">
        🏆 1º a 4º (Chave Principal)
      </button>
      <button class="bracket-subtab-btn ${currentSubtab === 'reversa_5_8' ? 'active' : ''}" onclick="window.switchBracketSubtab('reversa_5_8')">
        🔄 Perdedores das Quartas (5º–8º)
      </button>
      <button class="bracket-subtab-btn ${currentSubtab === 'reversa_9_16' ? 'active' : ''}" onclick="window.switchBracketSubtab('reversa_9_16')">
        🔄 Perdedores das Oitavas (9º–16º)
      </button>
      <button class="bracket-subtab-btn ${currentSubtab === 'reversa_13_16' ? 'active' : ''}" onclick="window.switchBracketSubtab('reversa_13_16')">
        🔄 Perdedores das Quartas 9º–16º (13º–16º)
      </button>
      <button class="bracket-subtab-btn ${(currentSubtab === 'reversa_17_24' || currentSubtab === 'reversa_17_27') ? 'active' : ''}" onclick="window.switchBracketSubtab('reversa_17_24')">
        🔄 Perdedores da 1ª Fase (17º–24º)
      </button>
      <button class="bracket-subtab-btn ${currentSubtab === 'reversa_25_27' ? 'active' : ''}" onclick="window.switchBracketSubtab('reversa_25_27')">
        🔄 Perdedores 17º–24º → 25º–27º
      </button>
    </div>

    <!-- TÍTULO OFICIAL EM CIMA DOS CONFRONTOS -->
    <div class="bracket-bracket-title-banner" style="background: linear-gradient(135deg, #091b2c 0%, #004b57 100%); color: white; padding: 0.95rem 1.25rem; border-radius: var(--radius-md); margin-bottom: 1.25rem; display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 0.75rem; box-shadow: 0 4px 14px rgba(0,0,0,0.18); border-left: 6px solid #ffb703;">
      <div style="display: flex; align-items: center; gap: 0.85rem;">
        <span style="font-size: 1.8rem; background: rgba(255,255,255,0.12); width: 48px; height: 48px; border-radius: 8px; display: inline-flex; align-items: center; justify-content: center; box-shadow: inset 0 1px 2px rgba(255,255,255,0.2);">
          ${getBracketSubtabHeaderInfo(currentSubtab).badge}
        </span>
        <div>
          <div style="display: flex; align-items: center; gap: 0.6rem; flex-wrap: wrap;">
            <h2 style="font-size: 1.55rem; font-weight: 900; margin: 0; color: #ffffff; letter-spacing: -0.02em; font-family: var(--font-display); line-height: 1.15;">
              ${getBracketSubtabHeaderInfo(currentSubtab).title}
            </h2>
            <span style="background: rgba(255, 183, 3, 0.25); color: #ffb703; font-weight: 800; font-size: 0.78rem; padding: 0.2rem 0.6rem; border-radius: 4px; text-transform: uppercase; letter-spacing: 0.03em; border: 1px solid rgba(255, 183, 3, 0.4);">
              ${getBracketSubtabHeaderInfo(currentSubtab).tag}
            </span>
          </div>
          <p style="margin: 0.25rem 0 0 0; font-size: 0.85rem; color: rgba(255,255,255,0.85); font-weight: 500;">
            ${getBracketSubtabHeaderInfo(currentSubtab).desc}
          </p>
        </div>
      </div>

      <div style="font-size: 0.82rem; background: rgba(255,255,255,0.1); padding: 0.4rem 0.85rem; border-radius: var(--radius-sm); color: #e2e8f0; font-weight: 700; border: 1px solid rgba(255,255,255,0.15);">
        ⚔️ ${filteredGames.length} ${filteredGames.length === 1 ? 'confronto' : 'confrontos'}
      </div>
    </div>

    <!-- VISUALIZAÇÃO PRINCIPAL -->
    ${currentViewMode === 'tree' ? renderTreeBracket(filteredGames, currentSubtab) : renderTableBracket(filteredGames)}

    <!-- RODAPÉ: CLASSIFICAÇÃO E PONTUAÇÃO PROGRESSIVA DA CATEGORIA -->
    <div class="category-standings-card">
      <div class="card-header">
        <div>
          <h3 class="card-title">
            🎖️ Pontuação Progressiva da Categoria — ${currentCatObj?.nome}
          </h3>
          <p class="card-subtitle">
            Conforme os estados avançam de fase, acumulam pontos imediatos para o ranking da categoria e para o Ranking Geral
          </p>
        </div>
      </div>

      ${placements.length === 0 ? `
        <p style="color: var(--text-muted); font-size: 0.9rem; text-align: center; padding: 1.5rem 0;">
          Nenhum estado registrado nesta categoria.
        </p>
      ` : `
        <div style="display: grid; grid-template-columns: repeat(auto-fill, minmax(280px, 1fr)); gap: 1rem;">
          ${placements.map(p => {
            const fedId = (p.id || p.equipe_id || p.uf || '').toLowerCase();
            return `
              <div style="display: flex; align-items: center; justify-content: space-between; padding: 0.75rem 1rem; border-radius: var(--radius-md); border: 1px solid var(--border-light); background: var(--bg-subtle);">
                <div style="display: flex; align-items: center; gap: 0.75rem;">
                  <span class="standings-badge-pos ${(p.posicao || p.colocacao) <= 3 ? 'pos-' + (p.posicao || p.colocacao) : 'pos-other'}">
                    ${p.posicao || p.colocacao}º
                  </span>
                  <img src="assets/federations/${fedId}.jpg" alt="${p.uf || ''}" onerror="if (!this.dataset.triedPng) { this.dataset.triedPng = '1'; this.src='assets/federations/${fedId}.png'; } else if (!this.dataset.triedSvg) { this.dataset.triedSvg = '1'; this.src='assets/federations/${fedId}.svg'; } else { this.onerror=null; this.src='assets/logo.jpg'; }" style="width: 36px; height: 30px; border-radius: 3px; object-fit: contain; box-shadow: 0 1px 3px rgba(0,0,0,0.2); border: 1px solid rgba(0,0,0,0.1); background: #ffffff; padding: 1px;">
                  <div>
                    <strong style="color: var(--accent-dark-blue); font-size: 0.95rem;">${p.nome} (${p.uf})</strong>
                    <div style="font-size: 0.72rem; color: #047857; font-weight: 600;">${p.faseAtual || p.nome}</div>
                  </div>
                </div>
                <div style="text-align: right;">
                  <strong style="font-size: 1.2rem; color: var(--primary);">${p.pontos}</strong>
                  <span style="font-size: 0.75rem; color: var(--text-muted);">pts</span>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      `}
    </div>
  `;

  if (currentViewMode === 'tree') {
    if (typeof window.initBracketDragScroll === 'function') {
      window.initBracketDragScroll();
    }
    if (bracketFitScreen && typeof window.autoFitBracketToScreen === 'function') {
      window.autoFitBracketToScreen();
    }
  }

  container.style.minHeight = '';

  if (isSameView) {
    const newTree = document.getElementById('bracketTreeContainer');
    if (newTree) {
      newTree.scrollLeft = prevTreeScrollLeft;
      newTree.scrollTop = prevTreeScrollTop;
    }
    const newTable = container.querySelector('.bracket-table-wrapper');
    if (newTable) {
      newTable.scrollLeft = prevTableScrollLeft;
      newTable.scrollTop = prevTableScrollTop;
    }
    window.scrollTo({ top: prevWinY, left: prevWinX, behavior: 'instant' });

    if (anchorCode && anchorRectBefore) {
      const newAnchorEl = container.querySelector(`.qatar-match-card[data-match-code="${anchorCode}"]`);
      if (newAnchorEl) {
        const rectAfter = newAnchorEl.getBoundingClientRect();
        const deltaY = rectAfter.top - anchorRectBefore.top;
        const deltaX = rectAfter.left - anchorRectBefore.left;

        if (Math.abs(deltaX) > 1 && newTree && newTree.scrollWidth > newTree.clientWidth) {
          newTree.scrollLeft += deltaX;
        }
        if (Math.abs(deltaY) > 1) {
          if (newTree && newTree.scrollHeight > newTree.clientHeight) {
            const beforeTop = newTree.scrollTop;
            newTree.scrollTop += deltaY;
            const remainingY = deltaY - (newTree.scrollTop - beforeTop);
            if (Math.abs(remainingY) > 1) {
              window.scrollBy({ top: remainingY, left: 0, behavior: 'instant' });
            }
          } else {
            window.scrollBy({ top: deltaY, left: 0, behavior: 'instant' });
          }
        }
      }
    }

    if (focusToRestore) {
      let targetFocusEl = null;
      if (focusToRestore.code && focusToRestore.slot) {
        targetFocusEl = container.querySelector(
          `input.qatar-team-score-input[data-score-code="${focusToRestore.code}"][data-score-slot="${focusToRestore.slot}"]`
        );
      } else if (focusToRestore.id) {
        targetFocusEl = document.getElementById(focusToRestore.id);
      }
      if (targetFocusEl) {
        try {
          targetFocusEl.focus({ preventScroll: true });
        } catch (_) {
          targetFocusEl.focus();
        }
      }
    }
  } else if (currentViewMode === 'tree') {
    setTimeout(() => {
      if (typeof window.initBracketDragScroll === 'function') {
        window.initBracketDragScroll();
      }
      if (bracketFitScreen && typeof window.autoFitBracketToScreen === 'function') {
        window.autoFitBracketToScreen();
      }
    }, 50);
  }
}

// Mapeamento de posições em disputa para os cabeçalhos das colunas
function getColumnDisputeBadge(faseName) {
  if (!faseName) return null;
  // 1ª Fase, Oitavas e Quartas não possuem badge de disputa de posições no topo da coluna
  if (/1[ªa]\s*fase/i.test(faseName) || /oitavas/i.test(faseName) || /quartas/i.test(faseName)) {
    return null;
  }
  if (faseName === 'Semifinais' || faseName === 'Semifinal') {
    return '⚔️ Valendo 1º ao 4º Lugar';
  }
  if (faseName === 'Finais') {
    return '🏆 Disputa de 1º a 4º (Ouro, Prata e Bronze)';
  }
  if (faseName.includes('5º-8º')) {
    if (/semi/i.test(faseName)) return '⚔️ Valendo 5º ao 8º Lugar';
    if (/final/i.test(faseName)) return '🎯 Disputas de 5º/6º e 7º/8º Lugar';
  }
  if (faseName.includes('9º-16º')) {
    if (/semi/i.test(faseName)) return '⚔️ Valendo 9º ao 12º Lugar (1 jogo por quadrante)';
    if (/final/i.test(faseName)) return '🎯 Disputas: 9º e 11º Lugar';
  }
  if (faseName.includes('13º-16º')) {
    if (/semi/i.test(faseName)) return '⚔️ Valendo 13º ao 16º Lugar (1 jogo por quadrante)';
    if (/final/i.test(faseName)) return '🎯 Disputas: 13º e 15º Lugar';
  }
  if (faseName.includes('21º-24º') && /semi/i.test(faseName)) return '⚔️ Valendo 21º ao 24º Lugar (1 jogo por quadrante)';
  if (faseName.includes('17º') || faseName.includes('24º')) {
    if (/semi/i.test(faseName)) return '⚔️ Valendo 17º ao 20º Lugar (1 jogo por quadrante)';
    if (/final/i.test(faseName)) return '🎯 Disputas: 17º, 19º, 21º e 23º Lugar';
  }
  if (faseName.includes('25º') || faseName.includes('27º')) {
    if (/semi/i.test(faseName)) return '⚔️ Valendo 25º ao 27º Lugar';
    if (/final/i.test(faseName)) return '🎯 Disputa de 25º e 26º Lugar';
  }
  return null;
}

// Mapeamento detalhado das posições em disputa para cada confronto de Semifinal e Final
export function getMatchDisputeInfo(game) {
  if (!game) return null;
  const code = game.code || '';
  const fase = game.fase || '';
  const desc = game.descricao || '';

  // 1ª Fase, Oitavas de Final e Quartas de Final NUNCA recebem destaque de semifinal ou final (devem voltar às cores e estilo padrão da 1ª fase)
  const isExcludedPhase = 
    /1[ªa]\s*fase/i.test(fase) ||
    /oitavas/i.test(fase) || /oitavas/i.test(desc) ||
    /quartas/i.test(fase) || /quartas/i.test(desc) ||
    /^C(1[0-6]|[1-9])$/.test(code) || // C1 a C16 (1ª Fase)
    /^C(1[7-9]|2[0-4])$/.test(code) || // C17 a C24 (Oitavas de Final)
    /^C(2[5-8])$/.test(code) || // C25 a C28 (Quartas de Final)
    /^R9_[1-4]$/.test(code) || // R9_1 a R9_4 (Quartas 9º-16º)
    /^R17_Q[1-4]$/.test(code) || // R17_Q1 a R17_Q4 (Quartas 17º-24º)
    /^R25_Q[1-4]$/.test(code); // R25_Q1 a R25_Q4 (Quartas 25º-27º)

  if (isExcludedPhase) {
    return null;
  }

  // 1. CHAVE PRINCIPAL (1º ao 4º Lugar)
  if (code === 'C31' || /grande final/i.test(fase) || /grande final/i.test(desc)) {
    return {
      type: 'final-gold',
      bannerClass: 'banner-final-gold',
      badge: '🏆 GRANDE FINAL',
      posDisputa: 'Disputa de 1º e 2º Lugar',
      posSubtitle: 'Decisão do Título Brasileiro CBT',
      posLabel: '🥇 Venc: Campeão Brasileiro CBT | 🥈 Perd: Vice-Campeão',
      isSemi: false,
      isFinal: true
    };
  }

  if (code === 'C32' || /disputa 3[º°]/i.test(fase) || /disputa 3[º°]/i.test(desc)) {
    return {
      type: 'final-bronze',
      bannerClass: 'banner-final-bronze',
      badge: '🥉 MEDALHA DE BRONZE',
      posDisputa: 'Disputa de 3º e 4º Lugar',
      posSubtitle: 'Pódio do Torneio',
      posLabel: '🥉 Venc: 3º Lugar (Bronze) | Perd: 4º Lugar',
      isSemi: false,
      isFinal: true
    };
  }

  if (code === 'C29' || code === 'C30' || (fase === 'Semifinais' && game.bracket === 'principal') || (fase === 'Semifinal' && game.bracket === 'principal')) {
    return {
      type: 'semi',
      bannerClass: 'banner-semi',
      badge: '⚔️ SEMIFINAL',
      posDisputa: 'Valendo 1º ao 4º Lugar',
      posSubtitle: 'Vaga na Grande Final e Pódio',
      posLabel: 'Venc: Avança para Grande Final (1º/2º) | Perd: Disputa 3º/4º',
      isSemi: true,
      isFinal: false
    };
  }

  // 2. CHAVE REVERSA 5º–8º LUGAR
  if (code === 'R5_FINAL' || (/disputa 5[º°]/i.test(desc))) {
    return {
      type: 'final-placement',
      bannerClass: 'banner-placement-final',
      badge: '🏅 FINAL 5º LUGAR',
      posDisputa: 'Disputa de 5º e 6º Lugar',
      posSubtitle: 'Classificação Geral CBT',
      posLabel: 'Venc: 5º Lugar CBT | Perd: 6º Lugar CBT',
      isSemi: false,
      isFinal: true
    };
  }

  if (code === 'R5_7LUGAR' || (/disputa 7[º°]/i.test(desc))) {
    return {
      type: 'final-placement',
      bannerClass: 'banner-placement-final',
      badge: '🏅 FINAL 7º LUGAR',
      posDisputa: 'Disputa de 7º e 8º Lugar',
      posSubtitle: 'Classificação Geral CBT',
      posLabel: 'Venc: 7º Lugar CBT | Perd: 8º Lugar CBT',
      isSemi: false,
      isFinal: true
    };
  }

  if (code === 'R5_1' || code === 'R5_2' || (fase.includes('5º-8º') && /semi/i.test(fase))) {
    return {
      type: 'semi',
      bannerClass: 'banner-semi',
      badge: '⚔️ SEMIFINAL (5º-8º)',
      posDisputa: 'Valendo 5º ao 8º Lugar',
      posSubtitle: 'Definição de Vaga 5º/6º ou 7º/8º',
      posLabel: 'Venc: Avança para Final 5º/6º | Perd: Disputa 7º/8º',
      isSemi: true,
      isFinal: false
    };
  }

  // 3. CHAVE REVERSA 9º–16º LUGAR
  if (code === 'R9_FINAL' || (/disputa 9[º°]/i.test(desc))) {
    return {
      type: 'final-placement',
      bannerClass: 'banner-placement-final',
      badge: '🏅 FINAL 9º LUGAR',
      posDisputa: 'Disputa de 9º e 10º Lugar',
      posSubtitle: 'Classificação Geral CBT',
      posLabel: 'Venc: 9º Lugar CBT | Perd: 10º Lugar CBT',
      isSemi: false,
      isFinal: true
    };
  }

  if (code === 'R9_11LUGAR' || (/disputa 11[º°]/i.test(desc))) {
    return {
      type: 'final-placement',
      bannerClass: 'banner-placement-final',
      badge: '🏅 FINAL 11º LUGAR',
      posDisputa: 'Disputa de 11º e 12º Lugar',
      posSubtitle: 'Classificação Geral CBT',
      posLabel: 'Venc: 11º Lugar CBT | Perd: 12º Lugar CBT',
      isSemi: false,
      isFinal: true
    };
  }

  if (code === 'R13_FINAL' || (/disputa 13[º°]/i.test(desc))) {
    return {
      type: 'final-placement',
      bannerClass: 'banner-placement-final',
      badge: '🏅 FINAL 13º LUGAR',
      posDisputa: 'Disputa de 13º e 14º Lugar',
      posSubtitle: 'Classificação Geral CBT',
      posLabel: 'Venc: 13º Lugar CBT | Perd: 14º Lugar CBT',
      isSemi: false,
      isFinal: true
    };
  }

  if (code === 'R13_15LUGAR' || (/disputa 15[º°]/i.test(desc))) {
    return {
      type: 'final-placement',
      bannerClass: 'banner-placement-final',
      badge: '🏅 FINAL 15º LUGAR',
      posDisputa: 'Disputa de 15º e 16º Lugar',
      posSubtitle: 'Classificação Geral CBT',
      posLabel: 'Venc: 15º Lugar CBT | Perd: 16º Lugar CBT',
      isSemi: false,
      isFinal: true
    };
  }

  if (code === 'R9_SEMI_1' || code === 'R9_SEMI_2' || (/9[º°].*12[º°]/i.test(desc) && /semi/i.test(desc))) {
    return {
      type: 'semi',
      bannerClass: 'banner-semi',
      badge: '⚔️ SEMIFINAL (9º-12º)',
      posDisputa: 'Valendo 9º ao 12º Lugar',
      posSubtitle: 'Definição de Vaga 9º/10º ou 11º/12º',
      posLabel: 'Venc: Avança para Final 9º/10º | Perd: Disputa 11º/12º',
      isSemi: true,
      isFinal: false
    };
  }

  if (code === 'R13_SEMI_1' || code === 'R13_SEMI_2' || (/13[º°].*16[º°]/i.test(desc) && /semi/i.test(desc))) {
    return {
      type: 'semi',
      bannerClass: 'banner-semi',
      badge: '⚔️ SEMIFINAL (13º-16º)',
      posDisputa: 'Valendo 13º ao 16º Lugar',
      posSubtitle: 'Definição de Vaga 13º/14º ou 15º/16º',
      posLabel: 'Venc: Avança para Final 13º/14º | Perd: Disputa 15º/16º',
      isSemi: true,
      isFinal: false
    };
  }

  // 4. CHAVE REVERSA 17º–24º LUGAR
  if (code === 'R17_FINAL' || (/disputa 17[º°]/i.test(desc))) {
    return {
      type: 'final-placement',
      bannerClass: 'banner-placement-final',
      badge: '🏅 FINAL 17º LUGAR',
      posDisputa: 'Disputa de 17º e 18º Lugar',
      posSubtitle: 'Classificação Geral CBT',
      posLabel: 'Venc: 17º Lugar CBT | Perd: 18º Lugar CBT',
      isSemi: false,
      isFinal: true
    };
  }

  if (code === 'R17_19LUGAR' || (/disputa 19[º°]/i.test(desc))) {
    return {
      type: 'final-placement',
      bannerClass: 'banner-placement-final',
      badge: '🏅 FINAL 19º LUGAR',
      posDisputa: 'Disputa de 19º e 20º Lugar',
      posSubtitle: 'Classificação Geral CBT',
      posLabel: 'Venc: 19º Lugar CBT | Perd: 20º Lugar CBT',
      isSemi: false,
      isFinal: true
    };
  }

  if (code === 'R21_FINAL' || (/disputa 21[º°]/i.test(desc))) {
    return {
      type: 'final-placement',
      bannerClass: 'banner-placement-final',
      badge: '🏅 FINAL 21º LUGAR',
      posDisputa: 'Disputa de 21º e 22º Lugar',
      posSubtitle: 'Classificação Geral CBT',
      posLabel: 'Venc: 21º Lugar CBT | Perd: 22º Lugar CBT',
      isSemi: false,
      isFinal: true
    };
  }

  if (code === 'R21_23LUGAR' || (/disputa 23[º°]/i.test(desc))) {
    return {
      type: 'final-placement',
      bannerClass: 'banner-placement-final',
      badge: '🏅 FINAL 23º LUGAR',
      posDisputa: 'Disputa de 23º e 24º Lugar',
      posSubtitle: 'Classificação Geral CBT',
      posLabel: 'Venc: 23º Lugar CBT | Perd: 24º Lugar CBT',
      isSemi: false,
      isFinal: true
    };
  }

  if (code === 'R17_SEMI_1' || code === 'R17_SEMI_2' || (/17[º°].*20[º°]/i.test(desc) && /semi/i.test(desc))) {
    return {
      type: 'semi',
      bannerClass: 'banner-semi',
      badge: '⚔️ SEMIFINAL (17º-20º)',
      posDisputa: 'Valendo 17º ao 20º Lugar',
      posSubtitle: 'Definição de Vaga 17º/18º ou 19º/20º',
      posLabel: 'Venc: Avança para Final 17º/18º | Perd: Disputa 19º/20º',
      isSemi: true,
      isFinal: false
    };
  }

  if (code === 'R21_SEMI_1' || code === 'R21_SEMI_2' || (/21[º°].*24[º°]/i.test(desc) && /semi/i.test(desc))) {
    return {
      type: 'semi',
      bannerClass: 'banner-semi',
      badge: '⚔️ SEMIFINAL (21º-24º)',
      posDisputa: 'Valendo 21º ao 24º Lugar',
      posSubtitle: 'Definição de Vaga 21º/22º ou 23º/24º',
      posLabel: 'Venc: Avança para Final 21º/22º | Perd: Disputa 23º/24º',
      isSemi: true,
      isFinal: false
    };
  }

  // 5. CHAVE REVERSA 25º–27º LUGAR
  if (code === 'R25_FINAL' || (/disputa 25[º°]/i.test(desc))) {
    return {
      type: 'final-placement',
      bannerClass: 'banner-placement-final',
      badge: '🏅 FINAL 25º LUGAR',
      posDisputa: 'Disputa de 25º e 26º Lugar',
      posSubtitle: 'Classificação Geral CBT',
      posLabel: 'Venc: 25º Lugar CBT | Perd: 26º Lugar CBT',
      isSemi: false,
      isFinal: true
    };
  }

  if (code === 'R25_SEMI_1' || code === 'R25_SEMI_2' || (/25[º°].*27[º°]/i.test(desc) && /semi/i.test(desc))) {
    return {
      type: 'semi',
      bannerClass: 'banner-semi',
      badge: '⚔️ SEMIFINAL (25º-27º)',
      posDisputa: 'Valendo 25º ao 27º Lugar',
      posSubtitle: 'Definição de Vaga 25º/26º ou 27º Lugar',
      posLabel: 'Venc: Avança para Final 25º/26º | Perd: Define 27º Lugar',
      isSemi: true,
      isFinal: false
    };
  }

  // Fallbacks genéricos para semifinais e finais
  if (/semifina/i.test(fase) || /semifina/i.test(desc) || code.includes('_SEMI')) {
    return {
      type: 'semi',
      bannerClass: 'banner-semi',
      badge: '⚔️ SEMIFINAL',
      posDisputa: 'Fase Semifinal',
      posSubtitle: 'Valendo Vaga na Decisão',
      posLabel: 'Vencedor avança para a Final da fase',
      isSemi: true,
      isFinal: false
    };
  }

  if ((/final/i.test(fase) && !/oitavas|quartas/i.test(fase)) || (/final/i.test(desc) && !/oitavas|quartas/i.test(desc)) || code.includes('FINAL') || code.includes('LUGAR')) {
    return {
      type: 'final-placement',
      bannerClass: 'banner-placement-final',
      badge: '🏅 FINAL',
      posDisputa: 'Fase Final',
      posSubtitle: 'Decisão de Colocação',
      posLabel: 'Definição das posições finais do torneio',
      isSemi: false,
      isFinal: true
    };
  }

  return null;
}

// Determina a qual quadrante o confronto pertence: 'left' (1º Quadrante), 'center' (Finais), 'right' (2º Quadrante)
function getMatchQuadrantCategory(game) {
  if (!game) return 'left';
  const code = game.code || '';
  if (code === 'C31' || code === 'C32') return 'center';
  if (code === 'R5_FINAL' || code === 'R5_7LUGAR') return 'center';
  if (code === 'R9_FINAL' || code === 'R9_11LUGAR' || code === 'R13_FINAL' || code === 'R13_15LUGAR') return 'center';
  if (code === 'R17_FINAL' || code === 'R17_19LUGAR' || code === 'R21_FINAL' || code === 'R21_23LUGAR') return 'center';
  if (code === 'R25_FINAL') return 'center';

  // Chave Principal (32 linhas)
  const m1 = code.match(/^C([1-9]|1[0-6])$/);
  if (m1) return parseInt(m1[1], 10) <= 8 ? 'left' : 'right';

  const m2 = code.match(/^C(1[7-9]|2[0-4])$/);
  if (m2) return parseInt(m2[1], 10) <= 20 ? 'left' : 'right';

  const m3 = code.match(/^C(2[5-8])$/);
  if (m3) return parseInt(m3[1], 10) <= 26 ? 'left' : 'right';

  if (code === 'C29') return 'left';
  if (code === 'C30') return 'right';

  // Chaves reversas
  if (code === 'R5_SEMI_1') return 'left';
  if (code === 'R5_SEMI_2') return 'right';

  if (code === 'R9_1' || code === 'R9_2' || code === 'R9_SEMI_1') return 'left';
  if (code === 'R9_3' || code === 'R9_4' || code === 'R9_SEMI_2') return 'right';

  if (code === 'R13_SEMI_1') return 'left';
  if (code === 'R13_SEMI_2') return 'right';

  if (code === 'R17_1' || code === 'R17_2' || code === 'R17_3' || code === 'R17_4' || code === 'R17_Q1' || code === 'R17_Q2' || code === 'R17_SEMI_1' || code === 'R21_SEMI_1') return 'left';
  if (code === 'R17_5' || code === 'R17_6' || code === 'R17_7' || code === 'R17_8' || code === 'R17_Q3' || code === 'R17_Q4' || code === 'R17_SEMI_2' || code === 'R21_SEMI_2') return 'right';

  if (code === 'R25_Q1' || code === 'R25_Q2' || code === 'R25_SEMI_1') return 'left';
  if (code === 'R25_Q3' || code === 'R25_Q4' || code === 'R25_SEMI_2') return 'right';

  return 'left';
}

// Renderizador da Árvore de Jogos em Dois Quadrantes (1º Quadrante Esquerda, Centro Finais, 2º Quadrante Direita)
function renderTreeBracket(games, subtab) {
  const tournament = store.getTournament() || {};

  // Separa os jogos nos dois quadrantes e no centro de finais
  const leftGames = [];
  const centerGames = [];
  const rightGames = [];

  games.forEach(g => {
    const quad = getMatchQuadrantCategory(g);
    if (quad === 'left') leftGames.push(g);
    else if (quad === 'center') centerGames.push(g);
    else rightGames.push(g);
  });

  // Função interna para agrupar e ordenar jogos por fase
  const groupPhases = (gameList) => {
    const phasesMap = new Map();
    gameList.forEach(g => {
      let faseKey = g.fase;
      if (/^C([1-9]|1[0-6])$/.test(g.code || '')) {
        faseKey = '1ª Fase';
      } else if (/^C(1[7-9]|2[0-4])$/.test(g.code || '')) {
        faseKey = 'Oitavas de Final';
      } else if (/^C(2[5-8])$/.test(g.code || '')) {
        faseKey = 'Quartas de Final';
      } else if (['Grande Final (1º e 2º)', 'Disputa 3º Lugar', 'Finais'].includes(g.fase) || g.code === 'C31' || g.code === 'C32') {
        faseKey = 'Finais';
      } else if (['Semifinal', 'Semifinais'].includes(g.fase) || g.code === 'C29' || g.code === 'C30') {
        faseKey = 'Semifinais';
      } else if (subtab === 'reversa_25_27' || (g.code && g.code.startsWith('R25_'))) {
        if (g.code.startsWith('R25_Q')) faseKey = 'Quartas de Final (25º-27º)';
        else if (g.code.startsWith('R25_SEMI')) faseKey = 'Semifinais (25º-27º)';
        else if (g.code === 'R25_FINAL') faseKey = 'Final (25º e 26º Lugar)';
      } else if (subtab === 'reversa_17_24' || subtab === 'reversa_17_27') {
        if (g.code.startsWith('R17_') && !g.code.includes('_Q') && !g.code.includes('_SEMI') && !g.code.includes('_FINAL') && !g.code.includes('_19')) {
          faseKey = '1ª Rodada (17º-24º)';
        } else if (g.code.startsWith('R17_Q')) {
          faseKey = 'Quartas de Final (17º-24º)';
        } else if (g.code.startsWith('R21_SEMI')) {
          faseKey = 'Semifinais (21º-24º)';
        } else if (g.code.includes('_SEMI')) {
          faseKey = 'Semifinais (17º-24º)';
        } else if (g.code.includes('_FINAL') || g.code.includes('_19LUGAR') || g.code.includes('_23LUGAR')) {
          faseKey = 'Finais (17º ao 24º)';
        }
      }

      if (!phasesMap.has(faseKey)) {
        phasesMap.set(faseKey, []);
      }
      phasesMap.get(faseKey).push(g);
    });

    // Ordenação interna das partidas por código
    phasesMap.forEach((pGames) => {
      pGames.sort((a, b) => {
        const numA = parseInt((a.code || '').replace(/\D/g, ''), 10) || 0;
        const numB = parseInt((b.code || '').replace(/\D/g, ''), 10) || 0;
        if (numA !== numB) return numA - numB;
        return (a.code || '').localeCompare(b.code || '');
      });
    });

    return phasesMap;
  };

  const leftPhases = groupPhases(leftGames);
  const centerPhases = groupPhases(centerGames);
  const rightPhases = groupPhases(rightGames);

  const PHASE_CHRONO_ORDER = [
    '1ª Fase',
    '1ª Rodada (17º-24º)',
    '1ª Rodada (17º-27º)',
    'Oitavas de Final',
    'Quartas de Final',
    'Quartas de Final (9º-16º)',
    'Quartas de Final (17º-24º)',
    'Quartas de Final (17º-27º)',
    'Quartas de Final (25º-27º)',
    'Semifinais',
    'Semifinal',
    'Semifinais (5º-8º)',
    'Semifinais (9º-16º)',
    'Semifinais (13º-16º)',
    'Semifinais (17º-24º)',
    'Semifinais (21º-24º)',
    'Semifinais (17º-27º)',
    'Semifinais (25º-27º)',
    'Finais',
    'Finais (5º-8º)',
    'Finais (9º-16º)',
    'Finais (13º-16º)',
    'Finais (17º ao 24º)',
    'Finais (17º-27º)',
    'Final (25º e 26º Lugar)'
  ];

  // 1º Quadrante (Esquerda): progride cronologicamente da esquerda para o centro
  const sortedLeftEntries = Array.from(leftPhases.entries()).sort(([a], [b]) => {
    const idxA = PHASE_CHRONO_ORDER.indexOf(a);
    const idxB = PHASE_CHRONO_ORDER.indexOf(b);
    if (idxA !== -1 && idxB !== -1) return idxA - idxB;
    return (idxA !== -1) ? -1 : 1;
  });

  // Centro (Finais): ordenação hierárquica (1º/2º, 3º/4º, ..., 17º, 19º, 21º, 23º)
  const CENTER_CODE_ORDER = [
    'C31', 'C32',
    'R5_FINAL', 'R5_7LUGAR',
    'R9_FINAL', 'R9_11LUGAR', 'R13_FINAL', 'R13_15LUGAR',
    'R17_FINAL', 'R17_19LUGAR', 'R21_FINAL', 'R21_23LUGAR',
    'R25_FINAL'
  ];
  const sortedCenterEntries = Array.from(centerPhases.entries());
  sortedCenterEntries.forEach(([, pGames]) => {
    pGames.sort((a, b) => {
      const idxA = CENTER_CODE_ORDER.indexOf(a.code);
      const idxB = CENTER_CODE_ORDER.indexOf(b.code);
      if (idxA !== -1 && idxB !== -1) return idxA - idxB;
      if (idxA !== -1) return -1;
      if (idxB !== -1) return 1;
      return (a.code || '').localeCompare(b.code || '');
    });
  });

  // 2º Quadrante (Direita): espelhado, da Semifinal para a 1ª Fase na extrema direita
  const sortedRightEntries = Array.from(rightPhases.entries()).sort(([a], [b]) => {
    const idxA = PHASE_CHRONO_ORDER.indexOf(a);
    const idxB = PHASE_CHRONO_ORDER.indexOf(b);
    if (idxA !== -1 && idxB !== -1) return idxB - idxA; // Inverso para convergir ao centro!
    return (idxB !== -1) ? -1 : 1;
  });

  const renderColumn = (faseName, phaseGames, quadrantType) => {
    const colDispute = getColumnDisputeBadge(faseName);
    const isLeft = quadrantType === 'left';
    const isCenter = quadrantType === 'center';
    const isRight = quadrantType === 'right';

    let quadrantBadge = '';
    let colBorder = '1px solid rgba(255, 255, 255, 0.12)';
    let headerBg = 'rgba(255, 255, 255, 0.05)';

    if (isLeft) {
      colBorder = '1.5px solid rgba(2, 128, 144, 0.55)';
      headerBg = 'linear-gradient(180deg, rgba(2, 128, 144, 0.35) 0%, rgba(2, 128, 144, 0.08) 100%)';
      quadrantBadge = `<span style="background: #028090; color: #ffffff; font-size: 0.65rem; font-weight: 800; padding: 2px 7px; border-radius: 4px; display: inline-block; margin-bottom: 4px; box-shadow: 0 1px 2px rgba(0,0,0,0.2);">1º QUADRANTE • ESQUERDA</span>`;
    } else if (isCenter) {
      colBorder = '2px solid #f59e0b';
      headerBg = 'linear-gradient(180deg, rgba(245, 158, 11, 0.35) 0%, rgba(245, 158, 11, 0.1) 100%)';
      quadrantBadge = `<span style="background: #d97706; color: #ffffff; font-size: 0.68rem; font-weight: 800; padding: 2px 8px; border-radius: 4px; display: inline-block; margin-bottom: 4px; box-shadow: 0 1px 3px rgba(0,0,0,0.25);">🏆 DECISÃO & PÓDIO CBT</span>`;
    } else if (isRight) {
      colBorder = '1.5px solid rgba(3, 105, 161, 0.55)';
      headerBg = 'linear-gradient(180deg, rgba(3, 105, 161, 0.35) 0%, rgba(3, 105, 161, 0.08) 100%)';
      quadrantBadge = `<span style="background: #0369a1; color: #ffffff; font-size: 0.65rem; font-weight: 800; padding: 2px 7px; border-radius: 4px; display: inline-block; margin-bottom: 4px; box-shadow: 0 1px 2px rgba(0,0,0,0.2);">2º QUADRANTE • DIREITA</span>`;
    }

    let justifyStyle = 'space-between';
    if (phaseGames.length === 1) {
      justifyStyle = 'center';
    } else if (phaseGames.length <= 4) {
      justifyStyle = 'space-around';
    }

    const centerTrophyBanner = isCenter ? `
      <div class="qatar-center-trophy-banner" style="${phaseGames.length >= 4 ? 'padding: 0.45rem 0.5rem; margin-bottom: 0.5rem;' : ''}">
        <div class="qatar-trophy-icon" style="${phaseGames.length >= 4 ? 'font-size: 2.3rem; margin-bottom: 0.15rem;' : ''}">🏆</div>
        <div class="qatar-trophy-title" style="${phaseGames.length >= 4 ? 'font-size: 0.82rem;' : ''}">
          Copa das Federações 2026
        </div>
        <div class="qatar-trophy-subtitle" style="${phaseGames.length >= 4 ? 'font-size: 0.62rem;' : ''}">
          Campeonato Brasileiro de Beach Tennis CBT
        </div>
        <div class="qatar-final-badge">
          ${subtab === 'principal' ? '★ GRANDE FINAL ★' : '★ DISPUTAS FINAIS ★'}
        </div>
      </div>
    ` : '';

    return `
      <div class="bracket-round-column ${isCenter ? 'is-center-finals' : (isLeft ? 'is-quadrant-left' : 'is-quadrant-right')}" style="border: ${colBorder}; border-radius: 10px; background: rgba(15, 23, 42, 0.6); padding: 0.5rem 0.35rem; display: flex; flex-direction: column;">
        <div class="round-header" style="background: ${headerBg}; padding: 0.35rem 0.45rem; border-radius: 6px; margin-bottom: 0.65rem; border-bottom: 1.5px solid rgba(255, 255, 255, 0.15); text-align: center;">
          ${quadrantBadge}
          <div class="round-title" style="font-size: 0.9rem; font-weight: 800; color: #ffffff; text-shadow: 0 1px 3px rgba(0,0,0,0.5);">${faseName}</div>
          ${colDispute ? `<div class="round-dispute-pill" style="margin-top: 2px;">${colDispute}</div>` : ''}
          <div class="round-subtitle" style="font-size: 0.68rem; color: #cbd5e1; font-weight: 600; margin-top: 2px;">${phaseGames.length} ${phaseGames.length === 1 ? 'confronto' : 'confrontos'}</div>
        </div>

        ${centerTrophyBanner}

        <div class="round-matches-list" style="display: flex; flex-direction: column; justify-content: ${justifyStyle}; gap: 0.55rem; flex: 1;">
          ${phaseGames.map(game => renderMatchCard(game, quadrantType)).join('')}
        </div>
      </div>
    `;
  };

  return `
    <div class="bracket-tree-container ${bracketFitScreen ? 'fit-to-screen' : ''}" id="bracketTreeContainer">
      <!-- BARRA DE IDENTIFICAÇÃO DOS DOIS QUADRANTES -->
      <div class="quadrants-header-bar" style="display: flex; align-items: stretch; justify-content: space-between; gap: ${bracketFitScreen ? '0.35rem' : '0.75rem'}; margin-bottom: ${bracketFitScreen ? '0.65rem' : '1.25rem'}; background: rgba(11, 40, 48, 0.85); border: 1.5px solid rgba(255, 255, 255, 0.15); border-radius: 8px; padding: ${bracketFitScreen ? '0.4rem 0.6rem' : '0.75rem 1rem'}; box-shadow: 0 4px 16px rgba(0,0,0,0.35); flex-wrap: ${bracketFitScreen ? 'nowrap' : 'wrap'};">
        <!-- 1º QUADRANTE (LADO ESQUERDO) -->
        <div style="flex: 1; ${bracketFitScreen ? 'min-width: 0;' : 'min-width: 280px;'} background: linear-gradient(135deg, rgba(2, 128, 144, 0.35) 0%, rgba(2, 128, 144, 0.12) 100%); border: 1.5px solid #028090; border-radius: 6px; padding: ${bracketFitScreen ? '0.35rem 0.5rem' : '0.6rem 0.85rem'}; display: flex; align-items: center; justify-content: space-between; box-shadow: 0 2px 6px rgba(0,0,0,0.2);">
          <div style="display: flex; align-items: center; gap: 0.4rem; min-width: 0;">
            <span style="font-size: ${bracketFitScreen ? '1.1rem' : '1.3rem'};">🏷️</span>
            <div style="min-width: 0;">
              <strong style="color: #ffffff; font-size: ${bracketFitScreen ? '0.8rem' : '0.9rem'}; text-transform: uppercase; letter-spacing: 0.04em; font-family: var(--font-display); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; display: block;">1º Quadrante (Esq)</strong>
              <div style="font-size: ${bracketFitScreen ? '0.62rem' : '0.72rem'}; color: #a5f3fc; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">Linhas 1-16 (C1-C8, Oitavas, Semi 1)</div>
            </div>
          </div>
          <span style="background: #028090; color: #ffffff; font-size: ${bracketFitScreen ? '0.6rem' : '0.7rem'}; font-weight: 800; padding: 2px 6px; border-radius: 4px; box-shadow: 0 1px 2px rgba(0,0,0,0.2); flex-shrink: 0;">Q1</span>
        </div>

        ${sortedCenterEntries.length > 0 ? `
          <!-- CENTRO (FINAIS & PÓDIO) -->
          <div style="flex: 0 0 auto; ${bracketFitScreen ? 'min-width: 0; padding: 0.35rem 0.65rem;' : 'min-width: 240px; padding: 0.6rem 1rem;'} background: linear-gradient(135deg, rgba(245, 158, 11, 0.35) 0%, rgba(217, 119, 6, 0.15) 100%); border: 1.5px solid #f59e0b; border-radius: 6px; display: flex; align-items: center; justify-content: center; gap: 0.45rem; box-shadow: 0 2px 8px rgba(245, 158, 11, 0.25);">
            <span style="font-size: ${bracketFitScreen ? '1.15rem' : '1.4rem'};">🏆</span>
            <div style="text-align: center; min-width: 0;">
              <strong style="color: #fef08a; font-size: ${bracketFitScreen ? '0.8rem' : '0.9rem'}; text-transform: uppercase; letter-spacing: 0.04em; font-family: var(--font-display); white-space: nowrap;">Decisão & Pódio</strong>
              <div style="font-size: ${bracketFitScreen ? '0.62rem' : '0.72rem'}; color: #fde68a; font-weight: 700; white-space: nowrap;">Grande Final & 3º Lugar</div>
            </div>
          </div>
        ` : ''}

        <!-- 2º QUADRANTE (LADO DIREITO) -->
        <div style="flex: 1; ${bracketFitScreen ? 'min-width: 0;' : 'min-width: 280px;'} background: linear-gradient(135deg, rgba(3, 105, 161, 0.35) 0%, rgba(3, 105, 161, 0.12) 100%); border: 1.5px solid #0369a1; border-radius: 6px; padding: ${bracketFitScreen ? '0.35rem 0.5rem' : '0.6rem 0.85rem'}; display: flex; align-items: center; justify-content: space-between; box-shadow: 0 2px 6px rgba(0,0,0,0.2);">
          <span style="background: #0369a1; color: #ffffff; font-size: ${bracketFitScreen ? '0.6rem' : '0.7rem'}; font-weight: 800; padding: 2px 6px; border-radius: 4px; box-shadow: 0 1px 2px rgba(0,0,0,0.2); flex-shrink: 0;">Q2</span>
          <div style="display: flex; align-items: center; gap: 0.4rem; text-align: right; min-width: 0;">
            <div style="min-width: 0;">
              <strong style="color: #ffffff; font-size: ${bracketFitScreen ? '0.8rem' : '0.9rem'}; text-transform: uppercase; letter-spacing: 0.04em; font-family: var(--font-display); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; display: block;">2º Quadrante (Dir)</strong>
              <div style="font-size: ${bracketFitScreen ? '0.62rem' : '0.72rem'}; color: #bae6fd; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">Linhas 17-32 (C9-C16, Oitavas, Semi 2)</div>
            </div>
            <span style="font-size: ${bracketFitScreen ? '1.1rem' : '1.3rem'};">🏷️</span>
          </div>
        </div>
      </div>

      <!-- WRAPPER COM TODAS AS COLUNAS ALINHADAS EM DOIS QUADRANTES -->
      <div class="bracket-rounds-wrapper" id="bracketRoundsWrapper" style="${bracketFitScreen ? 'display: flex; width: 100%; min-width: 0; max-width: 100%; gap: 0.35rem; justify-content: space-between; align-items: stretch; padding: 0;' : 'display: inline-flex; gap: 1.15rem; width: max-content; min-width: 100%; padding: 0 0.5rem; align-items: stretch;'}">
        <!-- COLUNAS DO 1º QUADRANTE (LADO ESQUERDO) -->
        ${sortedLeftEntries.map(([faseName, pGames]) => renderColumn(faseName, pGames, 'left')).join('')}

        <!-- COLUNA CENTRAL (FINAIS E DISPUTA DE MEDALHAS) -->
        ${sortedCenterEntries.map(([faseName, pGames]) => renderColumn(faseName, pGames, 'center')).join('')}

        <!-- COLUNAS DO 2º QUADRANTE (LADO DIREITO) -->
        ${sortedRightEntries.map(([faseName, pGames]) => renderColumn(faseName, pGames, 'right')).join('')}
      </div>
    </div>
  `;
}

// Card de Jogo individual na Árvore
function renderTeamLineupBar(game, slot, team, isSlotBye) {
  if (game.is_bye || isSlotBye || !team) {
    return '';
  }

  const isAdmin = Boolean(window.auth && typeof window.auth.isAdmin === 'function' && window.auth.isAdmin());
  const esc = game.escalacao || {};
  const fem = slot === 'A' ? (esc.feminino?.lado_a || []) : (esc.feminino?.lado_b || []);
  const masc = slot === 'A' ? (esc.masculino?.lado_a || []) : (esc.masculino?.lado_b || []);
  const mista = slot === 'A' ? (esc.mista?.lado_a || []) : (esc.mista?.lado_b || []);

  const hasFem = fem.length >= 2;
  const hasMasc = masc.length >= 2;
  const hasMista = mista.length >= 2;
  const isConfirmed = hasFem && hasMasc;

  let summaryParts = [];
  if (hasFem) summaryParts.push('Fem');
  if (hasMasc) summaryParts.push('Masc');
  if (hasMista) summaryParts.push('Mista');
  const summaryText = summaryParts.length > 0 ? summaryParts.join(' • ') : 'Pendente';

  const cardBg = isConfirmed ? '#ecfdf5' : '#f8fafc';
  const cardBorder = isConfirmed ? '1px solid #86efac' : '1px dashed #cbd5e1';
  const textColor = isConfirmed ? '#047857' : '#64748b';
  const btnText = isAdmin ? (isConfirmed ? 'Editar Escalação ➔' : 'Escalar ➔') : '👁️ Ver';

  return `
    <div class="team-lineup-card ${isConfirmed ? 'is-confirmed' : 'is-pending'}"
         onclick="event.stopPropagation(); window.openMatchLineupModal('${game.code}', '${game.categoria_id}', '${slot}')"
         title="${isAdmin ? `Clique para escalar atletas de ${team.nome || team.uf}` : `Escalação`}"
         style="margin-bottom: 0.2rem; padding: 0.15rem 0.45rem; border-radius: 4px; display: flex; align-items: center; justify-content: space-between; font-size: 0.68rem; cursor: pointer; transition: all 0.15s ease; background: ${cardBg}; border: ${cardBorder}; color: ${textColor};">
      <div style="display: flex; align-items: center; gap: 0.35rem; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">
        <span style="font-size: 0.72rem; line-height: 1;">📋</span>
        <strong style="color: #1e293b; font-weight: 700; font-size: 0.68rem;">Escalação:</strong>
        <span style="font-weight: 600; font-size: 0.66rem; text-overflow: ellipsis; overflow: hidden; white-space: nowrap;">
          ${isConfirmed ? `Definida (${summaryText})` : (summaryParts.length > 0 ? `Incompleta (${summaryText})` : 'Pendente')}
        </span>
      </div>

      <button type="button" 
              style="font-size: 0.62rem; font-weight: 800; color: #028090; margin-left: 0.3rem; flex-shrink: 0; background: #ffffff; border: 1px solid #cbd5e1; padding: 0.08rem 0.35rem; border-radius: 3px; cursor: pointer;">
        ${btnText}
      </button>
    </div>
  `;
}

function renderMatchCard(game, quadrantType = 'left') {
  const isAdmin = Boolean(window.auth && typeof window.auth.isAdmin === 'function' && window.auth.isAdmin());
  const isBye = Boolean(game.is_bye);
  const isFirstRound = game.fase === '1ª Fase' || /^C([1-9]|1[0-6])$/.test(game.code || '');
  const isCenter = quadrantType === 'center' || game.code === 'C31' || game.code === 'C32';

  const s = typeof store !== 'undefined' ? store : (window.store ? window.store : null);
  const feds = s ? s.getFederations() : [];
  const allGames = s ? s.getGames(game.categoria_id) : [];

  // Identificação robusta do vencedor da partida
  let winnerId = game.vencedor_id;
  if (!winnerId) {
    if (game.status === 'encerrado' || (game.vitorias_a || 0) >= 2 || (game.vitorias_b || 0) >= 2) {
      if ((game.vitorias_a || 0) > (game.vitorias_b || 0)) {
        winnerId = game.lado_a?.id || game.lado_a;
      } else if ((game.vitorias_b || 0) > (game.vitorias_a || 0)) {
        winnerId = game.lado_b?.id || game.lado_b;
      }
    }
  }
  if (winnerId && typeof winnerId === 'object' && winnerId.id) {
    winnerId = winnerId.id;
  }

  const isWinnerA = Boolean(winnerId && (game.lado_a?.id === winnerId || game.lado_a === winnerId));
  const isWinnerB = Boolean(winnerId && (game.lado_b?.id === winnerId || game.lado_b === winnerId));

  const winnerFedId = (typeof winnerId === 'string' ? winnerId : '').toLowerCase();
  const winnerTeam = isWinnerA ? game.lado_a : (isWinnerB ? game.lado_b : feds.find(f => f.id === winnerFedId));

  const slotAIsBye = game.bye_slot === 'A' || isSlotVagaLivre(allGames, game, 'A') || (isBye && !game.lado_a);
  const slotBIsBye = game.bye_slot === 'B' || isSlotVagaLivre(allGames, game, 'B') || (isBye && !game.lado_b);

  const fullMatchDesc = game.descricao || (
    game.code === 'C31' ? 'Grande Final (1º e 2º Lugar)' :
    game.code === 'C32' ? 'Disputa de 3º e 4º Lugar' :
    game.fase || 'Confronto'
  );

  const statusBadgeHtml = isBye ? `
    <span class="badge-status encerrado" style="font-size: 0.62rem; padding: 0.12rem 0.45rem; border-radius: 9999px; font-weight: 800; background: #ecfdf5; color: #047857; border: 1px solid #a7f3d0; white-space: nowrap;">
      ⏩ BYE
    </span>
  ` : game.status === 'encerrado' ? `
    <span class="badge-status encerrado" style="font-size: 0.62rem; padding: 0.12rem 0.45rem; border-radius: 9999px; font-weight: 800; background: #dcfce7; color: #15803d; border: 1px solid #86efac; white-space: nowrap; box-shadow: 0 1px 2px rgba(0,0,0,0.05);">
      ✓ ENCERRADO
    </span>
  ` : game.status === 'em andamento' ? `
    <span class="badge-status em_andamento" style="font-size: 0.62rem; padding: 0.12rem 0.45rem; border-radius: 9999px; font-weight: 800; background: #e0f2fe; color: #0284c7; border: 1px solid #7dd3fc; white-space: nowrap;">
      🔵 AO VIVO
    </span>
  ` : `
    <span class="badge-status aguardando" style="font-size: 0.62rem; padding: 0.12rem 0.45rem; border-radius: 9999px; font-weight: 800; background: rgba(255,255,255,0.12); color: #cbd5e1; border: 1px solid rgba(255,255,255,0.2); white-space: nowrap;">
      AGUARDANDO
    </span>
  `;

  // Renderizador de Pílula de Equipe estilo Qatar 2022 / 32 Equipes
  const renderQatarTeamPill = (team, slot, isWinner, isLoser, isSlotBye) => {
    const lineBadge = getMatchSlotLineBadge(game, slot);
    const fedId = (team?.id || '').toLowerCase();
    const fedImg = (fedId && fedId !== 'bye') ? `assets/federations/${fedId}.jpg` : '';
    const stateName = getStateName(team);
    const scoreVal = slot === 'A' ? (game.vitorias_a ?? '') : (game.vitorias_b ?? '');
    const showScore = !isBye && (game.vitorias_a != null || game.vitorias_b != null || game.status === 'encerrado' || scoreVal !== '');

    let circleContent = '';
    let pillClass = '';
    let nameDisplay = '';

    if (isSlotBye || (isBye && !team)) {
      pillClass = 'is-bye';
      circleContent = '<span style="font-size: 0.85rem; line-height: 1;">⏩</span>';
      nameDisplay = '<span class="bye-label">BYE</span>';
    } else if (team) {
      if (isWinner) pillClass = 'is-winner';
      else if (isLoser) pillClass = 'is-loser';
      
      circleContent = `
        <img src="${fedImg}" alt="${team.uf || ''}" onerror="if (!this.dataset.triedPng) { this.dataset.triedPng = '1'; this.src='assets/federations/${fedId}.png'; } else if (!this.dataset.triedSvg) { this.dataset.triedSvg = '1'; this.src='assets/federations/${fedId}.svg'; } else { this.onerror=null; this.src='assets/logo.jpg'; }" />
      `;
      nameDisplay = `<span title="${team.nome || team.uf}">${stateName}</span>`;
    } else {
      circleContent = '<span style="font-size: 0.8rem; color: #94a3b8; line-height: 1;">❓</span>';
      let sourceStr = isFirstRound
        ? '-- Em Aberto --'
        : (isAdmin ? '-- Escolher Estado --' : '-- A Definir (Manual) --');
      if (!isFirstRound) {
        const postSourcesWin = allGames.filter(g => !isFirstRoundGame(g) && g.proxima_fase === game.code);
        const postSourcesLose = allGames.filter(g => !isFirstRoundGame(g) && g.proxima_fase_perdedor === game.code);
        const srcGame = postSourcesWin.find(g => g.proxima_fase_slot === slot)
          || postSourcesWin[slot === 'A' ? 0 : 1]
          || postSourcesLose.find(g => g.proxima_fase_perdedor_slot === slot)
          || postSourcesLose[slot === 'A' ? 0 : 1];
        if (srcGame) {
          sourceStr = `Aguard. ${postSourcesLose.includes(srcGame) ? 'Perd.' : 'Venc.'} ${srcGame.code}`;
        }
      }
      nameDisplay = `<span style="color: #94a3b8; font-style: italic; font-size: 0.72rem;">${sourceStr}</span>`;
    }

    return `
      <div class="qatar-team-pill ${pillClass}"
           ${isAdmin ? `onclick="window.openChangeTeamSlotModal('${game.code}', '${game.categoria_id}')" title="Clique para escolher os Estados deste confronto"` : `title="${team?.nome || 'Equipe'}"`}>
        <div class="qatar-pill-circle">
          ${circleContent}
        </div>
        <div class="qatar-pill-text-box">
          <div style="display: flex; align-items: center; gap: 0.25rem;">
            ${lineBadge}
            <strong class="qatar-state-name">${nameDisplay}</strong>
          </div>
        </div>
        ${(!isBye && !isSlotBye && team) ? `
          <div class="qatar-pill-score-wrap" onclick="event.stopPropagation()">
            ${isWinner ? '<span class="qatar-winner-crown" title="Vencedor do confronto">👑</span>' : ''}
            ${isAdmin ? `
              <input type="number" 
                     min="0" 
                     max="99" 
                     inputmode="numeric"
                     autocomplete="off"
                     data-score-code="${game.code}"
                     data-score-cat="${game.categoria_id}"
                     data-score-slot="${slot}"
                     class="qatar-team-score-input ${isWinner ? 'is-winner' : ''}" 
                     value="${(scoreVal !== '' && scoreVal != null) ? scoreVal : ''}" 
                     placeholder="0" 
                     onmousedown="event.stopPropagation()"
                     onclick="event.stopPropagation()" 
                     onfocus="this.select()"
                     oninput="event.stopPropagation()" 
                     onkeydown="event.stopPropagation(); if (event.key === 'Enter') { event.preventDefault(); window.handleTeamScoreChange('${game.code}', '${game.categoria_id}', '${slot}', this.value, true); }"
                     onchange="window.handleTeamScoreChange('${game.code}', '${game.categoria_id}', '${slot}', this.value)" 
                     title="Digite o resultado de ${stateName || 'Equipe'}">
            ` : `
              <div class="qatar-pill-score-badge ${isWinner ? 'is-winner' : ''}">
                ${(scoreVal !== '' && scoreVal != null) ? scoreVal : '-'}
              </div>
            `}
          </div>
        ` : ''}
      </div>
    `;
  };

  return `
    <div class="bracket-match-card qatar-match-card ${isCenter ? 'is-final-match' : ''} ${game.status === 'em andamento' ? 'is-live' : ''} ${game.status === 'encerrado' ? 'is-finished' : ''} ${isBye ? 'is-bye' : ''} ${isFirstRound ? 'is-first-round' : ''}" data-match-code="${game.code}" data-category-id="${game.categoria_id}">
      <!-- CABEÇALHO DO CARD -->
      <div class="qatar-match-header">
        <div style="display: flex; align-items: center; gap: 0.35rem; flex: 1; min-width: 0;">
          <span class="qatar-code-badge">${game.code}</span>
          <span class="qatar-match-title" title="${fullMatchDesc}">${fullMatchDesc}</span>
        </div>

        <div style="display: flex; align-items: center; gap: 0.25rem; flex-shrink: 0;">
          ${statusBadgeHtml}
          ${isAdmin ? `
            <button type="button" class="qatar-btn-edit-match" onclick="event.stopPropagation(); window.openChangeTeamSlotModal('${game.code}', '${game.categoria_id}')" title="Editar Confronto (Selecionar Estados)">✏️</button>
            ${(game.status === 'encerrado' || (game.vitorias_a || 0) > 0 || (game.vitorias_b || 0) > 0) ? `
              <button type="button" class="qatar-reset-btn" onclick="event.stopPropagation(); window.clearDirectMatchScore('${game.code}', '${game.categoria_id}')" title="Limpar placar e reiniciar confronto" style="margin-left: 2px;">✕</button>
            ` : ''}
          ` : ''}
        </div>
      </div>

      <!-- TIME A PILL -->
      ${renderQatarTeamPill(game.lado_a, 'A', isWinnerA, isWinnerB, slotAIsBye)}

      <!-- TIME B PILL -->
      ${renderQatarTeamPill(game.lado_b, 'B', isWinnerB, isWinnerA, slotBIsBye)}

      ${isBye ? `
        <div class="bye-note">
          ⏩ Vitória por BYE automático
        </div>
      ` : ''}
    </div>
  `;
}


// Renderizador em Tabela de Lista Completa
function renderTableBracket(games) {
  const isAdmin = Boolean(window.auth && typeof window.auth.isAdmin === 'function' && window.auth.isAdmin());
  return `
    <div class="bracket-table-wrapper">
      <table class="custom-table">
        <thead>
          <tr>
            <th>Nº / Cód</th>
            <th>Fase</th>
            <th>Estado A</th>
            <th>Estado B</th>
            <th>Jogo 1 (F)</th>
            <th>Jogo 2 (M)</th>
            <th>Jogo 3 (DX)</th>
            <th>Placar Geral</th>
            <th>Vencedor</th>
            <th>Perdedor</th>
            <th>Próxima Fase</th>
            <th>Ações</th>
          </tr>
        </thead>
        <tbody>
          ${games.map(g => {
            const isBye = Boolean(g.is_bye);
            const isByeA = g.bye_slot === 'A' || (isBye && !g.lado_a) || isSlotVagaLivre(games, g, 'A');
            const isByeB = g.bye_slot === 'B' || (isBye && !g.lado_b) || isSlotVagaLivre(games, g, 'B');

            const teamA = isByeA
              ? '<span class="bye-tag">⏩ BYE</span>'
              : (g.lado_a 
                  ? `<div style="display: inline-flex; align-items: center; gap: 0.5rem;"><img src="assets/federations/${(g.lado_a.id || '').toLowerCase()}.jpg" alt="${g.lado_a.uf}" onerror="if (!this.dataset.triedPng) { this.dataset.triedPng = '1'; this.src='assets/federations/${(g.lado_a.id || '').toLowerCase()}.png'; } else if (!this.dataset.triedSvg) { this.dataset.triedSvg = '1'; this.src='assets/federations/${(g.lado_a.id || '').toLowerCase()}.svg'; } else { this.onerror=null; this.src='assets/logo.jpg'; }" style="width: 30px; height: 22px; border-radius: 2px; object-fit: contain; box-shadow: 0 1px 2px rgba(0,0,0,0.2); vertical-align: middle; background: #ffffff; padding: 1px;"> <strong>${g.lado_a.nome} (${g.lado_a.uf})</strong></div>` 
                  : '<span style="color: var(--text-muted); font-style: italic;">Aguardando</span>');

            const teamB = isByeB 
              ? '<span class="bye-tag">⏩ BYE</span>' 
              : (g.lado_b 
                  ? `<div style="display: inline-flex; align-items: center; gap: 0.5rem;"><img src="assets/federations/${(g.lado_b.id || '').toLowerCase()}.jpg" alt="${g.lado_b.uf}" onerror="if (!this.dataset.triedPng) { this.dataset.triedPng = '1'; this.src='assets/federations/${(g.lado_b.id || '').toLowerCase()}.png'; } else if (!this.dataset.triedSvg) { this.dataset.triedSvg = '1'; this.src='assets/federations/${(g.lado_b.id || '').toLowerCase()}.svg'; } else { this.onerror=null; this.src='assets/logo.jpg'; }" style="width: 30px; height: 22px; border-radius: 2px; object-fit: contain; box-shadow: 0 1px 2px rgba(0,0,0,0.2); vertical-align: middle; background: #ffffff; padding: 1px;"> <strong>${g.lado_b.nome} (${g.lado_b.uf})</strong></div>` 
                  : '<span style="color: var(--text-muted); font-style: italic;">Aguardando</span>');
            
            // Regra explícita: "quando um estado passa de bye o placar não recebe nenhum resultado e o estado passa como vencedor."
            let j1Display = '-';
            let j2Display = '-';
            let j3Display = '-';
            let placarGeral = '-';
            let winner = '-';
            let loser = '-';

            if (isBye) {
              j1Display = '-';
              j2Display = '-';
              j3Display = '-';
              placarGeral = '-';
              // Estado passa como vencedor direto
              const winningTeamObj = g.vencedor_id ? (g.lado_a?.id === g.vencedor_id ? g.lado_a : g.lado_b) : (g.lado_a || g.lado_b);
              const winFedId = (winningTeamObj?.id || '').toLowerCase();
              winner = winningTeamObj
                ? `<div style="display: inline-flex; align-items: center; gap: 0.5rem;"><img src="assets/federations/${winFedId}.jpg" alt="${winningTeamObj.uf}" onerror="if (!this.dataset.triedPng) { this.dataset.triedPng = '1'; this.src='assets/federations/${winFedId}.png'; } else if (!this.dataset.triedSvg) { this.dataset.triedSvg = '1'; this.src='assets/federations/${winFedId}.svg'; } else { this.onerror=null; this.src='assets/logo.jpg'; }" style="width: 30px; height: 22px; border-radius: 2px; object-fit: contain; box-shadow: 0 1px 2px rgba(0,0,0,0.2); vertical-align: middle; background: #ffffff; padding: 1px;"> <strong>${winningTeamObj.nome} (${winningTeamObj.uf})</strong> <span style="font-size: 0.65rem; color: #059669; background: #ecfdf5; padding: 0.1rem 0.3rem; border-radius: 2px; border: 1px solid #a7f3d0;">BYE</span></div>`
                : '-';
              loser = '-';
            } else {
              j1Display = g.resultado_jogo1 ? `<span class="badge-status ${g.resultado_jogo1 === 'a' ? 'em_andamento' : 'em_espera'}">${g.resultado_jogo1.toUpperCase()} (${g.placar_jogo1 || 'OK'})</span>` : '-';
              j2Display = g.resultado_jogo2 ? `<span class="badge-status ${g.resultado_jogo2 === 'a' ? 'em_andamento' : 'em_espera'}">${g.resultado_jogo2.toUpperCase()} (${g.placar_jogo2 || 'OK'})</span>` : '-';
              j3Display = g.resultado_jogo3 ? `<span class="badge-status ${g.resultado_jogo3 === 'a' ? 'em_andamento' : 'em_espera'}">${g.resultado_jogo3.toUpperCase()} (${g.placar_jogo3 || 'OK'})</span>` : '-';
              placarGeral = `<strong>${g.vitorias_a || 0} x ${g.vitorias_b || 0}</strong>`;
              winner = g.vencedor_id ? (g.lado_a?.id === g.vencedor_id ? teamA : teamB) : '-';
              loser = g.perdedor_id ? (g.lado_a?.id === g.perdedor_id ? teamA : teamB) : '-';
            }

            const isFirstRound = g.fase === '1ª Fase' || /^C([1-9]|1[0-6])$/.test(g.code || '');
            const editAction = isFirstRound
              ? `window.openEditFirstRoundCardModal('${g.code}', '${g.categoria_id}')`
              : `window.openMatchScore('${g.code}', '${g.categoria_id}')`;

            const disputeInfo = getMatchDisputeInfo(g);

            return `
              <tr>
                <td><strong>${g.code}</strong></td>
                <td>
                  <span style="font-size: 0.8rem; font-weight: 700;">${g.fase}</span>
                  ${disputeInfo ? `<div style="font-size: 0.68rem; font-weight: 700; color: #b45309; margin-top: 2px;">${disputeInfo.posDisputa}</div>` : ''}
                </td>
                <td>${teamA}</td>
                <td>${teamB}</td>
                <td style="text-align: center;">${j1Display}</td>
                <td style="text-align: center;">${j2Display}</td>
                <td style="text-align: center;">${j3Display}</td>
                <td style="text-align: center;">${placarGeral}</td>
                <td style="color: #15803d; font-weight: 700;">${winner}</td>
                <td style="color: var(--text-muted);">${loser}</td>
                <td>
                  <span style="font-size: 0.8rem; background: var(--bg-subtle); padding: 0.2rem 0.5rem; border-radius: var(--radius-xs);">
                    ${g.proxima_fase || 'Término'}
                  </span>
                </td>
                <td style="white-space: nowrap;">
                  <button class="btn btn-sm btn-outline" onclick="window.openMatchLineupModal('${g.code}', '${g.categoria_id}', 'A')" style="margin-right: 0.35rem; font-weight: 700; border-color: #028090; color: #028090;">
                    📋 Escalação
                  </button>
                  <button class="btn btn-sm ${isAdmin ? 'btn-primary' : 'btn-outline'}" onclick="${editAction}">
                    ${isAdmin ? '✏️ Editar' : '👁️ Ver'}
                  </button>
                </td>
              </tr>
            `;
          }).join('')}
        </tbody>
      </table>
    </div>
  `;
}




// --- INLINE EDIT HANDLERS ---
window.saveInlineCard = function(code, catId) {
  const selA = document.getElementById(`inline-edit-a-${code}`);
  const selB = document.getElementById(`inline-edit-b-${code}`);
  if (!selA || !selB) return;

  const valA = selA.value;
  const valB = selB.value;

  if (valA === 'BYE' && valB === 'BYE') {
    alert("Um confronto não pode ter dois BYEs.");
    return;
  }

  const isBye = Boolean(valA === 'BYE' || valB === 'BYE');
  const byeSlot = valA === 'BYE' ? 'A' : 'B';
  const teamAId = (valA === 'BYE' || !valA) ? null : valA;
  const teamBId = (valB === 'BYE' || !valB) ? null : valB;

  const res = window.store.updateFirstRoundMatch(catId, code, teamAId, teamBId, isBye, byeSlot);
  if (!res.success) alert(res.message);
  else {
    if (window.renderBracket) window.renderBracket();
    if (window.renderSchedule) window.renderSchedule();
  }
};

window.inlineUpdateScore = function(code, catId, jogoNum, field, value) {
  if (!window.auth || typeof window.auth.isAdmin !== 'function' || !window.auth.isAdmin()) {
    console.warn('Ação bloqueada: somente administradores podem atualizar placares.');
    return;
  }
  const game = window.store.getGames(catId).find(g => g.code === code);
  if(!game) return;
  
  if (field === 'placar') {
    game['placar_jogo' + jogoNum] = value;
  } else if (field === 'vencedor') {
    game['resultado_jogo' + jogoNum] = value || null;
  }
  
  // Coletar estado atual de todos os placares do jogo
  const scoresObj = {
    resultado_jogo1: game.resultado_jogo1 || null,
    placar_jogo1: game.placar_jogo1 || '',
    resultado_jogo2: game.resultado_jogo2 || null,
    placar_jogo2: game.placar_jogo2 || '',
    resultado_jogo3: game.resultado_jogo3 || null,
    placar_jogo3: game.placar_jogo3 || ''
  };
  
  // Usar a função oficial do store para calcular vitorias, propagar vencedor e perdedor
  const res = window.store.recordMatchResult(catId, code, scoresObj);
  
  if (res && res.success) {
    if (window.renderBracket) window.renderBracket();
  } else if (res && !res.success) {
    alert("Erro ao salvar resultado: " + res.message);
  }
};

// --- MASK SCORE ---
window.maskScore = function(input) {
  let start = input.selectionStart;
  let lenBefore = input.value.length;

  let v = input.value.replace(/\D/g, ''); // Apenas números
  let out = '';
  
  if (v.length > 0) out += v[0];
  if (v.length > 1) out += '/' + v[1];
  if (v.length > 2) out += ' ' + v[2];
  if (v.length > 3) out += '/' + v[3];
  if (v.length > 4) out += ' ' + v[4];
  if (v.length > 5) out += v[5];
  if (v.length > 6) out += '/' + v[6];
  if (v.length > 7) out += v[7];

  input.value = out;
  
  let diff = out.length - lenBefore;
  let newPos = start + diff;
  if (newPos < 0) newPos = 0;
  input.setSelectionRange(newPos, newPos);
};
