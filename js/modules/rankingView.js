// Módulo de Classificação e Ranking Geral das Federações
import { store } from '../data/store.js';
import { calculateCategoryPlacements } from './bracketEngine.js';
import { toast } from './toast.js';

let sortColumn = 'total'; // 'total', 'nome', ou id da categoria (ex: 'prof', 'cat_a')
let sortAscending = false;

export function initRankingView() {
  window.renderRanking = renderRanking;
  window.getRankedData = getRankedData;
  window.handleSortRanking = (col) => {
    if (sortColumn === col) {
      sortAscending = !sortAscending;
    } else {
      sortColumn = col;
      sortAscending = (col === 'nome');
    }
    renderRanking();
  };

  window.handlePrintRanking = () => {
    window.print();
  };

  window.handleClearAllClassifications = () => {
    if (!window.auth || typeof window.auth.isAdmin !== 'function' || !window.auth.isAdmin()) {
      toast.show({ title: 'Acesso Restrito', message: 'Apenas o administrador (Baumann) pode limpar as classificações.', type: 'warning' });
      return;
    }
    if (confirm('Tem certeza de que deseja limpar todas as classificações e confrontos de todas as categorias para permitir montagem 100% manual?')) {
      store.clearAllClassificationsAndBrackets();
      toast.show({ title: 'Classificações Limpas', message: 'Todas as categorias foram zeradas e liberadas para montagem manual de confrontos.', type: 'success' });
      renderRanking();
    }
  };

  window.handleOpenPenaltyModal = (fedId, fedNome, fedUf, currentTotal = 0, rawCatPoints = 0, currentAdj = 0, currentMotivo = '') => {
    if (!window.auth || typeof window.auth.isAdmin !== 'function' || !window.auth.isAdmin()) {
      toast.show({ title: 'Acesso Restrito', message: 'Apenas administradores podem alterar pontuações ou registrar penalidades.', type: 'warning' });
      return;
    }
    const promptVal = prompt(
      `Alterar Pontuação no Ranking Geral — ${fedNome} (${fedUf})\n\n` +
      `• Pontos obtidos nas categorias: ${rawCatPoints} pts\n` +
      `• Ajuste / Penalidade atual: ${currentAdj > 0 ? '+' : ''}${currentAdj} pts\n` +
      `• PONTUAÇÃO TOTAL ATUAL: ${currentTotal} pts\n\n` +
      `Digite a NOVA PONTUAÇÃO TOTAL desejada para este estado (ex: ${currentTotal - 5}):\n` +
      `(Ou para aplicar penalidade direta, digite com sinal de menos, ex: -5)`,
      String(currentTotal)
    );
    if (promptVal === null) return;
    const cleanStr = String(promptVal).trim().replace(',', '.');
    if (!cleanStr) return;

    let targetTotal = currentTotal;
    let diff = 0;

    if (cleanStr.startsWith('-') || cleanStr.startsWith('+')) {
      // Ajuste relativo (ex: -5 ou +10)
      diff = parseFloat(cleanStr);
      if (isNaN(diff)) {
        toast.show({ title: 'Valor Inválido', message: 'Digite um número válido de pontos.', type: 'error' });
        return;
      }
      targetTotal = rawCatPoints + diff;
    } else {
      // Nova pontuação total informada diretamente
      targetTotal = parseFloat(cleanStr);
      if (isNaN(targetTotal)) {
        toast.show({ title: 'Valor Inválido', message: 'Digite um número válido de pontos.', type: 'error' });
        return;
      }
      diff = targetTotal - rawCatPoints;
    }

    let motivo = currentMotivo || '';
    if (diff !== 0) {
      motivo = prompt(
        `Informe o motivo ou justificativa da alteração de pontuação para ${fedNome}:\n(Ex: Penalização disciplinar regulamentar, Correção de cômputo, Desconto CBT)`,
        currentMotivo || (diff < 0 ? `Penalização de ${Math.abs(diff)} pts` : `Ajuste de +${diff} pts`)
      ) || (diff < 0 ? `Penalização regulamentar (-${Math.abs(diff)} pts)` : `Ajuste de pontuação (+${diff} pts)`);
    }

    store.setFederationAdjustment(fedId, diff, motivo);
    toast.show({
      title: 'Pontuação Atualizada',
      message: `${fedNome}: Novo Total = ${targetTotal} pts (${diff !== 0 ? (diff > 0 ? '+' : '') + diff + ' pts de ajuste' : 'Pontuação original'})`,
      type: 'success'
    });
    renderRanking();
  };

  // Edição rápida de pontuação de uma categoria específica
  window.handleEditCategoryPoints = (fedId, fedNome, catId, catNome, currentPts = 0) => {
    if (!window.auth || typeof window.auth.isAdmin !== 'function' || !window.auth.isAdmin()) {
      toast.show({ title: 'Acesso Restrito', message: 'Apenas administradores podem alterar pontuações de categorias.', type: 'warning' });
      return;
    }
    const catAdjustments = store.getFederationCategoryAdjustments ? store.getFederationCategoryAdjustments() : {};
    const existingAdj = catAdjustments[fedId]?.[catId];
    const isOverridden = existingAdj !== undefined;

    const inputVal = prompt(
      `Alterar Pontuação na Categoria: ${catNome}\n` +
      `Federação: ${fedNome}\n\n` +
      `• Pontuação Atual: ${currentPts} pts ${isOverridden ? '(✏️ VALOR ALTERADO MANUALMENTE)' : '(Cálculo Oficial do Chaveamento)'}\n\n` +
      `Digite o NOVO VALOR desejado para esta categoria (ex: 20):\n` +
      `(Ou deixe em branco / digite "limpar" para restaurar a pontuação original do chaveamento)`,
      String(currentPts)
    );

    if (inputVal === null) return;
    const cleanStr = String(inputVal).trim().toLowerCase();

    if (!cleanStr || cleanStr === 'limpar' || cleanStr === 'reset') {
      store.setFederationCategoryPoints(fedId, catId, null);
      toast.show({
        title: 'Pontuação Restaurada',
        message: `Pontuação de ${fedNome} na categoria ${catNome} restaurada para o cálculo automático do chaveamento.`,
        type: 'info'
      });
    } else {
      const num = parseFloat(cleanStr.replace(',', '.'));
      if (isNaN(num)) {
        toast.show({ title: 'Valor Inválido', message: 'Digite um número válido de pontos.', type: 'error' });
        return;
      }
      store.setFederationCategoryPoints(fedId, catId, num, `Ajuste manual da categoria ${catNome}`);
      toast.show({
        title: 'Pontuação da Categoria Alterada',
        message: `${fedNome} — ${catNome}: Novo valor de ${num} pts definido com sucesso!`,
        type: 'success'
      });
    }
    renderRanking();
  };

  // Modal completo para editar todas as categorias de um estado
  window.handleOpenAllCategoriesPointsModal = (fedId, fedNome, fedUf) => {
    if (!window.auth || typeof window.auth.isAdmin !== 'function' || !window.auth.isAdmin()) {
      toast.show({ title: 'Acesso Restrito', message: 'Apenas administradores podem alterar pontuações.', type: 'warning' });
      return;
    }

    const overlay = document.getElementById('match-modal-overlay');
    if (!overlay) return;

    const { rankedList, categories } = getRankedData();
    const fedData = rankedList.find(f => f.id === fedId);
    if (!fedData) return;

    const catAdjustments = store.getFederationCategoryAdjustments ? store.getFederationCategoryAdjustments() : {};
    const stateCatAdjustments = catAdjustments[fedId] || {};

    overlay.innerHTML = `
      <div class="modal-dialog" style="max-width: 680px; width: 95vw;">
        <div class="modal-header" style="background: linear-gradient(135deg, #091b2c 0%, #004b57 100%); color: white; padding: 1.1rem 1.25rem;">
          <div style="display: flex; align-items: center; gap: 0.65rem;">
            <img src="assets/federations/${fedId}.jpg" alt="${fedUf}" onerror="if (!this.dataset.triedPng) { this.dataset.triedPng = '1'; this.src='assets/federations/${fedId}.png'; } else if (!this.dataset.triedSvg) { this.dataset.triedSvg = '1'; this.src='assets/federations/${fedId}.svg'; } else { this.onerror=null; this.src='assets/logo.jpg'; }" style="width: 38px; height: 26px; border-radius: 4px; object-fit: contain; background: #ffffff; padding: 1px;">
            <div>
              <h3 style="color: white; font-size: 1.15rem; font-weight: 800; margin: 0;">
                Editar Pontuação por Categoria — ${fedNome} (${fedUf})
              </h3>
              <p style="font-size: 0.78rem; color: rgba(255,255,255,0.85); margin: 0.2rem 0 0 0;">
                Altere ou ajuste manualmente a pontuação de qualquer categoria para este estado.
              </p>
            </div>
          </div>
          <button class="modal-close-btn" style="color: white;" onclick="document.getElementById('match-modal-overlay').classList.remove('active')">&times;</button>
        </div>

        <div class="modal-body" style="padding: 1.25rem; max-height: calc(85vh - 120px); overflow-y: auto;">
          <div style="background: #fef3c7; border: 1px solid #fde68a; border-radius: var(--radius-md); padding: 0.75rem 1rem; margin-bottom: 1rem; font-size: 0.85rem; color: #92400e;">
            💡 <strong>Ajustes de Pontuação:</strong> Quando uma categoria for alterada, o novo valor será destacado com a tag <strong>✏️ Alterado</strong> no Ranking Geral. Para voltar ao cálculo automático de uma categoria, deixe o campo em branco ou clique em <em>"Restaurar Padrão"</em>.
          </div>

          <form id="form-cat-points-${fedId}">
            <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(280px, 1fr)); gap: 0.75rem;">
              ${categories.map(cat => {
                const currentPts = fedData[cat.id] || 0;
                const rawPts = fedData[`raw_${cat.id}`] !== undefined ? fedData[`raw_${cat.id}`] : 0;
                const isOverridden = stateCatAdjustments[cat.id] !== undefined;
                const fase = fedData[`fase_${cat.id}`] || 'Sem disputa';
                return `
                  <div style="background: ${isOverridden ? '#fffbeb' : '#ffffff'}; border: 1.5px solid ${isOverridden ? '#f59e0b' : '#cbd5e1'}; border-radius: 6px; padding: 0.75rem 0.9rem; display: flex; align-items: center; justify-content: space-between; gap: 0.6rem;">
                    <div style="min-width: 0;">
                      <div style="font-weight: 800; font-size: 0.9rem; color: var(--accent-dark-blue); white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">
                        ${cat.nome}
                      </div>
                      <div style="font-size: 0.72rem; color: #64748b; margin-top: 2px;">
                        Fase: <strong>${fase}</strong>
                      </div>
                      ${isOverridden ? `
                        <div style="margin-top: 3px; display: flex; align-items: center; gap: 5px;">
                          <span style="font-size: 0.68rem; font-weight: 800; background: #fef3c7; color: #92400e; border: 1px solid #f59e0b; padding: 1px 5px; border-radius: 3px;">
                            ✏️ Valor Alterado: ${currentPts} pts
                          </span>
                          ${rawPts !== currentPts ? `<span style="font-size: 0.65rem; color: #94a3b8; text-decoration: line-through;">(Original: ${rawPts} pts)</span>` : ''}
                        </div>
                      ` : `
                        <div style="margin-top: 2px; font-size: 0.68rem; color: #028090; font-weight: 600;">
                          Cálculo Chaveamento: ${currentPts} pts
                        </div>
                      `}
                    </div>
                    <div style="display: flex; align-items: center; gap: 0.4rem; flex-shrink: 0;">
                      <input type="number" 
                             class="form-control input-cat-score" 
                             data-cat-id="${cat.id}" 
                             data-cat-name="${cat.nome}" 
                             data-original-pts="${rawPts}"
                             data-initial-pts="${currentPts}"
                             data-was-overridden="${isOverridden ? '1' : '0'}"
                             value="${currentPts}" 
                             style="width: 75px; text-align: center; font-weight: 800; font-size: 1rem; padding: 0.4rem 0.5rem; border: 2px solid ${isOverridden ? '#f59e0b' : '#028090'}; border-radius: 4px; background: ${isOverridden ? '#fffdf0' : '#ffffff'}; color: ${isOverridden ? '#b45309' : '#0f172a'};"
                             step="0.5" min="0" max="100">
                      <span style="font-size: 0.78rem; font-weight: 700; color: #64748b;">pts</span>
                    </div>
                  </div>
                `;
              }).join('')}
            </div>
          </form>
        </div>

        <div class="modal-footer" style="padding: 1rem 1.25rem; background: var(--bg-subtle); border-top: 1px solid var(--border-light); display: flex; justify-content: space-between; align-items: center;">
          <button type="button" class="btn btn-outline btn-sm" onclick="window.resetAllCategoryPointsForState('${fedId}', '${fedNome.replace(/'/g, "\\'")}')" style="color: #ef4444; border-color: #ef4444;">
            ↺ Restaurar Padrão de Todas
          </button>
          <div style="display: flex; gap: 0.5rem;">
            <button type="button" class="btn btn-outline btn-sm" onclick="document.getElementById('match-modal-overlay').classList.remove('active')">
              Cancelar
            </button>
            <button type="button" class="btn btn-primary btn-sm" onclick="window.saveCategoryPointsFromModal('${fedId}', '${fedNome.replace(/'/g, "\\'")}')" style="background: #166534; border-color: #166534; font-weight: 800;">
              💾 Salvar Pontuações
            </button>
          </div>
        </div>
      </div>
    `;

    overlay.classList.add('active');
  };

  window.saveCategoryPointsFromModal = (fedId, fedNome) => {
    const inputs = document.querySelectorAll(`#form-cat-points-${fedId} .input-cat-score`);
    inputs.forEach(input => {
      const catId = input.dataset.catId;
      const initialPts = parseFloat(input.dataset.initialPts) || 0;
      const rawPts = parseFloat(input.dataset.originalPts) || 0;
      const wasOverridden = input.dataset.wasOverridden === '1';
      const valStr = (input.value || '').trim();

      if (valStr === '') {
        if (wasOverridden) {
          store.setFederationCategoryPoints(fedId, catId, null);
        }
        return;
      }

      const val = parseFloat(valStr);
      if (!isNaN(val)) {
        if (val !== rawPts || wasOverridden || val !== initialPts) {
          store.setFederationCategoryPoints(fedId, catId, val, 'Ajuste manual em lote');
        }
      }
    });

    document.getElementById('match-modal-overlay').classList.remove('active');
    toast.show({
      title: 'Pontuações Atualizadas',
      message: `As pontuações por categoria de ${fedNome} foram salvas! Valores alterados visíveis no Ranking Geral.`,
      type: 'success'
    });
    renderRanking();
  };

  window.resetAllCategoryPointsForState = (fedId, fedNome) => {
    if (confirm(`Deseja restaurar as pontuações de todas as categorias de ${fedNome} para o cálculo automático do chaveamento?`)) {
      store.clearFederationCategoryAdjustments(fedId);
      document.getElementById('match-modal-overlay').classList.remove('active');
      toast.show({
        title: 'Pontuações Restauradas',
        message: `Todas as categorias de ${fedNome} voltaram ao cálculo automático.`,
        type: 'info'
      });
      renderRanking();
    }
  };
}

