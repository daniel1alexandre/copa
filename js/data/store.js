// Armazenamento central com persistência em localStorage e reatividade
import { INITIAL_FEDERATIONS, INITIAL_ATHLETES, CBT_OFFICIAL_ATHLETES_VERSION, getAthleteGender } from './federations.js';
import { INITIAL_CATEGORIES, DEFAULT_POINTS_TABLE, INITIAL_COURTS, INITIAL_TOURNAMENT } from './categories.js';
import { createGraphBracket, propagateMatchResult, revertMatchResult, updateFirstRoundMatch, propagateAllByes, normalizeCategoryGames, syncFirstRoundLosers, isFirstRoundGame, propagatePostFirstRoundFrom, clearPostFirstRoundPropagation, applyStructuralByes } from '../modules/bracketEngine.js';

const STORAGE_KEY = 'copa_federacoes_2026_db_v1';

class AppStore {
  constructor() {
    this.listeners = [];
    this.undoStack = [];
    this.broadcastChannel = null;

    if (typeof BroadcastChannel !== 'undefined') {
      try {
        this.broadcastChannel = new BroadcastChannel('copa_federacoes_realtime_sync');
        this.broadcastChannel.onmessage = (event) => {
          if (event.data && event.data.state) {
            console.log('[Broadcast] Atualização recebida do administrador:', event.data.summary);
            this.loadFromRemote(event.data.state, true, event.data.summary);
          }
        };
      } catch (err) {
        console.warn('BroadcastChannel não suportado:', err);
      }
    }

    this.state = this.loadState();
    this.initializeCategoryByes();
  }

  initializeCategoryByes() {
    // Os estados que possuem as pontuações CBT não devem ser inseridos na categoria como bye automaticamente.
    // Os confrontos devem ser colocados selecionando os estados manualmente.
  }

  loadState() {
    try {
      if (typeof localStorage === 'undefined') {
        return this.createInitialSeed();
      }
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed && parsed.federations && parsed.brackets) {
          // Normaliza metadados (inclui correção de strings corrompidas como C15); fases seguintes são sempre manuais
          Object.values(parsed.brackets).forEach(gamesList => {
            if (Array.isArray(gamesList)) {
              normalizeCategoryGames(gamesList);
              propagateAllByes(gamesList, { fillOnly: true });
              if (!parsed._no_auto_bye_version || parsed._no_auto_bye_version < 2) {
                gamesList.forEach(g => {
                  const hadByeA = g.lado_a?.id === 'bye' || g.lado_a?.id === 'BYE';
                  const hadByeB = g.lado_b?.id === 'bye' || g.lado_b?.id === 'BYE';
                  if (hadByeA) g.lado_a = null;
                  if (hadByeB) g.lado_b = null;
                  const wasBye = Boolean(g.is_bye || g.bye_slot || hadByeA || hadByeB);
                  const hasPlayedScore = (g.vitorias_a > 0 || g.vitorias_b > 0 || Boolean(g.placar_jogo1));
                  g.is_bye = false;
                  g.bye_slot = null;
                  if (g.fase === '1ª Fase') {
                    if (wasBye || !hasPlayedScore) {
                      g.vencedor_id = null;
                      g.perdedor_id = null;
                      g.status = (g.lado_a && g.lado_b) ? 'em espera' : 'aguardando';
                    }
                  } else if (wasBye || !hasPlayedScore) {
                    g.lado_a = null;
                    g.lado_b = null;
                    g.vencedor_id = null;
                    g.perdedor_id = null;
                    g.status = 'aguardando';
                  }
                });
              }
            }
          });
          if (!parsed._no_auto_bye_version || parsed._no_auto_bye_version < 2) {
            parsed.categoryByes = {};
            parsed.categoryByesCleared = {};
            parsed._no_auto_bye_version = 2;
          }

          // Garante que todas as federações tenham a propriedade imagem
          if (Array.isArray(parsed.federations)) {
            parsed.federations.forEach(f => {
              if (!f.imagem || f.imagem.endsWith('.svg')) {
                f.imagem = `assets/federations/${f.id}.jpg`;
              }
            });
          }

          // Remove categoria master30 caso ainda esteja no storage
          if (Array.isArray(parsed.categories)) {
            parsed.categories = parsed.categories.filter(c => c.id !== 'master30');
            parsed.categories.forEach(c => {
              const init = INITIAL_CATEGORIES.find(ic => ic.id === c.id);
              if (init) c.formato = init.formato;
            });
          }
          if (parsed.brackets && parsed.brackets['master30']) {
            delete parsed.brackets['master30'];
          }
          if (parsed.categoryParticipants && parsed.categoryParticipants['master30']) {
            delete parsed.categoryParticipants['master30'];
          }

          // Migração: se os brackets existirem mas estiverem no modelo antigo (< 75 jogos), regera para garantir a chave reversa completa e correta
          if (parsed.brackets) {
            Object.keys(parsed.brackets).forEach(catId => {
              const catByes = (parsed.categoryByes && parsed.categoryByes[catId]) || [];
              if (parsed.brackets[catId] && parsed.brackets[catId].length < 75) {
                const feds = (parsed.categoryParticipants && parsed.categoryParticipants[catId])
                  ? parsed.categoryParticipants[catId].map(id => INITIAL_FEDERATIONS.find(f => f.id === id)).filter(Boolean)
                  : INITIAL_FEDERATIONS;
                parsed.brackets[catId] = createGraphBracket(feds, catId, catByes);
              }
            });
          }
          // Garante que pointsTable sempre contenha todos os 27 lugares com os valores padrão oficiais CBT
          parsed.pointsTable = { ...DEFAULT_POINTS_TABLE, ...(parsed.pointsTable || {}) };

          // Garante que atletas sempre contenham a base completa do Tênis Integrado oficial CBT com gêneros corretos
          if (!Array.isArray(parsed.athletes) || parsed.athletes.length < 2000 || parsed._athletes_version !== CBT_OFFICIAL_ATHLETES_VERSION) {
            parsed.athletes = JSON.parse(JSON.stringify(INITIAL_ATHLETES));
            parsed._athletes_version = CBT_OFFICIAL_ATHLETES_VERSION;
          } else {
            parsed.athletes.forEach(a => {
              a.genero = getAthleteGender(a);
            });
          }

          if (parsed.tournament) {
            if (!parsed.tournament.horaInicio) parsed.tournament.horaInicio = '08:00';
            if (!parsed.tournament.dataInicio) parsed.tournament.dataInicio = '2026-10-15';
          }

          if (!parsed.categoryDrawnSeeds) {
            parsed.categoryDrawnSeeds = {};
          }

          if (!parsed.pointAdjustments) {
            parsed.pointAdjustments = {};
          }

          if (!parsed.categoryPointsAdjustments) {
            parsed.categoryPointsAdjustments = {};
          }

          // Migração / Limpeza: Se ainda não estiver na versão de chaveamento limpo manual,
          // reseta todas as classificações e brackets das categorias para começar do zero (100% manual)
          if (!parsed._clean_manual_version || parsed._clean_manual_version < 3) {
            const allCats = Array.isArray(parsed.categories) ? parsed.categories : INITIAL_CATEGORIES;
            if (!parsed.brackets) parsed.brackets = {};
            if (!parsed.categoryByes) parsed.categoryByes = {};
            if (!parsed.categoryDrawnSeeds) parsed.categoryDrawnSeeds = {};

            allCats.forEach(cat => {
              const feds = (parsed.categoryParticipants && parsed.categoryParticipants[cat.id])
                ? parsed.categoryParticipants[cat.id].map(id => INITIAL_FEDERATIONS.find(f => f.id === id)).filter(Boolean)
                : INITIAL_FEDERATIONS;
              parsed.brackets[cat.id] = createGraphBracket(feds, cat.id, []);
              parsed.categoryByes[cat.id] = [];
              parsed.categoryDrawnSeeds[cat.id] = {};
            });
            parsed._clean_manual_version = 3;
            try {
              localStorage.setItem(STORAGE_KEY, JSON.stringify(parsed));
            } catch (err) {}
          }

          return parsed;
        }
      }
    } catch (e) {
      console.warn('Erro ao carregar do localStorage, usando valores padrão:', e);
    }
    return this.createInitialSeed();
  }

  createInitialSeed() {
    const federations = JSON.parse(JSON.stringify(INITIAL_FEDERATIONS));
    const categories = JSON.parse(JSON.stringify(INITIAL_CATEGORIES));
    const courts = JSON.parse(JSON.stringify(INITIAL_COURTS));
    const athletes = JSON.parse(JSON.stringify(INITIAL_ATHLETES));
    const tournament = JSON.parse(JSON.stringify(INITIAL_TOURNAMENT));
    const pointsTable = JSON.parse(JSON.stringify(DEFAULT_POINTS_TABLE));

    // Gera os grafos de TODAS as categorias sem BYEs pré-definidos e sem estados pré-escalados (100% manual)
    const brackets = {};
    const categoryByes = {};
    const categoryDrawnSeeds = {};

    categories.forEach(cat => {
      brackets[cat.id] = createGraphBracket(federations, cat.id, []);
      categoryByes[cat.id] = [];
      categoryDrawnSeeds[cat.id] = {};
    });

    const state = {
      tournament,
      federations,
      categories,
      courts,
      athletes,
      brackets,
      categoryByes,
      categoryDrawnSeeds,
      pointsTable,
      pointAdjustments: {},
      categoryPointsAdjustments: {},
      _clean_manual_version: 3,
      lastUpdated: new Date().toISOString()
    };

    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      }
    } catch (e) {
      console.error('Falha ao gravar semente inicial:', e);
    }

    return state;
  }

  save(syncToRemote = true, actionSummary = '') {
    this.state.lastUpdated = new Date().toISOString();
    if (actionSummary) {
      this.state.lastAction = {
        summary: actionSummary,
        time: this.state.lastUpdated,
        author: 'Baumann'
      };
    }
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(this.state));
      }
    } catch (e) {
      console.error('Erro ao salvar no localStorage:', e);
    }
    this.notify();

    if (this.broadcastChannel && syncToRemote) {
      try {
        this.broadcastChannel.postMessage({
          summary: actionSummary || 'Dados atualizados pelo administrador (Baumann)',
          state: this.state
        });
      } catch (err) {
        console.warn('Erro ao postar no BroadcastChannel:', err);
      }
    }

    const cloud = typeof window !== 'undefined' ? (window.firebaseService || window.supabaseService) : null;
    if (syncToRemote && cloud && typeof cloud.pushState === 'function') {
      cloud.pushState(this.state);
    }
  }

  loadFromRemote(remoteState, saveToStorage = true, customSummary = null) {
    if (!remoteState || !remoteState.brackets) {
      console.warn('[Store] Estado remoto inválido descartado.');
      return false;
    }
    const seed = this.createInitialSeed();
    this.state = {
      ...seed,
      ...remoteState,
      brackets: remoteState.brackets || seed.brackets,
      categories: (remoteState.categories && remoteState.categories.length > 0) ? remoteState.categories : seed.categories,
      federations: (remoteState.federations && remoteState.federations.length > 0) ? remoteState.federations : seed.federations,
      categoryParticipants: remoteState.categoryParticipants || seed.categoryParticipants || {},
      categoryByes: remoteState.categoryByes || seed.categoryByes || {},
      categoryPointsAdjustments: remoteState.categoryPointsAdjustments || {},
      users: (remoteState.users && remoteState.users.length > 0) ? remoteState.users : (this.state.users || seed.users),
      _no_auto_bye_version: 2
    };

    if (this.state.brackets) {
      Object.values(this.state.brackets).forEach(gamesList => {
        if (Array.isArray(gamesList)) {
          normalizeCategoryGames(gamesList);
          propagateAllByes(gamesList, { fillOnly: true });
        }
      });
    }

    if (!remoteState.athletes || remoteState.athletes.length < 2000 || remoteState._athletes_version !== CBT_OFFICIAL_ATHLETES_VERSION) {
      this.state.athletes = JSON.parse(JSON.stringify(INITIAL_ATHLETES));
      this.state._athletes_version = CBT_OFFICIAL_ATHLETES_VERSION;
    } else {
      this.state.athletes.forEach(a => {
        a.genero = getAthleteGender(a);
      });
    }

    if (saveToStorage && typeof localStorage !== 'undefined') {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(this.state));
      } catch (e) {
        console.warn('Erro ao salvar cache local:', e);
      }
    }
    this.notify();

    // Notifica visualmente todos os usuários sobre a ação do administrador
    const summary = customSummary || (remoteState.lastAction ? remoteState.lastAction.summary : 'Placares e chaves atualizados pela Arbitragem.');
    if (window.showLiveUpdateToast && typeof window.showLiveUpdateToast === 'function') {
      window.showLiveUpdateToast(summary);
    }
    return true;
  }

  subscribe(listener) {
    this.listeners.push(listener);
    return () => {
      this.listeners = this.listeners.filter(l => l !== listener);
    };
  }

  notify() {
    for (const listener of this.listeners) {
      try {
        listener(this.state);
      } catch (err) {
        console.error('Erro em listener do store:', err);
      }
    }
  }

  // ==========================================
  // GESTÃO DE USUÁRIOS
  // ==========================================
  getUsers() {
    if (!this.state.users || !Array.isArray(this.state.users) || this.state.users.length === 0) {
      this.state.users = [
        { id: 'u_baumann', username: 'Baumann', name: 'Baumann', password: 'Daniel0306', role: 'admin' },
        { id: 'u_admin', username: 'admin', name: 'Administrador', password: 'Daniel0306', role: 'admin' }
      ];
    } else {
      const hasBaumann = this.state.users.some(u => (u.username || '').toLowerCase() === 'baumann');
      const hasAdmin = this.state.users.some(u => (u.username || '').toLowerCase() === 'admin');
      if (!hasBaumann) {
        this.state.users.push({ id: 'u_baumann', username: 'Baumann', name: 'Baumann', password: 'Daniel0306', role: 'admin' });
      }
      if (!hasAdmin) {
        this.state.users.push({ id: 'u_admin', username: 'admin', name: 'Administrador', password: 'Daniel0306', role: 'admin' });
      }
    }
    return this.state.users;
  }

  saveUser(userData) {
    const users = this.getUsers();
    const existingIndex = users.findIndex(u => u.id === userData.id || u.username.toLowerCase() === userData.username.toLowerCase());
    if (existingIndex >= 0) {
      users[existingIndex] = { ...users[existingIndex], ...userData };
    } else {
      users.push({
        id: userData.id || `u_${Date.now()}`,
        username: userData.username,
        name: userData.name || userData.username,
        password: userData.password,
        role: userData.role || 'admin'
      });
    }
    this.save(true, 'Usuários do sistema atualizados');
    return true;
  }

  deleteUser(userId) {
    const users = this.getUsers();
    // Impede excluir se for o único admin
    const admins = users.filter(u => u.role === 'admin');
    const target = users.find(u => u.id === userId);
    if (target?.role === 'admin' && admins.length <= 1) {
      return { success: false, message: 'Não é possível remover o único administrador do sistema.' };
    }
    this.state.users = users.filter(u => u.id !== userId);
    this.save(true, 'Usuário removido do sistema');
    return { success: true };
  }

  // ==========================================
  // GETTERS
  // ==========================================
  getTournament() {
    return this.state.tournament;
  }

  getFederations() {
    return [...this.state.federations].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
  }

  getFederation(id) {
    return this.state.federations.find(f => f.id === id);
  }

  getCategories() {
    return this.state.categories;
  }

  getActiveCategories() {
    return this.state.categories.filter(c => c.ativa);
  }

  getCourts() {
    return this.state.courts;
  }

  getAthletes() {
    if (!this.state.athletes || this.state.athletes.length < 2000 || this.state._athletes_version !== CBT_OFFICIAL_ATHLETES_VERSION) {
      this.state.athletes = JSON.parse(JSON.stringify(INITIAL_ATHLETES));
      this.state._athletes_version = CBT_OFFICIAL_ATHLETES_VERSION;
    }
    this.state.athletes.forEach(a => {
      if (!a.genero || a.genero === 'F' || a.genero === 'M' || a.genero === 'undefined') {
        a.genero = getAthleteGender(a);
      }
    });
    return this.state.athletes;
  }

  getPointsTable() {
    if (!this.state.pointsTable || Object.keys(this.state.pointsTable).length === 0) {
      this.state.pointsTable = JSON.parse(JSON.stringify(DEFAULT_POINTS_TABLE));
    } else {
      let updated = false;
      for (let pos = 1; pos <= 27; pos++) {
        if (this.state.pointsTable[pos] === undefined || this.state.pointsTable[pos] === null) {
          this.state.pointsTable[pos] = DEFAULT_POINTS_TABLE[pos];
          updated = true;
        }
      }
      if (updated) this.save(false);
    }
    return this.state.pointsTable;
  }

  getFederationAdjustments() {
    if (!this.state.pointAdjustments) {
      this.state.pointAdjustments = {};
    }
    return this.state.pointAdjustments;
  }

  setFederationAdjustment(fedId, pontosAjuste, motivo = '') {
    if (!this.state.pointAdjustments) {
      this.state.pointAdjustments = {};
    }
    const val = parseFloat(pontosAjuste);
    if (isNaN(val) || val === 0) {
      delete this.state.pointAdjustments[fedId];
    } else {
      this.state.pointAdjustments[fedId] = {
        pontos: val,
        motivo: motivo || 'Penalização / Ajuste de pontos',
        data: new Date().toISOString()
      };
    }
    this.save(true, `Ajuste de pontos da federação ${fedId} atualizado (${val} pts)`);
    return this.state.pointAdjustments;
  }

  setFederationTotalPoints(fedId, targetTotalPoints, rawCategoryPoints = 0, motivo = '') {
    const target = parseFloat(targetTotalPoints);
    if (isNaN(target)) return this.getFederationAdjustments();
    const raw = parseFloat(rawCategoryPoints) || 0;
    const diff = target - raw;
    return this.setFederationAdjustment(
      fedId,
      diff,
      motivo || (diff < 0 ? `Penalização de ${Math.abs(diff)} pts (Total: ${target} pts)` : (diff > 0 ? `Ajuste de +${diff} pts (Total: ${target} pts)` : 'Pontuação original mantida'))
    );
  }

  getFederationCategoryAdjustments() {
    if (!this.state.categoryPointsAdjustments) {
      this.state.categoryPointsAdjustments = {};
    }
    return this.state.categoryPointsAdjustments;
  }

  setFederationCategoryPoints(fedId, catId, pontos, motivo = '') {
    if (!this.state.categoryPointsAdjustments) {
      this.state.categoryPointsAdjustments = {};
    }
    if (!this.state.categoryPointsAdjustments[fedId]) {
      this.state.categoryPointsAdjustments[fedId] = {};
    }
    if (pontos === null || pontos === undefined || pontos === '') {
      delete this.state.categoryPointsAdjustments[fedId][catId];
      if (Object.keys(this.state.categoryPointsAdjustments[fedId]).length === 0) {
        delete this.state.categoryPointsAdjustments[fedId];
      }
    } else {
      const val = parseFloat(pontos);
      this.state.categoryPointsAdjustments[fedId][catId] = {
        pontos: isNaN(val) ? 0 : val,
        motivo: motivo || 'Ajuste manual da categoria',
        data: new Date().toISOString()
      };
    }
    this.save(true, `Pontuação da categoria ${catId} de ${fedId} alterada para ${pontos} pts`);
    return this.state.categoryPointsAdjustments;
  }

  clearFederationCategoryAdjustments(fedId = null) {
    if (!this.state.categoryPointsAdjustments) {
      this.state.categoryPointsAdjustments = {};
      return;
    }
    if (fedId) {
      delete this.state.categoryPointsAdjustments[fedId];
    } else {
      this.state.categoryPointsAdjustments = {};
    }
    this.save(true, 'Ajustes manuais de categorias limpos');
  }

  getCategoryParticipatingFeds(categoryId) {
    if (!this.state.categoryParticipants) {
      this.state.categoryParticipants = {};
    }
    const ids = this.state.categoryParticipants[categoryId];
    if (Array.isArray(ids)) {
      return this.state.federations
        .filter(f => ids.includes(f.id))
        .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
    }
    return [...this.state.federations].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
  }

  calculateCategorySeeds(categoryId) {
    const feds = this.getFederations();
    const allAthletes = this.getAthletes();
    const catAthletes = allAthletes.filter(a => a.categorias && a.categorias.includes(categoryId));

    const getRankNumber = (ath) => {
      if (!ath || !ath.ranking) return null;
      const n = parseInt(String(ath.ranking).replace(/\D/g, ''), 10);
      return isNaN(n) ? null : n;
    };

    const list = feds.map(fed => {
      const aths = catAthletes.filter(a => a.uf === fed.uf || a.equipe_id === fed.id);
      const fem = aths.filter(a => a.genero === 'Feminino');
      const masc = aths.filter(a => a.genero === 'Masculino');

      const femRanked = fem.filter(a => getRankNumber(a) !== null).sort((a, b) => getRankNumber(a) - getRankNumber(b));
      const mascRanked = masc.filter(a => getRankNumber(a) !== null).sort((a, b) => getRankNumber(a) - getRankNumber(b));

      const femUnranked = fem.filter(a => getRankNumber(a) === null);
      const mascUnranked = masc.filter(a => getRankNumber(a) === null);

      const has2Fem = femRanked.length >= 2;
      const has2Masc = mascRanked.length >= 2;
      const isComplete = has2Fem && has2Masc;

      // Pontuação CBT oficial apenas para equipes com pré-requisitos completos (2F + 2M ranqueados)
      let somaRankings = null;
      if (isComplete) {
        somaRankings = getRankNumber(femRanked[0]) + getRankNumber(femRanked[1]) + getRankNumber(mascRanked[0]) + getRankNumber(mascRanked[1]);
      }

      const totalRanked = femRanked.length + mascRanked.length;
      const hasPoints = totalRanked > 0;
      const seedAnoAnterior = fed.seed || 999;
      return {
        id: fed.id,
        uf: fed.uf,
        nome: fed.nome,
        sigla: fed.sigla,
        imagem: fed.imagem || `assets/federations/${fed.id}.png`,
        cor: fed.cor || '#028090',
        totalAtletas: aths.length,
        femTotal: fem.length,
        mascTotal: masc.length,
        femRankedCount: femRanked.length,
        mascRankedCount: mascRanked.length,
        isComplete,
        hasPoints,
        has2Fem,
        has2Masc,
        somaRankings,
        seedAnoAnterior,
        fem1: femRanked[0] || femUnranked[0] || null,
        fem2: femRanked[1] || femUnranked[1] || null,
        masc1: mascRanked[0] || mascUnranked[0] || null,
        masc2: mascRanked[1] || mascUnranked[1] || null,
        totalRanked
      };
    });

    list.sort((a, b) => {
      // 1º: Equipes que atendem aos pré-requisitos completos (2F + 2M ranqueados) ordenadas pela menor soma de rankings
      if (a.isComplete && !b.isComplete) return -1;
      if (!a.isComplete && b.isComplete) return 1;
      if (a.isComplete && b.isComplete) {
        if (a.somaRankings !== b.somaRankings) {
          return a.somaRankings - b.somaRankings;
        }
        return a.seedAnoAnterior - b.seedAnoAnterior;
      }

      // 2º: Estados sem os pré-requisitos completos (desempate pelo ano anterior)
      if (a.seedAnoAnterior !== b.seedAnoAnterior) {
        return a.seedAnoAnterior - b.seedAnoAnterior;
      }
      return a.nome.localeCompare(b.nome, 'pt-BR');
    });

    return list;
  }

  getCategorySeeds(categoryId) {
    const feds = this.getCategoryParticipatingFeds(categoryId);
    const numByes = Math.max(0, 32 - feds.length);
    const rankedList = this.calculateCategorySeeds(categoryId);
    // APENAS estados que possuem os pré-requisitos completos (2 homens e 2 mulheres ranqueados na CBT)
    // podem ser cabeças de chave oficiais
    const completeList = rankedList.filter(item => item.isComplete && feds.some(f => f.id === item.id));
    const headCount = Math.min(6, completeList.length);
    const topHeads = completeList.slice(0, headCount);
    const drawnSeeds = this.getCategoryDrawnSeeds(categoryId);
    const partIds = feds.map(f => f.id);

    const maxSlots = Math.max(6, numByes, completeList.length);
    const seeds = [];
    const usedIds = new Set();

    for (let pos = 1; pos <= maxSlots; pos++) {
      let targetFedId = null;

      // 1. Se foi definido/alterado manualmente para este slot (inclusive em congresso técnico)
      if (drawnSeeds[pos]) {
        targetFedId = drawnSeeds[pos];
      } else if (pos <= headCount) {
        // 2. Se for vaga oficial CBT por pré-requisitos completos (2M + 2F)
        const cbtFedId = topHeads[pos - 1]?.id || null;
        // Se este estado oficial foi explicitamente alocado em outro slot, não duplica aqui
        const isDrawnInOtherSlot = cbtFedId && Object.entries(drawnSeeds).some(([k, v]) => Number(k) !== pos && v === cbtFedId);
        if (!isDrawnInOtherSlot) {
          targetFedId = cbtFedId;
        }
      }

      if (targetFedId && partIds.includes(targetFedId) && !usedIds.has(targetFedId)) {
        seeds.push(targetFedId);
        usedIds.add(targetFedId);
      } else {
        seeds.push(null);
      }
    }

    return seeds;
  }

  getCategoryByes(categoryId) {
    if (!this.state.categoryByes) {
      this.state.categoryByes = {};
    }
    if (Array.isArray(this.state.categoryByes[categoryId])) {
      return this.state.categoryByes[categoryId];
    }
    return [];
  }

  syncCategoryByesFromSeeds(categoryId, updateBracket = true) {
    if (this.state.categoryByesCleared) {
      delete this.state.categoryByesCleared[categoryId];
    }

    const byes = this.getCategoryByes(categoryId);
    if (!this.state.categoryByes) {
      this.state.categoryByes = {};
    }
    this.state.categoryByes[categoryId] = byes;

    if (updateBracket) {
      const feds = this.getCategoryParticipatingFeds(categoryId);
      this.state.brackets[categoryId] = createGraphBracket(feds, categoryId, byes);
      this.save(true, `BYEs da categoria ${categoryId} atualizados`);
    }
    return byes;
  }

  clearCategoryByes(categoryId) {
    if (!this.state.categoryByesCleared) {
      this.state.categoryByesCleared = {};
    }
    this.state.categoryByesCleared[categoryId] = true;

    if (!this.state.categoryByes) {
      this.state.categoryByes = {};
    }
    this.state.categoryByes[categoryId] = [];

    if (this.state.categoryDrawnSeeds && this.state.categoryDrawnSeeds[categoryId]) {
      this.state.categoryDrawnSeeds[categoryId] = {};
    }

    const feds = this.getCategoryParticipatingFeds(categoryId);
    this.state.brackets[categoryId] = createGraphBracket(feds, categoryId, []);
    this.save(true, `BYEs e confrontos da categoria ${categoryId} limpos`);
    return [];
  }

  setCategoryParticipatingFeds(categoryId, fedIds) {
    if (!this.state.categoryParticipants) {
      this.state.categoryParticipants = {};
    }
    this.state.categoryParticipants[categoryId] = fedIds;
    
    if (this.state.categoryByesCleared) {
      delete this.state.categoryByesCleared[categoryId];
    }

    const feds = this.getCategoryParticipatingFeds(categoryId);
    const byes = this.getCategoryByes(categoryId);
    this.state.brackets[categoryId] = createGraphBracket(feds, categoryId, byes);
    this.save(true, `Participantes da categoria ${categoryId} atualizados`);
    return feds;
  }

  setCategoryByes(categoryId, byeFedIds, updateBracket = true) {
    if (!this.state.categoryByes) {
      this.state.categoryByes = {};
    }

    if (!byeFedIds || byeFedIds.length === 0) {
      return this.clearCategoryByes(categoryId);
    }

    if (this.state.categoryByesCleared) {
      delete this.state.categoryByesCleared[categoryId];
    }

    this.state.categoryByes[categoryId] = byeFedIds;

    // Sincroniza também no categoryDrawnSeeds para que qualquer alteração de slot reflita nos Cabeças de Chave
    if (!this.state.categoryDrawnSeeds) {
      this.state.categoryDrawnSeeds = {};
    }
    if (!this.state.categoryDrawnSeeds[categoryId]) {
      this.state.categoryDrawnSeeds[categoryId] = {};
    }
    if (Array.isArray(byeFedIds)) {
      byeFedIds.forEach((fedId, idx) => {
        const slotPos = idx + 1;
        if (fedId) {
          this.state.categoryDrawnSeeds[categoryId][slotPos] = fedId;
        } else {
          delete this.state.categoryDrawnSeeds[categoryId][slotPos];
        }
      });
    }
    
    if (updateBracket) {
      const feds = this.getCategoryParticipatingFeds(categoryId);
      this.state.brackets[categoryId] = createGraphBracket(feds, categoryId, byeFedIds);
      const actionSummary = `BYEs da categoria ${categoryId} atualizados`;
      this.save(true, actionSummary);
    }
  }

  getCategoryDrawnSeeds(categoryId) {
    if (!this.state.categoryDrawnSeeds) {
      this.state.categoryDrawnSeeds = {};
    }
    return this.state.categoryDrawnSeeds[categoryId] || {};
  }

  setCategoryDrawnSeed(categoryId, slotIndex, fedId) {
    if (this.state.categoryByesCleared) {
      delete this.state.categoryByesCleared[categoryId];
    }

    if (!this.state.categoryDrawnSeeds) {
      this.state.categoryDrawnSeeds = {};
    }
    if (!this.state.categoryDrawnSeeds[categoryId]) {
      this.state.categoryDrawnSeeds[categoryId] = {};
    }

    if (fedId) {
      // Se já estava em outro slot nesta categoria, remove do slot anterior para não duplicar
      Object.keys(this.state.categoryDrawnSeeds[categoryId]).forEach(key => {
        if (Number(key) !== Number(slotIndex) && this.state.categoryDrawnSeeds[categoryId][key] === fedId) {
          delete this.state.categoryDrawnSeeds[categoryId][key];
        }
      });
      this.state.categoryDrawnSeeds[categoryId][slotIndex] = fedId;
    } else {
      delete this.state.categoryDrawnSeeds[categoryId][slotIndex];
    }
    
    // Atualiza imediatamente os BYEs e o chaveamento
    const byes = this.getCategoryByes(categoryId);
    if (!this.state.categoryByes) {
      this.state.categoryByes = {};
    }
    this.state.categoryByes[categoryId] = byes;

    const feds = this.getCategoryParticipatingFeds(categoryId);
    this.state.brackets[categoryId] = createGraphBracket(feds, categoryId, byes);

    const actionSummary = fedId
      ? `Cabeça de chave #${slotIndex} da categoria ${categoryId} definido como ${fedId}`
      : `Vaga #${slotIndex} de cabeça de chave da categoria ${categoryId} liberada`;

    this.save(true, actionSummary);
    return byes;
  }

  getGames(categoryId = 'prof') {
    const byes = this.getCategoryByes(categoryId);
    const feds = this.getCategoryParticipatingFeds(categoryId);

    if (!this.state.brackets[categoryId]) {
      this.state.brackets[categoryId] = createGraphBracket(feds, categoryId, byes);
      this.save(false);
    }
    return this.state.brackets[categoryId];
  }

  getAllGames() {
    const list = [];
    Object.keys(this.state.brackets).forEach(catId => {
      list.push(...this.state.brackets[catId]);
    });
    return list;
  }

  // ==========================================
  // CHAVEAMENTO & RESULTADOS
  // ==========================================
  generateBracket(categoryId, shuffle = false) {
    let feds = [...this.getCategoryParticipatingFeds(categoryId)];
    if (shuffle) {
      // Embaralha não-cabeças de chave (seeds 1 a 4 mantêm posições relativas)
      const top4 = feds.filter(f => f.seed && f.seed <= 4);
      const others = feds.filter(f => !f.seed || f.seed > 4);
      for (let i = others.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [others[i], others[j]] = [others[j], others[i]];
      }
      feds = [...top4, ...others];
    }
    this.state.brackets[categoryId] = createGraphBracket(feds, categoryId, this.getCategoryByes(categoryId));
    this.save();
    return this.state.brackets[categoryId];
  }

  clearCategoryResults(categoryId) {
    const games = this.getGames(categoryId);
    normalizeCategoryGames(games);
    games.forEach(g => {
      g.is_bye = false;
      g.bye_slot = null;
      g.vitorias_a = 0; g.vitorias_b = 0;
      g.placar_a = 0; g.placar_b = 0;
      g.placar_confronto = '';
      g.placar_jogo1 = ''; g.resultado_jogo1 = null;
      g.placar_jogo2 = ''; g.resultado_jogo2 = null;
      g.placar_jogo3 = ''; g.resultado_jogo3 = null;
      g.vencedor_id = null; g.perdedor_id = null;
      if (g.fase === '1ª Fase' || /^C([1-9]|1[0-6])$/.test(g.code || '')) {
        g.status = (g.lado_a && g.lado_b) ? 'em espera' : 'aguardando';
      } else {
        g.lado_a = null;
        g.lado_b = null;
        g.status = 'aguardando';
      }
    });
    this.save(true, `Resultados da categoria ${categoryId} limpos`);
    return { success: true, message: 'Todos os resultados foram limpos!' };
  }

  recordMatchResult(categoryId, gameCode, resultData, customSummary = null) {
    const games = this.getGames(categoryId);
    const targetGame = games.find(g => g.code === gameCode);
    if (!targetGame) return { success: false, message: 'Jogo não encontrado' };

    // Guarda no stack de desfazer
    this.undoStack.push({
      action: 'match_result',
      categoryId,
      gameCode,
      snapshot: JSON.parse(JSON.stringify(targetGame))
    });

    const res = propagateMatchResult(games, gameCode, resultData);
    if (res.success) {
      const teamAName = targetGame.lado_a?.uf || 'A';
      const teamBName = targetGame.lado_b?.uf || 'B';
      let summary = customSummary || `Confronto ${gameCode} atualizado (${teamAName} vs ${teamBName})`;
      if (!customSummary && res.winnerPropagated) {
        summary += ` • Vencedor ${res.winnerPropagated.team} avançou para ${res.winnerPropagated.code}!`;
      }
      this.save(true, summary);
    }
    return res;
  }

  undoLastAction() {
    if (this.undoStack.length === 0) {
      return { success: false, message: 'Nenhuma ação recente para desfazer.' };
    }

    const last = this.undoStack.pop();
    if (last.action === 'match_result') {
      const games = this.getGames(last.categoryId);
      const res = revertMatchResult(games, last.gameCode, last.snapshot);
      if (res.success) {
        this.save();
        return { success: true, message: `Resultado do jogo ${last.gameCode} desfeito com sucesso!` };
      }
    }
    return { success: false, message: 'Não foi possível reverter a ação.' };
  }

  // ==========================================
  // EDIÇÃO DE CONFRONTOS DA 1ª RODADA E BYES
  // ==========================================
  updateFirstRoundMatch(categoryId, gameCode, teamAId, teamBId, isBye, byeSlot = 'B') {
    const rawIdA = typeof teamAId === 'object' ? teamAId?.id : teamAId;
    const rawIdB = typeof teamBId === 'object' ? teamBId?.id : teamBId;
    const games = this.getGames(categoryId);
    const isByeA = rawIdA === 'BYE' || rawIdA === 'bye';
    const isByeB = rawIdB === 'BYE' || rawIdB === 'bye';
    const isActuallyBye = Boolean(isBye || isByeA || isByeB);
    const effectiveByeSlot = isByeA ? 'A' : (isByeB ? 'B' : (byeSlot === 'A' ? 'A' : (byeSlot === 'B' ? 'B' : ((rawIdA && !rawIdB) ? 'B' : ((!rawIdA && rawIdB) ? 'A' : 'B')))));

    const teamA = (rawIdA && !isByeA) ? this.getFederation(rawIdA) : null;
    const teamB = (rawIdB && !isByeB) ? this.getFederation(rawIdB) : null;

    const oldGame = games.find(g => g.code === gameCode);
    const wasBye = oldGame ? oldGame.is_bye : false;
    const oldTeamA = oldGame ? oldGame.lado_a : null;
    const oldTeamB = oldGame ? oldGame.lado_b : null;

    const res = updateFirstRoundMatch(games, gameCode, teamA, teamB, isActuallyBye, effectiveByeSlot);
    if (res.success) {
      let byesList = [...this.getCategoryByes(categoryId)];
      
      let oldTeamId = null;
      if (wasBye) oldTeamId = (oldTeamB && oldTeamB.id === 'bye') ? oldTeamA?.id : oldTeamB?.id;
      if (!oldTeamId && wasBye) oldTeamId = oldTeamA?.id; // fallback
      
      let newTeamId = null;
      if (isActuallyBye) newTeamId = (effectiveByeSlot === 'B') ? teamA?.id : teamB?.id;
      
      if (wasBye && isActuallyBye) {
        // Swap while preserving rank
        if (oldTeamId && newTeamId && oldTeamId !== newTeamId) {
          let idx = byesList.indexOf(oldTeamId);
          if (idx !== -1) byesList[idx] = newTeamId;
          else byesList.push(newTeamId);
        }
      } else {
        if (wasBye && oldTeamId) byesList = byesList.filter(id => id !== oldTeamId);
        if (isActuallyBye && newTeamId && !byesList.includes(newTeamId)) byesList.push(newTeamId);
      }
      
      if (!this.state.categoryByes) this.state.categoryByes = {};
      this.state.categoryByes[categoryId] = byesList;

      this.save(true, `Confronto ${gameCode} atualizado pela Arbitragem`);
    }
    return res;
  }

  // Atualiza diretamente uma das equipes (lado A ou lado B) de qualquer confronto
  updateMatchTeamSlot(categoryId, gameCode, slot = 'A', newTeamId = '') {
    const games = this.getGames(categoryId);
    const game = games.find(g => g.code === gameCode);
    if (!game) return { success: false, message: 'Jogo não encontrado.' };

    const isByeChosen = newTeamId === 'BYE' || newTeamId === 'bye';
    const newTeam = (newTeamId && !isByeChosen) ? this.getFederation(newTeamId) : null;

    if (isFirstRoundGame(game)) {
      const currentTeamAId = slot === 'A' ? (isByeChosen ? null : (newTeam?.id || null)) : game.lado_a?.id;
      const currentTeamBId = slot === 'B' ? (isByeChosen ? null : (newTeam?.id || null)) : game.lado_b?.id;
      const isBye = isByeChosen;
      const byeSlot = isByeChosen ? slot : 'B';
      return this.updateFirstRoundMatch(categoryId, gameCode, currentTeamAId, currentTeamBId, isBye, byeSlot);
    }

    const oldWinnerId = game.vencedor_id;
    const oldLoserId = game.perdedor_id;

    // Para fases seguintes (Oitavas, Quartas, Semis, Finais, Repescagem)
    if (slot === 'A') {
      game.lado_a = isByeChosen ? null : newTeam;
      if (isByeChosen) {
        game.is_bye = true;
        game.bye_slot = 'A';
        game.vencedor_id = game.lado_b?.id || null;
        game.perdedor_id = null;
        game.status = game.vencedor_id ? 'encerrado' : 'aguardando';
      }
    } else {
      game.lado_b = isByeChosen ? null : newTeam;
      if (isByeChosen) {
        game.is_bye = true;
        game.bye_slot = 'B';
        game.vencedor_id = game.lado_a?.id || null;
        game.perdedor_id = null;
        game.status = game.vencedor_id ? 'encerrado' : 'aguardando';
      }
    }

    if (!isByeChosen && game.is_bye) {
      if ((slot === 'A' && game.bye_slot === 'A') || (slot === 'B' && game.bye_slot === 'B')) {
        game.is_bye = false;
        game.bye_slot = null;
        game.vencedor_id = null;
        game.perdedor_id = null;
      } else {
        // Atualizou o time ativo do confronto que já possui BYE no outro lado
        const activeTeam = game.bye_slot === 'A' ? game.lado_b : game.lado_a;
        game.vencedor_id = activeTeam?.id || null;
        game.perdedor_id = null;
        game.status = game.vencedor_id ? 'encerrado' : 'aguardando';
      }
    }

    if (!game.is_bye && game.status !== 'encerrado') {
      game.status = (game.lado_a && game.lado_b) ? 'em espera' : 'aguardando';
    }

    if (oldWinnerId && oldWinnerId !== game.vencedor_id) {
      clearPostFirstRoundPropagation(games, game, oldWinnerId, oldLoserId);
    }
    if (game.is_bye && game.vencedor_id) {
      propagatePostFirstRoundFrom(games, game);
    }

    applyStructuralByes(games);
    this.save();
    return { success: true, game };
  }

  // Atualiza ambos os lados de um confronto manualmente e propaga BYEs/vencedores em fases pós-1ª Fase
  updateMatchTeams(categoryId, gameCode, teamAId = null, teamBId = null) {
    const games = this.getGames(categoryId);
    const game = games.find(g => g.code === gameCode);
    if (!game) return { success: false, message: 'Jogo não encontrado.' };

    const isByeA = teamAId === 'BYE' || teamAId === 'bye';
    const isByeB = teamBId === 'BYE' || teamBId === 'bye';
    const isByeMatch = isByeA || isByeB;
    const effectiveByeSlot = isByeA ? 'A' : (isByeB ? 'B' : 'B');

    if (isFirstRoundGame(game)) {
      return this.updateFirstRoundMatch(
        categoryId,
        gameCode,
        isByeA ? null : (teamAId || null),
        isByeB ? null : (teamBId || null),
        isByeMatch,
        effectiveByeSlot
      );
    }

    const oldWinnerId = game.vencedor_id;
    const oldLoserId = game.perdedor_id;
    const teamA = (!isByeA && teamAId) ? this.getFederation(teamAId) : null;
    const teamB = (!isByeB && teamBId) ? this.getFederation(teamBId) : null;

    if (isByeMatch) {
      const nextWinId = effectiveByeSlot === 'B' ? (teamA?.id || null) : (teamB?.id || null);
      if (oldWinnerId && oldWinnerId !== nextWinId) {
        clearPostFirstRoundPropagation(games, game, oldWinnerId, oldLoserId);
      }
      if (oldLoserId) {
        clearPostFirstRoundPropagation(games, game, null, oldLoserId);
      }
      game.is_bye = true;
      game.bye_slot = effectiveByeSlot;
      game.lado_a = effectiveByeSlot === 'A' ? null : teamA;
      game.lado_b = effectiveByeSlot === 'B' ? null : teamB;
      game.vencedor_id = nextWinId;
      game.perdedor_id = null;
      game.vitorias_a = 0;
      game.vitorias_b = 0;
      game.resultado_jogo1 = null; game.placar_jogo1 = '';
      game.resultado_jogo2 = null; game.placar_jogo2 = '';
      game.resultado_jogo3 = null; game.placar_jogo3 = '';
      game.status = game.vencedor_id ? 'encerrado' : 'aguardando';

      if (game.vencedor_id) {
        propagatePostFirstRoundFrom(games, game);
      }
    } else {
      const prevA = game.lado_a?.id || null;
      const prevB = game.lado_b?.id || null;
      const nextA = teamA?.id || null;
      const nextB = teamB?.id || null;

      game.is_bye = false;
      game.bye_slot = null;
      game.lado_a = teamA;
      game.lado_b = teamB;

      if (!teamA || !teamB || prevA !== nextA || prevB !== nextB) {
        if (oldWinnerId || oldLoserId) {
          clearPostFirstRoundPropagation(games, game, oldWinnerId, oldLoserId);
        }
        // Se alguma equipe foi alterada ou removida, limpa o placar/resultado anterior desse confronto
        game.vencedor_id = null;
        game.perdedor_id = null;
        game.vitorias_a = 0;
        game.vitorias_b = 0;
        game.placar_a = 0;
        game.placar_b = 0;
        game.placar_confronto = '';
        game.resultado_jogo1 = null; game.placar_jogo1 = '';
        game.resultado_jogo2 = null; game.placar_jogo2 = '';
        game.resultado_jogo3 = null; game.placar_jogo3 = '';
        game.status = (teamA && teamB) ? 'em espera' : 'aguardando';
      }
    }

    applyStructuralByes(games);
    this.save();
    return { success: true, game };
  }

  // Define qualquer confronto como BYE / Vaga Livre (e avança automaticamente nas fases após a 1ª Fase)
  setMatchAsBye(categoryId, gameCode, winningSide = 'A') {
    const games = this.getGames(categoryId);
    const game = games.find(g => g.code === gameCode);
    if (!game) return { success: false, message: 'Jogo não encontrado.' };

    const winTeam = winningSide === 'B' ? game.lado_b : game.lado_a;
    if (!winTeam) return { success: false, message: 'Nenhuma equipe selecionada para avançar.' };

    const oldWinnerId = game.vencedor_id;
    const oldLoserId = game.perdedor_id;

    game.is_bye = true;
    game.bye_slot = winningSide === 'B' ? 'A' : 'B';
    if (winningSide === 'B') game.lado_a = null;
    else game.lado_b = null;
    game.status = 'encerrado';
    game.vencedor_id = winTeam.id;
    game.perdedor_id = null;
    game.vitorias_a = 0;
    game.vitorias_b = 0;
    game.resultado_jogo1 = null;
    game.placar_jogo1 = '';
    game.resultado_jogo2 = null;
    game.placar_jogo2 = '';
    game.resultado_jogo3 = null;
    game.placar_jogo3 = '';

    if ((oldWinnerId && oldWinnerId !== winTeam.id) || oldLoserId) {
      clearPostFirstRoundPropagation(games, game, oldWinnerId !== winTeam.id ? oldWinnerId : null, oldLoserId);
    }
    propagatePostFirstRoundFrom(games, game);
    applyStructuralByes(games);

    this.save();
    return { success: true, game, winTeam };
  }

  saveAllFirstRoundMatchups(categoryId, matchups) {
    const games = this.getGames(categoryId);

    // Salva snapshot para undo caso necessário
    const isFirstRoundCode = (g) => g.fase === '1ª Fase' || /^C([1-9]|1[0-6])$/.test(g.code || '');
    const r32Games = games.filter(isFirstRoundCode);
    this.undoStack.push({
      action: 'config_first_round',
      categoryId,
      snapshot: JSON.parse(JSON.stringify(r32Games))
    });

    let byesList = [...this.getCategoryByes(categoryId)];
    
    // Map existing BYE games to their active team IDs so we know who to replace
    const oldByesMap = {};
    const r32GamesForMap = games.filter(isFirstRoundCode);
    r32GamesForMap.forEach(g => {
      if (g.is_bye) {
        let teamId = (g.lado_b && g.lado_b.id === 'bye') ? g.lado_a?.id : g.lado_b?.id;
        if (!teamId) teamId = g.lado_a?.id;
        oldByesMap[g.code] = teamId;
      }
    });

    for (const item of matchups) {
      const isByeA = item.teamAId === 'bye' || item.teamAId === 'BYE';
      const isByeB = item.teamBId === 'bye' || item.teamBId === 'BYE';
      const isBye = Boolean(item.isBye || isByeA || isByeB);
      const byeSlot = item.byeSlot || (isByeA ? 'A' : 'B');
      const teamA = (isBye && byeSlot === 'A') ? null : (item.teamAId && !isByeA ? this.getFederation(item.teamAId) : null);
      const teamB = (isBye && byeSlot === 'B') ? null : (item.teamBId && !isByeB ? this.getFederation(item.teamBId) : null);
      
      const oldTeamId = oldByesMap[item.code];
      let newTeamId = null;
      if (isBye) newTeamId = (byeSlot === 'B') ? item.teamAId : item.teamBId;
      
      if (oldTeamId && isBye) {
        if (newTeamId && oldTeamId !== newTeamId) {
          let idx = byesList.indexOf(oldTeamId);
          if (idx !== -1) byesList[idx] = newTeamId;
          else byesList.push(newTeamId);
        }
      } else {
        if (oldTeamId) byesList = byesList.filter(id => id !== oldTeamId);
        if (isBye && newTeamId && !byesList.includes(newTeamId)) byesList.push(newTeamId);
      }
      
      updateFirstRoundMatch(games, item.code, teamA, teamB, isBye, byeSlot);
    }

    if (!this.state.categoryByes) this.state.categoryByes = {};
    this.state.categoryByes[categoryId] = byesList;

    this.save(true, 'Chaveamento da 1ª rodada atualizado pela Arbitragem');
    return { success: true, message: 'Chaveamento da 1ª rodada atualizado com sucesso!' };
  }

  // ==========================================
  // PROGRAMAÇÃO / AGENDAMENTO
  // ==========================================
  scheduleMatch(categoryId, gameCode, courtId, timeStr) {
    const games = this.getGames(categoryId);
    const game = games.find(g => g.code === gameCode);
    if (!game) return { success: false, message: 'Jogo não encontrado.' };

    // Validação 1: Jogo precisa ter os 2 lados definidos
    if (!game.lado_a || !game.lado_b) {
      return {
        success: false,
        message: 'Apenas jogos com as duas equipes definidas podem ser agendados.'
      };
    }

    // Validação 2: Equipe não pode jogar em duas quadras no mesmo horário
    if (courtId && timeStr) {
      const allActive = this.getAllGames();
      const conflict = allActive.find(g => {
        if (g.code === gameCode) return false;
        if (g.horario === timeStr) {
          const sameTeamA = (g.lado_a?.id === game.lado_a.id || g.lado_b?.id === game.lado_a.id);
          const sameTeamB = (g.lado_a?.id === game.lado_b.id || g.lado_b?.id === game.lado_b.id);
          return sameTeamA || sameTeamB;
        }
        return false;
      });

      if (conflict) {
        return {
          success: false,
          message: `Conflito de horário! Uma das equipes (${conflict.lado_a?.sigla} ou ${conflict.lado_b?.sigla}) já está jogando às ${timeStr} na ${this.getCourtName(conflict.quadra_id)}.`
        };
      }
    }

    game.quadra_id = courtId || null;
    game.horario = timeStr || null;
    if (game.status === 'aguardando' && game.lado_a && game.lado_b) {
      game.status = 'em espera';
    }

    this.save(true, `Confronto ${gameCode} agendado para ${timeStr || 'horário livre'} na ${this.getCourtName(courtId)}`);
    return { success: true, game };
  }

  setGameStatus(categoryId, gameCode, status) {
    const games = this.getGames(categoryId);
    const game = games.find(g => g.code === gameCode);
    if (game) {
      game.status = status;
      this.save();
      return true;
    }
    return false;
  }

  getCourtName(courtId) {
    const c = this.state.courts.find(item => item.id === courtId);
    return c ? c.nome : 'Quadra não definida';
  }

  // ==========================================
  // ESCALAÇÃO DE ATLETAS POR CONFRONTO
  // ==========================================
  saveGameLineup(categoryId, gameCode, lineup) {
    const games = this.getGames(categoryId);
    const game = games.find(g => g.code === gameCode);
    if (!game) return { success: false, message: 'Jogo não encontrado.' };

    game.escalacao = lineup;
    this.save(true, `Escalação do confronto ${gameCode} atualizada`);
    return { success: true, message: 'Escalação salva com sucesso!' };
  }

  clearGameLineup(categoryId, gameCode) {
    const games = this.getGames(categoryId);
    const game = games.find(g => g.code === gameCode);
    if (!game) return { success: false, message: 'Jogo não encontrado.' };

    game.escalacao = null;
    this.save(true, `Escalação do confronto ${gameCode} removida`);
    return { success: true, message: 'Escalação removida com sucesso!' };
  }

  getGameLineup(categoryId, gameCode) {
    const games = this.getGames(categoryId);
    const game = games.find(g => g.code === gameCode);
    return game?.escalacao || null;
  }

  // ==========================================
  // VALIDAÇÕES DE ATLETA
  // ==========================================
  checkAthleteConflict(nome, equipeId, categoryId, currentAthleteId = null) {
    const athletes = this.state.athletes || [];
    const normalizedName = nome.trim().toLowerCase();

    // Regra: Um atleta não pode representar 2 equipes na mesma categoria
    for (const ath of athletes) {
      if (currentAthleteId && ath.id === currentAthleteId) continue;
      if (ath.nome.trim().toLowerCase() === normalizedName) {
        if (ath.equipe_id !== equipeId && ath.categorias.includes(categoryId)) {
          const otherFed = this.getFederation(ath.equipe_id);
          return {
            hasConflict: true,
            message: `O atleta "${nome}" já está inscrito na mesma categoria (${categoryId}) representando a equipe ${otherFed?.nome || ath.equipe_id}!`
          };
        }
      }
    }
    return { hasConflict: false };
  }

  addAthlete(athlete) {
    if (!this.state.athletes) this.state.athletes = [];
    const newAth = {
      id: 'ath_' + Date.now() + '_' + Math.random().toString(36).substr(2, 4),
      nome: athlete.nome.trim(),
      equipe_id: athlete.equipe_id,
      uf: athlete.uf || (athlete.equipe_id ? athlete.equipe_id.toUpperCase() : ''),
      cbt_id: athlete.cbt_id || '',
      idade: athlete.idade || null,
      genero: String(athlete.genero || '').toUpperCase().startsWith('F') ? 'Feminino' : 'Masculino',
      funcao: athlete.funcao || null,
      is_capitao: Boolean(athlete.is_capitao || athlete.funcao === 'Capitão'),
      categorias: athlete.categorias || []
    };
    this.state.athletes.push(newAth);
    this.save();
    return newAth;
  }

  updateAthlete(id, data) {
    const ath = this.state.athletes.find(a => a.id === id);
    if (ath) {
      Object.assign(ath, data);
      this.save();
      return ath;
    }
    return null;
  }

  deleteAthlete(id) {
    this.state.athletes = this.state.athletes.filter(a => a.id !== id);
    this.save();
  }

  setAthletes(athletes) {
    this.state.athletes = athletes;
    this.save(true, 'Relação de atletas atualizada');
  }

  resetAthletesToOfficialCBT() {
    this.state.athletes = JSON.parse(JSON.stringify(INITIAL_ATHLETES));
    this.state._athletes_version = CBT_OFFICIAL_ATHLETES_VERSION;
    this.save(true, 'Base oficial de atletas do Tênis Integrado CBT restaurada');
    return this.state.athletes;
  }

  bulkImportAthletes(lines, defaultEquipeId = null) {
    let imported = 0;
    let conflicts = 0;
    if (!this.state.athletes) this.state.athletes = [];

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line || line.startsWith('#') || line.toLowerCase().startsWith('nome') || line.toLowerCase().startsWith('atleta')) continue;

      // Suporta separadores tab, ponto-e-vírgula, vírgula ou pipe
      let parts = line.includes('\t') ? line.split('\t') : (line.includes(';') ? line.split(';') : (line.includes('|') ? line.split('|') : line.split(',')));
      parts = parts.map(p => p.trim()).filter(Boolean);
      if (parts.length === 0) continue;

      let nome = parts[0];
      let equipeId = defaultEquipeId;
      let cats = [];
      let cbtId = '';

      // Tenta detectar se a primeira coluna é um número ou ID CBT (ex: 1, 2 ou CBT-1234)
      if (/^\d+$/.test(nome) && parts.length > 1) {
        nome = parts[1];
        parts = [nome, ...parts.slice(2)];
      }

      // Procura por UF ou Sigla de Federação nas colunas
      for (let i = 1; i < parts.length; i++) {
        const p = parts[i];
        if (p.toUpperCase().startsWith('CBT-')) {
          cbtId = p.toUpperCase();
          continue;
        }
        const fedMatch = this.state.federations.find(f => 
          f.uf.toLowerCase() === p.toLowerCase() || 
          f.sigla.toLowerCase() === p.toLowerCase() ||
          f.id.toLowerCase() === p.toLowerCase() ||
          f.nome.toLowerCase() === p.toLowerCase()
        );
        if (fedMatch) {
          equipeId = fedMatch.id;
          continue;
        }

        // Tenta mapear categoria
        const pNorm = p.toLowerCase().replace(/[^a-z0-9]/g, '');
        if (pNorm.includes('prof') || pNorm === 'pro') cats.push('prof');
        else if (pNorm === 'cata' || pNorm === 'a') cats.push('cat_a');
        else if (pNorm === 'catb' || pNorm === 'b') cats.push('cat_b');
        else if (pNorm === 'catc' || pNorm === 'c') cats.push('cat_c');
        else if (pNorm.includes('sub12') || pNorm.includes('12')) cats.push('sub12');
        else if (pNorm.includes('sub14') || pNorm.includes('14')) cats.push('sub14');
        else if (pNorm.includes('sub16') || pNorm.includes('16')) cats.push('sub16');
        else if (pNorm.includes('sub18') || pNorm.includes('18')) cats.push('sub18');
        else if (pNorm.includes('40') || pNorm.includes('master40')) cats.push('master40');
        else if (pNorm.includes('50') || pNorm.includes('master50')) cats.push('master50');
        else if (pNorm.includes('60') || pNorm.includes('master60')) cats.push('master60');
      }

      if (cats.length === 0) cats = ['prof'];
      if (!equipeId) equipeId = defaultEquipeId;

      if (nome && equipeId) {
        // Verifica se já existe atleta com o mesmo nome nessa equipe
        const existing = this.state.athletes.find(a => 
          a.nome.toLowerCase() === nome.toLowerCase() && a.equipe_id === equipeId
        );
        if (existing) {
          existing.categorias = Array.from(new Set([...(existing.categorias || []), ...cats]));
          if (cbtId) existing.cbt_id = cbtId;
        } else {
          this.state.athletes.push({
            id: 'ath_' + Date.now() + '_' + Math.random().toString(36).substr(2, 4),
            nome,
            equipe_id: equipeId,
            categorias: cats,
            cbt_id: cbtId || `CBT-${Math.floor(10000 + Math.random() * 90000)}`
          });
        }
        imported++;
      }
    }

    this.save(true, `${imported} atletas importados do Tênis Integrado CBT`);
    return { imported, conflicts };
  }

  // ==========================================
  // CONFIGURAÇÃO DO TORNEIO
  // ==========================================
  updateTournament(data) {
    Object.assign(this.state.tournament, data);
    this.save();
  }

  toggleCategory(catId, ativa) {
    const cat = this.state.categories.find(c => c.id === catId);
    if (cat) {
      cat.ativa = ativa;
      this.save();
    }
  }

  updatePointsTable(newTable) {
    this.state.pointsTable = { ...DEFAULT_POINTS_TABLE, ...this.state.pointsTable, ...newTable };
    this.save();
  }

  restoreDefaultPointsTable() {
    this.state.pointsTable = JSON.parse(JSON.stringify(DEFAULT_POINTS_TABLE));
    this.save();
    return this.state.pointsTable;
  }

  updateCourts(courts) {
    this.state.courts = courts;
    this.save();
  }

  clearAllClassificationsAndBrackets() {
    const categories = this.getCategories();
    
    if (!this.state.brackets) this.state.brackets = {};
    if (!this.state.categoryByes) this.state.categoryByes = {};
    if (!this.state.categoryDrawnSeeds) this.state.categoryDrawnSeeds = {};

    categories.forEach(cat => {
      const partFeds = this.getCategoryParticipatingFeds(cat.id);
      this.state.brackets[cat.id] = createGraphBracket(partFeds, cat.id, []);
      this.state.categoryByes[cat.id] = [];
      this.state.categoryDrawnSeeds[cat.id] = {};
    });

    this.undoStack = [];
    this.save(true, 'Todas as classificações foram limpas e as categorias preparadas para montagem manual');
    return true;
  }

  clearCategoryMatchups(categoryId) {
    const partFeds = this.getCategoryParticipatingFeds(categoryId);
    if (!this.state.brackets) this.state.brackets = {};
    if (!this.state.categoryByes) this.state.categoryByes = {};
    if (!this.state.categoryDrawnSeeds) this.state.categoryDrawnSeeds = {};

    this.state.brackets[categoryId] = createGraphBracket(partFeds, categoryId, []);
    this.state.categoryByes[categoryId] = [];
    this.state.categoryDrawnSeeds[categoryId] = {};

    this.save(true, `Confrontos da categoria ${categoryId} limpos para montagem manual`);
    return { success: true };
  }

  // Limpa apenas os confrontos após a 1ª Fase (Oitavas, Quartas, Semis, Finais e Chaves Reversas) para montagem manual, preservando C1..C16
  clearPostFirstRoundMatchups(categoryId) {
    const games = this.getGames(categoryId);
    if (!Array.isArray(games)) return { success: false, message: 'Categoria não encontrada.' };

    normalizeCategoryGames(games);
    games.forEach(g => {
      const isFirstRound = g.fase === '1ª Fase' || /^C([1-9]|1[0-6])$/.test(g.code || '');
      if (!isFirstRound) {
        g.lado_a = null;
        g.lado_b = null;
        g.is_bye = false;
        g.bye_slot = null;
        g.vencedor_id = null;
        g.perdedor_id = null;
        g.vitorias_a = 0;
        g.vitorias_b = 0;
        g.placar_a = 0;
        g.placar_b = 0;
        g.placar_confronto = '';
        g.placar_jogo1 = ''; g.resultado_jogo1 = null;
        g.placar_jogo2 = ''; g.resultado_jogo2 = null;
        g.placar_jogo3 = ''; g.resultado_jogo3 = null;
        g.status = 'aguardando';
      }
    });

    this.save(true, `Confrontos após a 1ª Fase da categoria ${categoryId} limpos para montagem manual`);
    return { success: true };
  }

  removeAllByes(categoryId = null) {
    const categoriesToProcess = categoryId 
      ? [this.state.categories.find(c => c.id === categoryId)].filter(Boolean)
      : this.state.categories;

    if (!this.state.categoryByes) this.state.categoryByes = {};
    if (!this.state.categoryByesCleared) this.state.categoryByesCleared = {};

    categoriesToProcess.forEach(cat => {
      this.state.categoryByes[cat.id] = [];
      this.state.categoryByesCleared[cat.id] = true;

      const games = this.getGames(cat.id);
      if (!Array.isArray(games)) return;

      normalizeCategoryGames(games);

      // 1. Remove BYEs da 1ª Fase preservando confrontos e placares já jogados
      games.forEach(g => {
        if (g.fase === '1ª Fase' || /^C([1-9]|1[0-6])$/.test(g.code || '')) {
          const hadByeA = g.lado_a?.id === 'bye' || g.lado_a?.id === 'BYE';
          const hadByeB = g.lado_b?.id === 'bye' || g.lado_b?.id === 'BYE';
          if (hadByeA) g.lado_a = null;
          if (hadByeB) g.lado_b = null;

          const wasByeMatch = Boolean(g.is_bye || g.bye_slot || hadByeA || hadByeB);
          g.is_bye = false;
          g.bye_slot = null;

          // Se era confronto de BYE ou incompleto, limpa resultado/avanço mantendo a equipe restante livre
          if (wasByeMatch || (!g.lado_a || !g.lado_b)) {
            g.vencedor_id = null;
            g.perdedor_id = null;
            g.vitorias_a = 0;
            g.vitorias_b = 0;
            g.placar_a = 0;
            g.placar_b = 0;
            g.placar_confronto = '';
            g.placar_jogo1 = ''; g.resultado_jogo1 = null;
            g.placar_jogo2 = ''; g.resultado_jogo2 = null;
            g.placar_jogo3 = ''; g.resultado_jogo3 = null;
            g.status = (g.lado_a && g.lado_b) ? 'em espera' : 'aguardando';
          }
        } else {
          // Nas fases seguintes e chaves reversas: remove BYE e limpa lados/resultados caso não tenha sido jogo real com placar
          const hadPlayedScore = (g.vitorias_a > 0 || g.vitorias_b > 0 || Boolean(g.placar_jogo1));
          const wasBye = Boolean(g.is_bye || g.bye_slot);
          g.is_bye = false;
          g.bye_slot = null;

          if (wasBye || !hadPlayedScore) {
            g.lado_a = null;
            g.lado_b = null;
            g.vencedor_id = null;
            g.perdedor_id = null;
            g.vitorias_a = 0;
            g.vitorias_b = 0;
            g.placar_a = 0;
            g.placar_b = 0;
            g.placar_confronto = '';
            g.placar_jogo1 = ''; g.resultado_jogo1 = null;
            g.placar_jogo2 = ''; g.resultado_jogo2 = null;
            g.placar_jogo3 = ''; g.resultado_jogo3 = null;
            g.status = 'aguardando';
          }
        }
      });

      // Fases seguintes permanecem exatamente no modo manual (sem auto-propagação)
    });

    const msg = categoryId ? `Confrontos de BYE da categoria ${categoryId} removidos` : 'Todos os confrontos de BYE foram removidos';
    this.save(true, msg);
    return { success: true, message: msg };
  }

  resetAllData() {
    this.state = this.createInitialSeed();
    this.undoStack = [];
    this.save(true, 'Dados reiniciados e categorias preparadas para montagem manual');
    return true;
  }

  exportJSON() {
    return JSON.stringify(this.state, null, 2);
  }

  importJSON(jsonStr) {
    try {
      const data = JSON.parse(jsonStr);
      if (data && data.federations && data.tournament) {
        this.state = data;
        this.save();
        return { success: true };
      }
      return { success: false, message: 'Estrutura JSON inválida para a Copa Federações.' };
    } catch (e) {
      return { success: false, message: 'JSON mal formatado: ' + e.message };
    }
  }
}

export const store = new AppStore();

if (typeof window !== 'undefined') {
  window.store = store;
}