export function getRankedData(col = sortColumn, asc = sortAscending) {
  const feds = store.getFederations();
  const categories = store.getActiveCategories();
  const pointsTable = store.getPointsTable();
  const adjustments = store.getFederationAdjustments ? store.getFederationAdjustments() : {};
  const catAdjustments = store.getFederationCategoryAdjustments ? store.getFederationCategoryAdjustments() : {};

  const scoreMatrix = {};
  feds.forEach(f => {
    const adj = adjustments[f.id] || { pontos: 0, motivo: '' };
    scoreMatrix[f.id] = {
      id: f.id,
      nome: f.nome,
      sigla: f.sigla,
      uf: f.uf,
      cor: f.cor,
      regiao: f.regiao,
      imagem: f.imagem || `assets/federations/${f.id}.jpg`,
      ajustePontos: adj.pontos || 0,
      ajusteMotivo: adj.motivo || '',
      pontosCategorias: 0,
      total: adj.pontos || 0,
      numCategoriasAlteradas: 0
    };
    categories.forEach(cat => {
      scoreMatrix[f.id][cat.id] = 0;
      scoreMatrix[f.id][`raw_${cat.id}`] = 0;
      scoreMatrix[f.id][`override_${cat.id}`] = false;
      scoreMatrix[f.id][`override_motivo_${cat.id}`] = '';
      scoreMatrix[f.id][`fase_${cat.id}`] = null;
    });
  });

  // Calcula colocações e pontuações progressivas de cada categoria ativa
  categories.forEach(cat => {
    const games = store.getGames(cat.id);
    const partFeds = store.getCategoryParticipatingFeds(cat.id);
    const catByes = store.getCategoryByes(cat.id);
    const catSeeds = store.getCategorySeeds(cat.id);
    const placements = calculateCategoryPlacements(games, pointsTable, partFeds, catByes, catSeeds);

    placements.forEach(p => {
      if (scoreMatrix[p.equipe_id]) {
        const rawPts = p.pontos || 0;
        scoreMatrix[p.equipe_id][`raw_${cat.id}`] = rawPts;
        let finalPts = rawPts;
        if (catAdjustments[p.equipe_id] && catAdjustments[p.equipe_id][cat.id] !== undefined) {
          finalPts = catAdjustments[p.equipe_id][cat.id].pontos;
          scoreMatrix[p.equipe_id][`override_${cat.id}`] = true;
          scoreMatrix[p.equipe_id][`override_motivo_${cat.id}`] = catAdjustments[p.equipe_id][cat.id].motivo || 'Ajuste manual';
        }
        scoreMatrix[p.equipe_id][cat.id] = finalPts;
        scoreMatrix[p.equipe_id].pontosCategorias += finalPts;
        scoreMatrix[p.equipe_id].total += finalPts;
        scoreMatrix[p.equipe_id][`fase_${cat.id}`] = p.faseAtual || `${p.colocacao}º Lugar`;
      }
    });
  });

  // Aplica eventuais ajustes manuais de categorias que não estavam nos placements
  Object.keys(catAdjustments).forEach(fedId => {
    if (scoreMatrix[fedId]) {
      categories.forEach(cat => {
        if (catAdjustments[fedId][cat.id] !== undefined && !scoreMatrix[fedId][`override_${cat.id}`]) {
          const adjPts = catAdjustments[fedId][cat.id].pontos;
          const oldPts = scoreMatrix[fedId][cat.id] || 0;
          scoreMatrix[fedId][`raw_${cat.id}`] = oldPts;
          scoreMatrix[fedId][cat.id] = adjPts;
          scoreMatrix[fedId].pontosCategorias += (adjPts - oldPts);
          scoreMatrix[fedId].total += (adjPts - oldPts);
          scoreMatrix[fedId][`override_${cat.id}`] = true;
          scoreMatrix[fedId][`override_motivo_${cat.id}`] = catAdjustments[fedId][cat.id].motivo || 'Ajuste manual';
          if (!scoreMatrix[fedId][`fase_${cat.id}`]) {
            scoreMatrix[fedId][`fase_${cat.id}`] = 'Pontos Ajustados';
          }
        }
      });
    }
  });

  // Contabiliza número total de categorias alteradas por federação
  feds.forEach(f => {
    let count = 0;
    categories.forEach(cat => {
      if (scoreMatrix[f.id] && scoreMatrix[f.id][`override_${cat.id}`]) {
        count++;
      }
    });
    if (scoreMatrix[f.id]) {
      scoreMatrix[f.id].numCategoriasAlteradas = count;
    }
  });

  // Converte para lista e ordena
  let rankedList = Object.values(scoreMatrix);
  rankedList.sort((a, b) => {
    let valA = a[col];
    let valB = b[col];

    if (typeof valA === 'string') {
      return asc ? valA.localeCompare(valB, 'pt-BR') : valB.localeCompare(valA, 'pt-BR');
    }
    if ((valB || 0) !== (valA || 0)) {
      return asc ? (valA || 0) - (valB || 0) : (valB || 0) - (valA || 0);
    }
    return a.nome.localeCompare(b.nome, 'pt-BR');
  });

  rankedList.forEach((item, idx) => {
    item.posicaoGeral = idx + 1;
  });

  return { rankedList, categories };
}

export function renderRankingHTML(rankedList, categories, currentSortCol = sortColumn, currentSortAsc = sortAscending, showPrintBtn = true) {
  const top1 = rankedList[0];
  const top2 = rankedList[1];
  const top3 = rankedList[2];

  return `
    <!-- HEADER DO RANKING -->
    <div style="display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 1rem; margin-bottom: 1.5rem;">
      <div>
        <h2 style="font-family: var(--font-display); font-size: 1.6rem; font-weight: 800; color: #ffffff; text-shadow: 0 2px 8px rgba(0,0,0,0.6);">
          🏆 Ranking Geral das Federações — Copa Federações 2026
        </h2>
        <p style="color: #cbd5e1; font-size: 0.9rem; text-shadow: 0 1px 4px rgba(0,0,0,0.4);">
          Somatório oficial de pontos obtidos em todas as ${categories.length} categorias estaduais de Beach Tennis
        </p>
      </div>

      ${showPrintBtn ? `
        <div style="display: flex; gap: 0.75rem; flex-wrap: wrap;">
          ${window.auth && typeof window.auth.isAdmin === 'function' && window.auth.isAdmin() ? `
            <button class="btn btn-outline" style="color: #ef4444; border-color: rgba(239, 68, 68, 0.5); background: rgba(239, 68, 68, 0.1);" onclick="window.handleClearAllClassifications()">
              🧹 Limpar Todas as Classificações
            </button>
          ` : ''}
          <button class="btn btn-outline" style="color: #ffffff; border-color: rgba(255,255,255,0.4); background: rgba(255,255,255,0.1);" onclick="window.handlePrintRanking()">
            🖨️ Imprimir / Salvar PDF
          </button>
        </div>
      ` : ''}
    </div>

    ${top1 && top1.total > 0 ? `
    <!-- PÓDIO OLÍMPICO (TOP 3) -->
    <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: 1.25rem; margin-bottom: 2rem;">
      <!-- 2º LUGAR (PRATA) -->
      <div class="card" style="border-top: 5px solid #94a3b8; text-align: center; position: relative; background: linear-gradient(to bottom, #f8fafc, #ffffff);">
        <div style="font-size: 2.2rem; margin-bottom: 0.25rem;">🥈</div>
        <span style="font-size: 0.75rem; font-weight: 800; text-transform: uppercase; color: #64748b; letter-spacing: 0.05em;">Vice-Campeão Geral</span>
        <div style="display: flex; align-items: center; justify-content: center; gap: 0.5rem; margin-top: 0.5rem;">
          ${top2 ? `
            <img src="assets/federations/${top2.id}.jpg" alt="${top2.uf}" onerror="if (!this.dataset.triedPng) { this.dataset.triedPng = '1'; this.src='assets/federations/${top2.id}.png'; } else if (!this.dataset.triedSvg) { this.dataset.triedSvg = '1'; this.src='assets/federations/${top2.id}.svg'; } else { this.onerror=null; this.src='assets/logo.jpg'; }" style="width: 44px; height: 32px; border-radius: 4px; object-fit: contain; box-shadow: 0 1px 3px rgba(0,0,0,0.2); background: #ffffff; padding: 2px;">
            <span style="font-family: var(--font-display); font-size: 1.25rem; font-weight: 800; color: var(--accent-dark-blue);">${top2.nome} (${top2.uf})</span>
          ` : '-'}
        </div>
        <div style="font-size: 1.8rem; font-weight: 800; color: var(--primary); margin-top: 0.5rem; ${window.auth?.isAdmin() ? 'cursor: pointer;' : ''}"
             ${window.auth?.isAdmin() && top2 ? `onclick="window.handleOpenPenaltyModal('${top2.id}', '${top2.nome.replace(/'/g, "\\'")}', '${top2.uf}', ${top2.total}, ${top2.pontosCategorias}, ${top2.ajustePontos}, '${(top2.ajusteMotivo || '').replace(/'/g, "\\'")}')" title="Clique para alterar a pontuação de ${top2.nome}"` : ''}>
          ${top2 ? top2.total : 0} <span style="font-size: 0.85rem; color: var(--text-muted);">pontos</span>
          ${window.auth?.isAdmin() && top2 ? `<span style="font-size: 0.85rem; color: #028090; margin-left: 4px;">✏️</span>` : ''}
        </div>
        ${top2 && top2.numCategoriasAlteradas > 0 ? `
          <div style="font-size: 0.72rem; font-weight: 800; color: #b45309; margin-top: 3px;" title="${top2.numCategoriasAlteradas} categorias com valor alterado">
            ✏️ ${top2.numCategoriasAlteradas} ${top2.numCategoriasAlteradas === 1 ? 'categoria alterada' : 'categorias alteradas'}
          </div>
        ` : ''}
      </div>

      <!-- 1º LUGAR (OURO - CAMPEÃO) -->
      <div class="card" style="border-top: 5px solid #ffb703; text-align: center; position: relative; transform: translateY(-8px); box-shadow: var(--shadow-lg); background: linear-gradient(to bottom, #fffdf5, #ffffff);">
        <div style="font-size: 2.7rem; margin-bottom: 0.25rem;">🥇</div>
        <span style="font-size: 0.75rem; font-weight: 800; text-transform: uppercase; color: #d97706; letter-spacing: 0.05em;">Campeão Brasileiro Geral</span>
        <div style="display: flex; align-items: center; justify-content: center; gap: 0.6rem; margin-top: 0.5rem;">
          ${top1 ? `
            <img src="assets/federations/${top1.id}.jpg" alt="${top1.uf}" onerror="if (!this.dataset.triedPng) { this.dataset.triedPng = '1'; this.src='assets/federations/${top1.id}.png'; } else if (!this.dataset.triedSvg) { this.dataset.triedSvg = '1'; this.src='assets/federations/${top1.id}.svg'; } else { this.onerror=null; this.src='assets/logo.jpg'; }" style="width: 52px; height: 38px; border-radius: 4px; object-fit: contain; box-shadow: 0 2px 6px rgba(0,0,0,0.25); background: #ffffff; padding: 2px;">
            <span style="font-family: var(--font-display); font-size: 1.45rem; font-weight: 800; color: #0b1a30;">${top1.nome} (${top1.uf})</span>
          ` : '-'}
        </div>
        <div style="font-size: 2.2rem; font-weight: 800; color: #d97706; margin-top: 0.5rem; ${window.auth?.isAdmin() ? 'cursor: pointer;' : ''}"
             ${window.auth?.isAdmin() && top1 ? `onclick="window.handleOpenPenaltyModal('${top1.id}', '${top1.nome.replace(/'/g, "\\'")}', '${top1.uf}', ${top1.total}, ${top1.pontosCategorias}, ${top1.ajustePontos}, '${(top1.ajusteMotivo || '').replace(/'/g, "\\'")}')" title="Clique para alterar a pontuação do Campeão"` : ''}>
          ${top1 ? top1.total : 0} <span style="font-size: 0.9rem; color: var(--text-muted);">pontos</span>
          ${window.auth?.isAdmin() && top1 ? `<span style="font-size: 0.95rem; color: #b45309; margin-left: 4px;">✏️</span>` : ''}
        </div>
        ${top1 && top1.numCategoriasAlteradas > 0 ? `
          <div style="font-size: 0.74rem; font-weight: 800; color: #b45309; margin-top: 3px;" title="${top1.numCategoriasAlteradas} categorias com valor alterado">
            ✏️ ${top1.numCategoriasAlteradas} ${top1.numCategoriasAlteradas === 1 ? 'categoria alterada' : 'categorias alteradas'}
          </div>
        ` : ''}
      </div>

      <!-- 3º LUGAR (BRONZE) -->
      <div class="card" style="border-top: 5px solid #f97316; text-align: center; position: relative; background: linear-gradient(to bottom, #f8fafc, #ffffff);">
        <div style="font-size: 2.2rem; margin-bottom: 0.25rem;">🥉</div>
        <span style="font-size: 0.75rem; font-weight: 800; text-transform: uppercase; color: #c2410c; letter-spacing: 0.05em;">3º Colocado Geral</span>
        <div style="display: flex; align-items: center; justify-content: center; gap: 0.5rem; margin-top: 0.5rem;">
          ${top3 ? `
            <img src="assets/federations/${top3.id}.jpg" alt="${top3.uf}" onerror="if (!this.dataset.triedPng) { this.dataset.triedPng = '1'; this.src='assets/federations/${top3.id}.png'; } else if (!this.dataset.triedSvg) { this.dataset.triedSvg = '1'; this.src='assets/federations/${top3.id}.svg'; } else { this.onerror=null; this.src='assets/logo.jpg'; }" style="width: 44px; height: 32px; border-radius: 4px; object-fit: contain; box-shadow: 0 1px 3px rgba(0,0,0,0.2); background: #ffffff; padding: 2px;">
            <span style="font-family: var(--font-display); font-size: 1.25rem; font-weight: 800; color: var(--accent-dark-blue);">${top3.nome} (${top3.uf})</span>
          ` : '-'}
        </div>
        <div style="font-size: 1.8rem; font-weight: 800; color: var(--primary); margin-top: 0.5rem; ${window.auth?.isAdmin() ? 'cursor: pointer;' : ''}"
             ${window.auth?.isAdmin() && top3 ? `onclick="window.handleOpenPenaltyModal('${top3.id}', '${top3.nome.replace(/'/g, "\\'")}', '${top3.uf}', ${top3.total}, ${top3.pontosCategorias}, ${top3.ajustePontos}, '${(top3.ajusteMotivo || '').replace(/'/g, "\\'")}')" title="Clique para alterar a pontuação de ${top3.nome}"` : ''}>
          ${top3 ? top3.total : 0} <span style="font-size: 0.85rem; color: var(--text-muted);">pontos</span>
          ${window.auth?.isAdmin() && top3 ? `<span style="font-size: 0.85rem; color: #028090; margin-left: 4px;">✏️</span>` : ''}
        </div>
        ${top3 && top3.numCategoriasAlteradas > 0 ? `
          <div style="font-size: 0.72rem; font-weight: 800; color: #b45309; margin-top: 3px;" title="${top3.numCategoriasAlteradas} categorias com valor alterado">
            ✏️ ${top3.numCategoriasAlteradas} ${top3.numCategoriasAlteradas === 1 ? 'categoria alterada' : 'categorias alteradas'}
          </div>
        ` : ''}
      </div>
    </div>
    ` : `
    <!-- AVISO DE CLASSIFICAÇÃO LIMPA / AGUARDANDO JOGOS -->
    <div class="card" style="margin-bottom: 1.5rem; background: rgba(255, 255, 255, 0.95); border-left: 5px solid #028090; padding: 1.25rem 1.5rem;">
      <div style="display: flex; align-items: center; gap: 0.75rem;">
        <span style="font-size: 1.75rem;">⏳</span>
        <div>
          <h4 style="margin: 0; color: #0b1a30; font-size: 1.05rem; font-weight: 800;">Classificação Geral Limpa — Aguardando Início dos Confrontos</h4>
          <p style="margin: 0.2rem 0 0 0; color: #475569; font-size: 0.85rem;">
            Todas as categorias estão liberadas para montagem manual de confrontos. Os pontos e o pódio olímpico serão computados automaticamente conforme os jogos forem finalizados.
          </p>
        </div>
      </div>
    </div>
    `}

    <!-- TABELA GERAL ORDENÁVEL COM TODAS AS 27 FEDERAÇÕES E CATEGORIAS -->
    <div class="card" style="padding: 0; overflow: hidden;">
      <div class="card-header" style="padding: 1.25rem 1.5rem; margin: 0; background: #ffffff; border-bottom: 1px solid var(--border-light);">
        <h3 class="card-title">📊 Tabela Completa de Classificação das 27 Federações</h3>
        <span style="font-size: 0.8rem; color: var(--text-muted);">Clique no cabeçalho de qualquer coluna para reordenar</span>
      </div>

      <div style="overflow-x: auto; padding: 0 0.5rem;">
        <table class="custom-table" style="width: 100%; font-size: 0.85rem;">
          <thead>
            <tr>
              <th style="width: 40px; text-align: center; padding: 0.5rem;">Pos</th>
              <th onclick="window.handleSortRanking('nome')" style="cursor: pointer;">
                Federação Estadual ${currentSortCol === 'nome' ? (currentSortAsc ? '▲' : '▼') : '↕'}
              </th>
              ${categories.map(cat => {
                const shortName = cat.nome.replace(/Categoria/gi, 'Cat.').replace(/Profissional/gi, 'Prof.');
                return `
                <th onclick="window.handleSortRanking('${cat.id}')" style="cursor: pointer; text-align: center; padding: 0.5rem; max-width: 80px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;" title="${cat.nome}">
                  ${shortName} ${currentSortCol === cat.id ? (currentSortAsc ? '▲' : '▼') : '↕'}
                </th>
              `}).join('')}
              <th onclick="window.handleSortRanking('total')" style="cursor: pointer; text-align: center; background: #f1f5f9; color: var(--primary); font-weight: 800;">
                TOTAL ${currentSortCol === 'total' ? (currentSortAsc ? '▲' : '▼') : '↕'}
              </th>
              ${window.auth && typeof window.auth.isAdmin === 'function' && window.auth.isAdmin() ? `
                <th style="text-align: center; width: 140px; background: #e0f2fe; color: #0369a1; font-weight: 800;">
                  Alterar Pontuação
                </th>
              ` : ''}
            </tr>
          </thead>
          <tbody>
            ${rankedList.map((item, index) => {
              const hasAdj = Boolean(item.ajustePontos && item.ajustePontos !== 0);
              const isAdmin = Boolean(window.auth && typeof window.auth.isAdmin === 'function' && window.auth.isAdmin());
              return `
              <tr style="${index < 3 ? 'background: #fffdf5;' : ''}">
                <td style="text-align: center;">
                  <span class="standings-badge-pos ${item.posicaoGeral <= 3 ? 'pos-' + item.posicaoGeral : 'pos-other'}">
                    ${item.posicaoGeral}º
                  </span>
                </td>
                <td>
                  <div style="display: flex; align-items: center; gap: 0.65rem;">
                    <img src="assets/federations/${item.id}.jpg" alt="${item.uf}" onerror="if (!this.dataset.triedPng) { this.dataset.triedPng = '1'; this.src='assets/federations/${item.id}.png'; } else if (!this.dataset.triedSvg) { this.dataset.triedSvg = '1'; this.src='assets/federations/${item.id}.svg'; } else { this.onerror=null; this.src='assets/logo.jpg'; }" style="width: 32px; height: 24px; border-radius: 3px; object-fit: contain; box-shadow: 0 1px 2px rgba(0,0,0,0.18); background: #ffffff; padding: 1px; flex-shrink: 0;">
                    <div>
                      <strong style="color: var(--accent-dark-blue); font-size: 0.9rem; white-space: nowrap;">${item.nome}</strong>
                      <div style="font-size: 0.7rem; color: var(--text-muted); display: flex; align-items: center; flex-wrap: wrap; gap: 6px; margin-top: 2px;">
                        <span>${item.uf} • Região ${item.regiao}</span>
                        ${item.numCategoriasAlteradas > 0 ? `
                          <span style="background: #fef3c7; color: #92400e; border: 1px solid #f59e0b; padding: 1px 6px; border-radius: 3px; font-weight: 800; font-size: 0.65rem; display: inline-flex; align-items: center; gap: 3px;" title="${item.numCategoriasAlteradas} categoria(s) com valor de pontuação alterado manualmente">
                            ✏️ ${item.numCategoriasAlteradas} ${item.numCategoriasAlteradas === 1 ? 'cat. alterada' : 'cats. alteradas'}
                          </span>
                        ` : ''}
                        ${hasAdj ? `
                          <span style="background: ${item.ajustePontos < 0 ? '#fee2e2' : '#dcfce7'}; color: ${item.ajustePontos < 0 ? '#991b1b' : '#166534'}; padding: 1px 6px; border-radius: 3px; font-weight: 800; font-size: 0.65rem;" title="${item.ajusteMotivo || 'Ajuste de pontos'}">
                            ${item.ajustePontos > 0 ? '+' : ''}${item.ajustePontos} pts (${item.ajustePontos < 0 ? 'Penalidade' : 'Ajuste'})
                          </span>
                        ` : ''}
                      </div>
                    </div>
                  </div>
                </td>
                ${categories.map(cat => {
                  const pts = item[cat.id];
                  const rawPts = item[`raw_${cat.id}`] !== undefined ? item[`raw_${cat.id}`] : 0;
                  const fase = item[`fase_${cat.id}`];
                  const isOverridden = Boolean(item[`override_${cat.id}`]);
                  const isBye = /bye/i.test(fase || '');
                  const isChamp = /campe|1º/i.test(fase || '');
                  const isVice = /vice|2º/i.test(fase || '');
                  const isTop4 = /semi|3º|4º/i.test(fase || '');
                  const isTop8 = /quartas/i.test(fase || '');

                  let badgeBg = '#f1f5f9';
                  let badgeColor = '#475569';
                  if (isChamp) { badgeBg = '#fef3c7'; badgeColor = '#b45309'; }
                  else if (isVice) { badgeBg = '#f1f5f9'; badgeColor = '#334155'; }
                  else if (isTop4) { badgeBg = '#eff6ff'; badgeColor = '#1d4ed8'; }
                  else if (isTop8) { badgeBg = '#ecfdf5'; badgeColor = '#047857'; }
                  else if (isBye) { badgeBg = 'rgba(2, 128, 144, 0.12)'; badgeColor = '#004b57'; }

                  return `
                    <td style="text-align: center; vertical-align: middle; ${isAdmin ? 'cursor: pointer;' : ''} ${isOverridden ? 'background: rgba(254, 243, 199, 0.6); border: 1.5px solid #f59e0b;' : ''}"
                        ${isAdmin ? `onclick="window.handleEditCategoryPoints('${item.id}', '${item.nome.replace(/'/g, "\\'")}', '${cat.id}', '${cat.nome.replace(/'/g, "\\'")}', ${pts})" title="Clique para editar a pontuação de ${item.nome} na categoria ${cat.nome}${isOverridden ? ' (Valor Alterado)' : ''}"` : ''}>
                      ${isOverridden ? `
                        <!-- DESTAQUE CLARO DO VALOR ALTERADO -->
                        <div style="display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 2px;">
                          <div style="font-weight: 900; color: #b45309; font-size: 1.05rem; display: inline-flex; align-items: center; justify-content: center; gap: 2px;">
                            <span>${pts}</span>
                            <span style="font-size: 0.68rem; font-weight: 800; color: #b45309;">${pts === 1 ? 'pt' : 'pts'}</span>
                            ${isAdmin ? '<span style="font-size: 0.72rem; color: #d97706; margin-left: 2px;" title="Clique para editar valor">✏️</span>' : ''}
                          </div>
                          <div style="display: inline-block; font-size: 0.65rem; font-weight: 800; background: #fef3c7; color: #92400e; border: 1.5px solid #f59e0b; padding: 1px 6px; border-radius: 4px; white-space: nowrap; max-width: 90px; overflow: hidden; text-overflow: ellipsis; box-shadow: 0 1px 2px rgba(245, 158, 11, 0.2);" title="${item[`override_motivo_${cat.id}`] || 'Ajuste manual da categoria'} (Original: ${rawPts} pts)">
                            ✏️ Alterado
                          </div>
                          ${rawPts !== pts ? `
                            <div style="font-size: 0.62rem; color: #94a3b8; text-decoration: line-through; line-height: 1;" title="Pontuação original pelo chaveamento">
                              orig: ${rawPts}
                            </div>
                          ` : ''}
                          ${fase ? `
                            <div style="font-size: 0.62rem; color: #64748b; line-height: 1.1; margin-top: 1px;" title="Fase: ${fase}">
                              (${fase})
                            </div>
                          ` : ''}
                        </div>
                      ` : pts > 0 ? `
                        <div style="font-weight: 800; color: var(--primary); font-size: 0.92rem; display: inline-flex; align-items: center; justify-content: center; gap: 3px;">
                          <span>${pts}</span>
                          <span style="font-size: 0.65rem; font-weight: 600; color: var(--text-muted);">${pts === 1 ? 'pt' : 'pts'}</span>
                          ${isAdmin ? '<span style="font-size: 0.72rem; color: #94a3b8; opacity: 0.6;" title="Clique para alterar">✏️</span>' : ''}
                        </div>
                        <div style="display: inline-block; font-size: 0.65rem; font-weight: 700; background: ${badgeBg}; color: ${badgeColor}; padding: 1px 5px; border-radius: 4px; white-space: nowrap; max-width: 86px; overflow: hidden; text-overflow: ellipsis; margin-top: 2px;" title="${fase || ''}">
                          ${fase || '1ª Fase'}
                        </div>
                      ` : `
                        <div style="display: flex; flex-direction: column; align-items: center; justify-content: center;">
                          <span style="color: var(--text-light); font-size: 0.9rem;">-</span>
                          ${isAdmin ? '<span style="font-size: 0.65rem; color: #94a3b8; opacity: 0.6;" title="Clique para definir pontos">✏️</span>' : ''}
                        </div>
                      `}
                    </td>
                  `;
                }).join('')}
                <td style="text-align: center; vertical-align: middle; background: rgba(2, 128, 144, 0.08); font-weight: 900; font-size: 1.25rem; color: var(--accent-dark-blue); ${isAdmin ? 'cursor: pointer;' : ''}"
                    ${isAdmin ? `onclick="window.handleOpenPenaltyModal('${item.id}', '${item.nome.replace(/'/g, "\\'")}', '${item.uf}', ${item.total}, ${item.pontosCategorias}, ${item.ajustePontos}, '${(item.ajusteMotivo || '').replace(/'/g, "\\'")}')" title="Clique para alterar a pontuação deste estado"` : ''}>
                  <div style="display: inline-flex; align-items: center; justify-content: center; gap: 4px;">
                    <span>${item.total}</span>
                    <span style="font-size: 0.75rem; color: var(--primary); font-weight: 700;">${item.total === 1 ? 'pt' : 'pts'}</span>
                    ${isAdmin ? '<span style="font-size: 0.8rem; color: #028090; margin-left: 2px;" title="Editar pontuação total">✏️</span>' : ''}
                  </div>
                  ${item.numCategoriasAlteradas > 0 ? `
                    <div style="font-size: 0.66rem; font-weight: 800; color: #b45309; margin-top: 2px;" title="${item.numCategoriasAlteradas} categorias com pontuação alterada manualmente">
                      (${item.numCategoriasAlteradas} ${item.numCategoriasAlteradas === 1 ? 'cat. alterada' : 'cats. alteradas'})
                    </div>
                  ` : ''}
                  ${hasAdj ? `
                    <div style="font-size: 0.68rem; font-weight: 800; color: ${item.ajustePontos < 0 ? '#dc2626' : '#16a34a'};" title="${item.ajusteMotivo || ''}">
                      (${item.ajustePontos > 0 ? '+' : ''}${item.ajustePontos} penalidade/ajuste)
                    </div>
                  ` : ''}
                </td>
                ${isAdmin ? `
                  <td style="text-align: center; vertical-align: middle;">
                    <div style="display: flex; flex-direction: column; gap: 0.3rem; align-items: center; justify-content: center;">
                      <button class="btn btn-sm" style="font-size: 0.72rem; padding: 0.2rem 0.55rem; background: #028090; border: 1px solid #028090; color: #ffffff; border-radius: 4px; font-weight: 800; cursor: pointer; white-space: nowrap; box-shadow: 0 1px 2px rgba(0,0,0,0.15); width: 100%; display: inline-flex; align-items: center; justify-content: center; gap: 3px;"
                              onclick="window.handleOpenAllCategoriesPointsModal('${item.id}', '${item.nome.replace(/'/g, "\\'")}', '${item.uf}')"
                              title="Editar a pontuação de qualquer categoria deste estado">
                        🎾 Por Categoria
                      </button>
                      <button class="btn btn-sm" style="font-size: 0.7rem; padding: 0.15rem 0.45rem; background: #f8fafc; border: 1px solid #cbd5e1; color: #334155; border-radius: 4px; font-weight: 700; cursor: pointer; white-space: nowrap; width: 100%; display: inline-flex; align-items: center; justify-content: center; gap: 3px;"
                              onclick="window.handleOpenPenaltyModal('${item.id}', '${item.nome.replace(/'/g, "\\'")}', '${item.uf}', ${item.total}, ${item.pontosCategorias}, ${item.ajustePontos}, '${(item.ajusteMotivo || '').replace(/'/g, "\\'")}')"
                              title="Aplicar penalidade ou alterar a pontuação total do estado">
                        ⚖️ Total / Penalidade
                      </button>
                    </div>
                  </td>
                ` : ''}
              </tr>
            `;
            }).join('')}
          </tbody>
        </table>
      </div>
    </div>
  `;
}

export function renderRanking() {
  const container = document.getElementById('view-ranking');
  if (!container) return;

  const { rankedList, categories } = getRankedData(sortColumn, sortAscending);
  container.innerHTML = renderRankingHTML(rankedList, categories, sortColumn, sortAscending, true);
}
