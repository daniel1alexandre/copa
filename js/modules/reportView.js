// Módulo de Relatórios e Estatísticas Oficiais — Copa Federações 2026
import { store } from '../data/store.js';
import { calculateCategoryPlacements } from './bracketEngine.js';

let selectedFedId = null;
let selectedCatId = 'all'; // 'all' ou id da categoria

export function initReportView() {
  window.handleSelectReportFederation = (fedId) => {
    selectedFedId = fedId;
    renderReportView();
  };

  window.handleSelectReportCategory = (catId) => {
    selectedCatId = catId;
    renderReportView();
  };

  window.handlePrintReport = () => {
    window.print();
  };
}

// Analisador de placar de sets (ex: '6/3 4/6 10/7')
function parseSetsWon(placarStr, side) {
  if (!placarStr) return { won: 0, lost: 0 };
  const sets = placarStr.trim().split(/\s+/);
  let won = 0;
  let lost = 0;
  sets.forEach(setStr => {
    const parts = setStr.split('/');
    if (parts.length === 2) {
      const gA = parseInt(parts[0], 10);
      const gB = parseInt(parts[1], 10);
      if (!isNaN(gA) && !isNaN(gB)) {
        if (side === 'a') {
          if (gA > gB) won++; else if (gB > gA) lost++;
        } else {
          if (gB > gA) won++; else if (gA > gB) lost++;
        }
      }
    }
  });
  return { won, lost };
}

export function generateStateReport(fedId, filterCatId = 'all') {
  const feds = store.getFederations();
  const fed = feds.find(f => f.id === fedId);
  if (!fed) return null;

  const categories = store.getActiveCategories();
  const relevantCategories = (filterCatId && filterCatId !== 'all')
    ? categories.filter(c => c.id === filterCatId)
    : categories;

  const pointsTable = store.getPointsTable();
  const catAdjustments = store.getFederationCategoryAdjustments ? store.getFederationCategoryAdjustments() : {};
  const fedCatAdjustments = catAdjustments[fedId] || {};
  const globalAdjustments = store.getFederationAdjustments ? store.getFederationAdjustments() : {};
  const fedGlobalAdj = globalAdjustments[fedId] || { pontos: 0, motivo: '' };

  // 1. Estatísticas Agregadas
  const stats = {
    totalConfrontos: 0,
    confrontosVencidos: 0,
    confrontosPerdidos: 0,
    confrontosEmAberto: 0,
    confrontosBye: 0,
    // Feminina (Jogo 1)
    femDisputados: 0,
    femVencidos: 0,
    femPerdidos: 0,
    // Masculina (Jogo 2)
    mascDisputados: 0,
    mascVencidos: 0,
    mascPerdidos: 0,
    // Mista (Jogo 3)
    mistaDisputados: 0,
    mistaVencidos: 0,
    mistaPerdidos: 0,
    mistaNaoNecessarios: 0,
    // Sets
    setsVencidos: 0,
    setsPerdidos: 0
  };

  const matchesList = [];

  // 2. Processa Confrontos por Categoria
  relevantCategories.forEach(cat => {
    const games = store.getGames(cat.id);
    games.forEach(g => {
      const isSideA = g.lado_a?.id === fedId;
      const isSideB = g.lado_b?.id === fedId;

      if (!isSideA && !isSideB) return;

      const mySide = isSideA ? 'a' : 'b';
      const oppSide = isSideA ? 'b' : 'a';
      const oppTeam = isSideA ? g.lado_b : g.lado_a;
      const isBye = Boolean(g.is_bye);

      stats.totalConfrontos++;

      let tieResult = 'aberto'; // 'vitoria', 'derrota', 'bye', 'aberto'
      if (isBye) {
        tieResult = 'bye';
        stats.confrontosBye++;
        stats.confrontosVencidos++;
      } else if (g.status === 'encerrado') {
        const isWinner = (g.vencedor_id === fedId) || (g.vencedor?.id === fedId);
        if (isWinner) {
          tieResult = 'vitoria';
          stats.confrontosVencidos++;
        } else {
          tieResult = 'derrota';
          stats.confrontosPerdidos++;
        }
      } else {
        stats.confrontosEmAberto++;
      }

      // Analisa sub-jogos (se não for BYE)
      const subGames = {
        fem: { status: 'aberto', placar: g.placar_jogo1 || '', winner: g.resultado_jogo1 },
        masc: { status: 'aberto', placar: g.placar_jogo2 || '', winner: g.resultado_jogo2 },
        mista: { status: 'aberto', placar: g.placar_jogo3 || '', winner: g.resultado_jogo3 }
      };

      if (!isBye) {
        // Jogo 1: Feminina
        if (g.resultado_jogo1) {
          stats.femDisputados++;
          if (g.resultado_jogo1 === mySide) {
            subGames.fem.status = 'vitoria';
            stats.femVencidos++;
          } else {
            subGames.fem.status = 'derrota';
            stats.femPerdidos++;
          }
          const s = parseSetsWon(g.placar_jogo1, mySide);
          stats.setsVencidos += s.won;
          stats.setsPerdidos += s.lost;
        }

        // Jogo 2: Masculina
        if (g.resultado_jogo2) {
          stats.mascDisputados++;
          if (g.resultado_jogo2 === mySide) {
            subGames.masc.status = 'vitoria';
            stats.mascVencidos++;
          } else {
            subGames.masc.status = 'derrota';
            stats.mascPerdidos++;
          }
          const s = parseSetsWon(g.placar_jogo2, mySide);
          stats.setsVencidos += s.won;
          stats.setsPerdidos += s.lost;
        }

        // Jogo 3: Mista
        if (g.resultado_jogo3) {
          stats.mistaDisputados++;
          if (g.resultado_jogo3 === mySide) {
            subGames.mista.status = 'vitoria';
            stats.mistaVencidos++;
          } else {
            subGames.mista.status = 'derrota';
            stats.mistaPerdidos++;
          }
          const s = parseSetsWon(g.placar_jogo3, mySide);
          stats.setsVencidos += s.won;
          stats.setsPerdidos += s.lost;
        } else if (g.status === 'encerrado' && (g.placar_a === 2 || g.placar_b === 2) && (!g.placar_jogo3)) {
          subGames.mista.status = 'desnecessario';
          stats.mistaNaoNecessarios++;
        }
      }

      matchesList.push({
        gameCode: g.code,
        catId: cat.id,
        catNome: cat.nome,
        fase: g.fase,
        descricao: g.descricao || '',
        data: g.data || '',
        horario: g.horario || '',
        quadra: g.quadra || '',
        status: g.status,
        isBye,
        mySide,
        myScore: isSideA ? (g.placar_a ?? 0) : (g.placar_b ?? 0),
        oppScore: isSideA ? (g.placar_b ?? 0) : (g.placar_a ?? 0),
        oppTeam,
        tieResult,
        subGames
      });
    });
  });

  // 3. Posições por Categoria
  const categoryPositions = [];
  let totalPontosCategorias = 0;

  categories.forEach(cat => {
    const games = store.getGames(cat.id);
    const partFeds = store.getCategoryParticipatingFeds(cat.id);
    const catByes = store.getCategoryByes(cat.id);
    const catSeeds = store.getCategorySeeds(cat.id);
    const placements = calculateCategoryPlacements(games, pointsTable, partFeds, catByes, catSeeds);

    const p = placements.find(item => item.equipe_id === fedId);
    let pts = p ? p.pontos : 0;
    let isOverridden = false;

    if (fedCatAdjustments[cat.id] !== undefined) {
      pts = fedCatAdjustments[cat.id].pontos;
      isOverridden = true;
    }

    totalPontosCategorias += pts;

    // Estatísticas específicas dessa categoria
    const catMatches = matchesList.filter(m => m.catId === cat.id);
    const catWins = catMatches.filter(m => m.tieResult === 'vitoria' || m.tieResult === 'bye').length;
    const catLosses = catMatches.filter(m => m.tieResult === 'derrota').length;

    categoryPositions.push({
      catId: cat.id,
      catNome: cat.nome,
      pontos: pts,
      isOverridden,
      colocacao: p ? p.colocacao : null,
      colocacaoTexto: p ? (p.colocacao === 1 ? '🥇 Campeão (1º Lugar)' : p.colocacao === 2 ? '🥈 Vice-Campeão (2º Lugar)' : p.colocacao === 3 ? '🥉 3º Lugar' : `${p.colocacao}º Lugar`) : 'Não inscrito',
      faseAtual: p ? (p.faseAtual || `${p.colocacao}º Lugar`) : 'Sem participação',
      confrontosDisputados: catMatches.length,
      vitorias: catWins,
      derrotas: catLosses,
      femWins: catMatches.filter(m => m.subGames?.fem?.status === 'vitoria').length,
      femGames: catMatches.filter(m => m.subGames?.fem?.status === 'vitoria' || m.subGames?.fem?.status === 'derrota').length,
      mascWins: catMatches.filter(m => m.subGames?.masc?.status === 'vitoria').length,
      mascGames: catMatches.filter(m => m.subGames?.masc?.status === 'vitoria' || m.subGames?.masc?.status === 'derrota').length,
      mistaWins: catMatches.filter(m => m.subGames?.mista?.status === 'vitoria').length,
      mistaGames: catMatches.filter(m => m.subGames?.mista?.status === 'vitoria' || m.subGames?.mista?.status === 'derrota').length
    });
  });

  const totalGeralComAjustes = totalPontosCategorias + (fedGlobalAdj.pontos || 0);

  return {
    fed,
    stats,
    matchesList,
    categoryPositions,
    totalPontosCategorias,
    ajusteGlobal: fedGlobalAdj.pontos || 0,
    ajusteMotivo: fedGlobalAdj.motivo || '',
    totalGeral: totalGeralComAjustes
  };
}

export function renderReportView() {
  const container = document.getElementById('view-relatorios');
  if (!container) return;

  const feds = store.getFederations();
  if (!feds || feds.length === 0) {
    container.innerHTML = '<div class="card" style="padding: 2rem; text-align: center;">Nenhuma federação cadastrada.</div>';
    return;
  }

  // Se nenhum estado selecionado, seleciona o primeiro
  if (!selectedFedId || !feds.some(f => f.id === selectedFedId)) {
    selectedFedId = feds[0].id;
  }

  const report = generateStateReport(selectedFedId, selectedCatId);
  if (!report) {
    container.innerHTML = '<div class="card" style="padding: 2rem; text-align: center;">Erro ao gerar relatório do estado.</div>';
    return;
  }

  const { fed, stats, matchesList, categoryPositions, totalPontosCategorias, ajusteGlobal, ajusteMotivo, totalGeral } = report;
  const categories = store.getActiveCategories();

  const pctGeral = stats.totalConfrontos > 0 ? Math.round((stats.confrontosVencidos / stats.totalConfrontos) * 100) : 0;
  const pctFem = stats.femDisputados > 0 ? Math.round((stats.femVencidos / stats.femDisputados) * 100) : 0;
  const pctMasc = stats.mascDisputados > 0 ? Math.round((stats.mascVencidos / stats.mascDisputados) * 100) : 0;
  const pctMista = stats.mistaDisputados > 0 ? Math.round((stats.mistaVencidos / stats.mistaDisputados) * 100) : 0;

  container.innerHTML = `
    <!-- CABEÇALHO DA TELA DE RELATÓRIOS -->
    <div style="display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 1rem; margin-bottom: 1.5rem;">
      <div>
        <h2 style="font-family: var(--font-display); font-size: 1.6rem; font-weight: 800; color: #ffffff; text-shadow: 0 2px 8px rgba(0,0,0,0.6); margin: 0; display: flex; align-items: center; gap: 0.6rem;">
          <span>📊</span> Relatório Oficial de Confrontos & Estatísticas
        </h2>
        <p style="color: #cbd5e1; font-size: 0.9rem; margin-top: 0.35rem; margin-bottom: 0;">
          Desempenho detalhado por federação: vitórias no masculino, feminino e mista, posições por categoria e pontuações.
        </p>
      </div>

      <div style="display: flex; align-items: center; gap: 0.75rem; flex-wrap: wrap;">
        <button class="btn btn-outline" onclick="window.handlePrintReport()" style="color: #ffffff; border-color: rgba(255,255,255,0.4); background: rgba(255,255,255,0.1); font-weight: 700; display: inline-flex; align-items: center; gap: 0.4rem;">
          🖨️ Imprimir Relatório / PDF
        </button>
      </div>
    </div>

    <!-- PAINEL DE CONTROLE DE SELEÇÃO DE ESTADO E FILTRO DE CATEGORIA -->
    <div class="card" style="margin-bottom: 1.5rem; background: linear-gradient(135deg, #091b2c 0%, #0c2d48 100%); border: 1.5px solid rgba(2, 128, 144, 0.4); color: white; padding: 1.25rem 1.5rem;">
      <div style="display: flex; flex-wrap: wrap; gap: 1.25rem; align-items: flex-end; justify-content: space-between;">
        
        <!-- SELEÇÃO DE ESTADO -->
        <div style="flex: 1 1 360px;">
          <label style="display: block; font-size: 0.85rem; font-weight: 700; color: #38bdf8; margin-bottom: 0.45rem;">
            🇧🇷 Selecionar Estado / Federação para o Relatório:
          </label>
          <div style="display: flex; align-items: center; gap: 0.65rem;">
            <img src="assets/federations/${fed.id}.jpg" alt="${fed.uf}" onerror="if (!this.dataset.triedPng) { this.dataset.triedPng = '1'; this.src='assets/federations/${fed.id}.png'; } else if (!this.dataset.triedSvg) { this.dataset.triedSvg = '1'; this.src='assets/federations/${fed.id}.svg'; } else { this.onerror=null; this.src='assets/logo.jpg'; }" style="width: 44px; height: 32px; border-radius: 4px; object-fit: contain; background: white; padding: 2px; flex-shrink: 0; box-shadow: 0 2px 6px rgba(0,0,0,0.4);">
            <select id="report-select-federation" class="form-select" style="font-weight: 800; font-size: 0.95rem; padding: 0.6rem 0.85rem; border: 2px solid #028090; border-radius: 6px; width: 100%; background: #ffffff; color: #0b1a30;" onchange="window.handleSelectReportFederation(this.value)">
              ${feds.map(f => `
                <option value="${f.id}" ${f.id === selectedFedId ? 'selected' : ''}>
                  ${f.nome} (${f.uf}) — Região ${f.regiao}
                </option>
              `).join('')}
            </select>
          </div>
        </div>

        <!-- FILTRO DE CATEGORIA -->
        <div style="flex: 1 1 260px;">
          <label style="display: block; font-size: 0.85rem; font-weight: 700; color: #38bdf8; margin-bottom: 0.45rem;">
            🎾 Filtrar Confrontos por Categoria:
          </label>
          <select id="report-select-category" class="form-select" style="font-weight: 700; font-size: 0.9rem; padding: 0.6rem 0.85rem; border: 2px solid #028090; border-radius: 6px; width: 100%; background: #ffffff; color: #0b1a30;" onchange="window.handleSelectReportCategory(this.value)">
            <option value="all" ${selectedCatId === 'all' ? 'selected' : ''}>Todas as Categorias (${categories.length})</option>
            ${categories.map(c => `
              <option value="${c.id}" ${c.id === selectedCatId ? 'selected' : ''}>${c.nome}</option>
            `).join('')}
          </select>
        </div>

        <!-- BADGE RESUMO PONTUAÇÃO GERAL -->
        <div style="background: rgba(255, 255, 255, 0.08); border: 1px solid rgba(255, 255, 255, 0.15); border-radius: 8px; padding: 0.6rem 1.15rem; text-align: right; flex-shrink: 0;">
          <div style="font-size: 0.72rem; color: #cbd5e1; font-weight: 700; text-transform: uppercase; letter-spacing: 0.05em;">Pontuação Geral Total</div>
          <div style="font-size: 1.6rem; font-weight: 900; color: #ffb703; line-height: 1.1;">
            ${totalGeral} <span style="font-size: 0.85rem; color: #ffffff;">pontos</span>
          </div>
          ${ajusteGlobal !== 0 ? `
            <div style="font-size: 0.68rem; color: ${ajusteGlobal < 0 ? '#fca5a5' : '#86efac'}; font-weight: 700;">
              (${ajusteGlobal > 0 ? '+' : ''}${ajusteGlobal} ajuste geral)
            </div>
          ` : ''}
        </div>

      </div>
    </div>

    <!-- CARDS DE ESTATÍSTICAS E APROVEITAMENTO (KPIS) -->
    <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 1rem; margin-bottom: 1.75rem;">
      
      <!-- CARD 1: CONFRONTOS GERAIS -->
      <div class="card" style="border-top: 4px solid #028090; padding: 1.15rem;">
        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 0.5rem;">
          <span style="font-size: 0.78rem; font-weight: 800; color: #64748b; text-transform: uppercase;">Confrontos Gerais</span>
          <span style="font-size: 1.3rem;">⚔️</span>
        </div>
        <div style="display: flex; align-items: baseline; gap: 0.5rem;">
          <span style="font-size: 1.85rem; font-weight: 900; color: #0b1a30;">${stats.confrontosVencidos}</span>
          <span style="font-size: 0.9rem; color: #64748b; font-weight: 700;">vitórias em ${stats.totalConfrontos}</span>
        </div>
        <div style="margin-top: 0.6rem; display: flex; align-items: center; justify-content: space-between; font-size: 0.78rem;">
          <span style="color: #166534; font-weight: 700;">${pctGeral}% aproveitamento</span>
          <span style="color: #dc2626; font-weight: 700;">${stats.confrontosPerdidos} derrotas</span>
        </div>
        <div style="width: 100%; height: 6px; background: #e2e8f0; border-radius: 3px; overflow: hidden; margin-top: 0.4rem;">
          <div style="width: ${pctGeral}%; height: 100%; background: #028090;"></div>
        </div>
      </div>

      <!-- CARD 2: DUPLAS FEMININAS (JOGO 1) -->
      <div class="card" style="border-top: 4px solid #ec4899; padding: 1.15rem;">
        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 0.5rem;">
          <span style="font-size: 0.78rem; font-weight: 800; color: #be185d; text-transform: uppercase;">Duplas Femininas</span>
          <span style="font-size: 1.3rem;">👩‍🦰</span>
        </div>
        <div style="display: flex; align-items: baseline; gap: 0.5rem;">
          <span style="font-size: 1.85rem; font-weight: 900; color: #be185d;">${stats.femVencidos}</span>
          <span style="font-size: 0.9rem; color: #64748b; font-weight: 700;">vitórias em ${stats.femDisputados}</span>
        </div>
        <div style="margin-top: 0.6rem; display: flex; align-items: center; justify-content: space-between; font-size: 0.78rem;">
          <span style="color: #be185d; font-weight: 700;">${pctFem}% aproveitamento</span>
          <span style="color: #64748b;">${stats.femPerdidos} derrotas</span>
        </div>
        <div style="width: 100%; height: 6px; background: #fce7f3; border-radius: 3px; overflow: hidden; margin-top: 0.4rem;">
          <div style="width: ${pctFem}%; height: 100%; background: #ec4899;"></div>
        </div>
      </div>

      <!-- CARD 3: DUPLAS MASCULINAS (JOGO 2) -->
      <div class="card" style="border-top: 4px solid #3b82f6; padding: 1.15rem;">
        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 0.5rem;">
          <span style="font-size: 0.78rem; font-weight: 800; color: #1d4ed8; text-transform: uppercase;">Duplas Masculinas</span>
          <span style="font-size: 1.3rem;">👨</span>
        </div>
        <div style="display: flex; align-items: baseline; gap: 0.5rem;">
          <span style="font-size: 1.85rem; font-weight: 900; color: #1d4ed8;">${stats.mascVencidos}</span>
          <span style="font-size: 0.9rem; color: #64748b; font-weight: 700;">vitórias em ${stats.mascDisputados}</span>
        </div>
        <div style="margin-top: 0.6rem; display: flex; align-items: center; justify-content: space-between; font-size: 0.78rem;">
          <span style="color: #1d4ed8; font-weight: 700;">${pctMasc}% aproveitamento</span>
          <span style="color: #64748b;">${stats.mascPerdidos} derrotas</span>
        </div>
        <div style="width: 100%; height: 6px; background: #dbeafe; border-radius: 3px; overflow: hidden; margin-top: 0.4rem;">
          <div style="width: ${pctMasc}%; height: 100%; background: #3b82f6;"></div>
        </div>
      </div>

      <!-- CARD 4: DUPLAS MISTAS (JOGO 3 - DECISIVO) -->
      <div class="card" style="border-top: 4px solid #f59e0b; padding: 1.15rem;">
        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 0.5rem;">
          <span style="font-size: 0.78rem; font-weight: 800; color: #b45309; text-transform: uppercase;">Duplas Mistas (Decisivo)</span>
          <span style="font-size: 1.3rem;">🤝</span>
        </div>
        <div style="display: flex; align-items: baseline; gap: 0.5rem;">
          <span style="font-size: 1.85rem; font-weight: 900; color: #b45309;">${stats.mistaVencidos}</span>
          <span style="font-size: 0.9rem; color: #64748b; font-weight: 700;">vitórias em ${stats.mistaDisputados}</span>
        </div>
        <div style="margin-top: 0.6rem; display: flex; align-items: center; justify-content: space-between; font-size: 0.78rem;">
          <span style="color: #b45309; font-weight: 700;">${pctMista}% aproveitamento</span>
          <span style="color: #64748b;">${stats.mistaPerdidos} derrotas</span>
        </div>
        <div style="width: 100%; height: 6px; background: #fef3c7; border-radius: 3px; overflow: hidden; margin-top: 0.4rem;">
          <div style="width: ${pctMista}%; height: 100%; background: #f59e0b;"></div>
        </div>
      </div>

    </div>

    <!-- SEÇÃO 1: TABELA DE POSIÇÕES POR CATEGORIA -->
    <div class="card" style="padding: 0; overflow: hidden; margin-bottom: 2rem;">
      <div class="card-header" style="padding: 1.15rem 1.5rem; margin: 0; background: #ffffff; border-bottom: 1px solid var(--border-light); display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 0.5rem;">
        <div>
          <h3 class="card-title" style="margin: 0; font-size: 1.15rem; color: #0b1a30; font-weight: 800; display: flex; align-items: center; gap: 0.5rem;">
            <span>🏆</span> Posições e Pontuações por Categoria — ${fed.nome} (${fed.uf})
          </h3>
          <span style="font-size: 0.8rem; color: var(--text-muted);">
            Colocação oficial, fase alcançada, pontuação conquistada e desempenho de jogos em cada categoria
          </span>
        </div>
        ${window.auth && typeof window.auth.isAdmin === 'function' && window.auth.isAdmin() ? `
          <button class="btn btn-sm" style="background: #028090; color: white; border: none; font-weight: 700;" onclick="window.handleOpenAllCategoriesPointsModal('${fed.id}', '${fed.nome.replace(/'/g, "\\'")}', '${fed.uf}')">
            ✏️ Editar Pontos por Categoria
          </button>
        ` : ''}
      </div>

      <div style="overflow-x: auto; padding: 0 0.5rem;">
        <table class="custom-table" style="width: 100%; font-size: 0.86rem;">
          <thead>
            <tr>
              <th style="padding: 0.6rem 0.75rem;">Categoria</th>
              <th style="text-align: center; padding: 0.6rem 0.75rem;">Colocação / Posição</th>
              <th style="text-align: center; padding: 0.6rem 0.75rem;">Fase Atual</th>
              <th style="text-align: center; padding: 0.6rem 0.75rem; background: #f1f5f9; color: var(--primary); font-weight: 800;">Pontos</th>
              <th style="text-align: center; padding: 0.6rem 0.75rem;">Confrontos</th>
              <th style="text-align: center; padding: 0.6rem 0.75rem; color: #be185d;">Feminina (F)</th>
              <th style="text-align: center; padding: 0.6rem 0.75rem; color: #1d4ed8;">Masculina (M)</th>
              <th style="text-align: center; padding: 0.6rem 0.75rem; color: #b45309;">Mista (DX)</th>
            </tr>
          </thead>
          <tbody>
            ${categoryPositions.map(cp => {
              const isChamp = cp.colocacao === 1;
              const isVice = cp.colocacao === 2;
              const isTop4 = cp.colocacao === 3 || cp.colocacao === 4;
              let posBadgeBg = '#f1f5f9';
              let posBadgeColor = '#334155';
              if (isChamp) { posBadgeBg = '#fef3c7'; posBadgeColor = '#b45309'; }
              else if (isVice) { posBadgeBg = '#f1f5f9'; posBadgeColor = '#1e293b'; }
              else if (isTop4) { posBadgeBg = '#eff6ff'; posBadgeColor = '#1d4ed8'; }

              return `
                <tr style="${isChamp ? 'background: #fffdf5;' : ''}">
                  <td style="font-weight: 700; color: #0f172a;">
                    ${cp.catNome}
                  </td>
                  <td style="text-align: center;">
                    <span style="display: inline-block; padding: 3px 8px; border-radius: 4px; font-weight: 800; font-size: 0.78rem; background: ${posBadgeBg}; color: ${posBadgeColor};">
                      ${cp.colocacaoTexto}
                    </span>
                  </td>
                  <td style="text-align: center; color: #475569; font-weight: 600;">
                    ${cp.faseAtual}
                  </td>
                  <td style="text-align: center; font-weight: 900; font-size: 1rem; color: ${cp.isOverridden ? '#d97706' : 'var(--primary)'}; background: rgba(2, 128, 144, 0.05);">
                    ${cp.pontos} <span style="font-size: 0.7rem; font-weight: 600;">pts</span>
                    ${cp.isOverridden ? '<span style="font-size: 0.65rem; color: #d97706; display: block; font-weight: 700;">(Ajustado)</span>' : ''}
                  </td>
                  <td style="text-align: center; font-weight: 700;">
                    ${cp.confrontosDisputados > 0 ? `
                      <span style="color: #166534;">${cp.vitorias}V</span> - <span style="color: #dc2626;">${cp.derrotas}D</span>
                    ` : '<span style="color: #94a3b8;">-</span>'}
                  </td>
                  <td style="text-align: center; font-weight: 700; color: #be185d;">
                    ${cp.femGames > 0 ? `${cp.femWins}/${cp.femGames} V` : '<span style="color: #cbd5e1;">-</span>'}
                  </td>
                  <td style="text-align: center; font-weight: 700; color: #1d4ed8;">
                    ${cp.mascGames > 0 ? `${cp.mascWins}/${cp.mascGames} V` : '<span style="color: #cbd5e1;">-</span>'}
                  </td>
                  <td style="text-align: center; font-weight: 700; color: #b45309;">
                    ${cp.mistaGames > 0 ? `${cp.mistaWins}/${cp.mistaGames} V` : '<span style="color: #cbd5e1;">-</span>'}
                  </td>
                </tr>
              `;
            }).join('')}
          </tbody>
          <tfoot>
            <tr style="background: #f8fafc; font-weight: 800; border-top: 2px solid #cbd5e1;">
              <td colspan="3" style="text-align: right; padding: 0.75rem 1rem; font-size: 0.9rem; color: #0b1a30;">
                TOTAL OBTIDO NAS CATEGORIAS:
              </td>
              <td style="text-align: center; font-size: 1.15rem; color: var(--primary); font-weight: 900; background: #e0f2fe;">
                ${totalPontosCategorias} pts
              </td>
              <td colspan="4" style="font-size: 0.8rem; color: #64748b; font-weight: 600; padding: 0.75rem;">
                ${ajusteGlobal !== 0 ? `Ajuste Geral CBT: ${ajusteGlobal > 0 ? '+' : ''}${ajusteGlobal} pts (${ajusteMotivo || ''}) → <strong>Total Geral: ${totalGeral} pts</strong>` : `Pontuação Total Oficial CBT: <strong>${totalGeral} pts</strong>`}
              </td>
            </tr>
          </tfoot>
        </table>
      </div>
    </div>

    <!-- SEÇÃO 2: RELATÓRIO DE CONFRONTOS E RESULTADOS DOS JOGOS -->
    <div class="card" style="padding: 0; overflow: hidden;">
      <div class="card-header" style="padding: 1.15rem 1.5rem; margin: 0; background: #ffffff; border-bottom: 1px solid var(--border-light); display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 0.5rem;">
        <div>
          <h3 class="card-title" style="margin: 0; font-size: 1.15rem; color: #0b1a30; font-weight: 800; display: flex; align-items: center; gap: 0.5rem;">
            <span>🎾</span> Detalhamento dos Confrontos e Jogos (Melhor de 3: Feminina, Masculina e Mista)
          </h3>
          <span style="font-size: 0.8rem; color: var(--text-muted);">
            Exibindo ${matchesList.length} confrontos ${selectedCatId !== 'all' ? `na categoria selecionada` : 'em todas as categorias'}
          </span>
        </div>
      </div>

      ${matchesList.length === 0 ? `
        <div style="padding: 2.5rem; text-align: center; color: #64748b;">
          <span style="font-size: 2rem;">📭</span>
          <p style="margin: 0.5rem 0 0 0; font-weight: 700;">Nenhum confronto registrado para ${fed.nome} nesta seleção.</p>
        </div>
      ` : `
        <div style="padding: 1rem 1.25rem; display: flex; flex-direction: column; gap: 1rem;">
          ${matchesList.map((m, idx) => {
            const isWinner = m.tieResult === 'vitoria' || m.tieResult === 'bye';
            const isFinished = m.status === 'encerrado' || m.isBye;

            let tagResultBg = '#e2e8f0';
            let tagResultColor = '#475569';
            let tagResultText = '⏳ AGUARDANDO';

            if (m.isBye) {
              tagResultBg = '#ecfdf5';
              tagResultColor = '#047857';
              tagResultText = '⏩ VITÓRIA POR BYE';
            } else if (m.status === 'encerrado') {
              if (isWinner) {
                tagResultBg = '#dcfce7';
                tagResultColor = '#15803d';
                tagResultText = `🏆 VITÓRIA (${m.myScore} x ${m.oppScore})`;
              } else {
                tagResultBg = '#fee2e2';
                tagResultColor = '#b91c1c';
                tagResultText = `❌ DERROTA (${m.myScore} x ${m.oppScore})`;
              }
            } else if (m.status === 'em andamento') {
              tagResultBg = '#fef3c7';
              tagResultColor = '#b45309';
              tagResultText = '⚡ AO VIVO';
            }

            return `
              <div style="border: 1.5px solid ${isWinner ? '#bbf7d0' : '#e2e8f0'}; border-radius: 8px; background: #ffffff; padding: 1rem; box-shadow: 0 1px 3px rgba(0,0,0,0.06);">
                
                <!-- CABEÇALHO DO CONFRONTO -->
                <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 0.5rem; margin-bottom: 0.75rem; border-bottom: 1px solid #f1f5f9; padding-bottom: 0.6rem;">
                  <div style="display: flex; align-items: center; gap: 0.5rem; flex-wrap: wrap;">
                    <span style="font-weight: 800; color: #028090; font-size: 0.82rem; background: #ecfeff; border: 1px solid #cffafe; padding: 2px 7px; border-radius: 4px;">
                      ${m.gameCode}
                    </span>
                    <span style="font-weight: 800; color: #0b1a30; font-size: 0.88rem;">
                      ${m.catNome}
                    </span>
                    <span style="color: #64748b; font-size: 0.8rem;">
                      • Fase: <strong>${m.fase}</strong> ${m.descricao ? `(${m.descricao})` : ''}
                    </span>
                    ${m.data || m.horario || m.quadra ? `
                      <span style="font-size: 0.75rem; color: #028090; background: #f0fdfa; padding: 2px 6px; border-radius: 3px;">
                        📅 ${m.data || ''} ${m.horario || ''} ${m.quadra ? `• ${m.quadra}` : ''}
                      </span>
                    ` : ''}
                  </div>

                  <span style="font-weight: 800; font-size: 0.78rem; padding: 3px 9px; border-radius: 4px; background: ${tagResultBg}; color: ${tagResultColor};">
                    ${tagResultText}
                  </span>
                </div>

                <!-- DISPUTA PRINCIPAL DOS DOIS ESTADOS -->
                <div style="display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 1rem; margin-bottom: 0.85rem;">
                  
                  <!-- ESTADO SELECIONADO -->
                  <div style="display: flex; align-items: center; gap: 0.65rem;">
                    <img src="assets/federations/${fed.id}.jpg" alt="${fed.uf}" onerror="if (!this.dataset.triedPng) { this.dataset.triedPng = '1'; this.src='assets/federations/${fed.id}.png'; } else if (!this.dataset.triedSvg) { this.dataset.triedSvg = '1'; this.src='assets/federations/${fed.id}.svg'; } else { this.onerror=null; this.src='assets/logo.jpg'; }" style="width: 34px; height: 24px; border-radius: 3px; object-fit: contain; background: white; padding: 1px; box-shadow: 0 1px 2px rgba(0,0,0,0.15);">
                    <div>
                      <div style="font-weight: 800; font-size: 0.95rem; color: #0b1a30;">${fed.nome} (${fed.uf})</div>
                      <div style="font-size: 0.7rem; color: #64748b;">Linha ${m.mySide.toUpperCase()}</div>
                    </div>
                  </div>

                  <!-- PLACAR DO CONFRONTO -->
                  <div style="text-align: center; background: #f8fafc; border: 1.5px solid #e2e8f0; border-radius: 6px; padding: 0.35rem 1rem;">
                    <span style="font-size: 1.35rem; font-weight: 900; color: #0b1a30;">${m.isBye ? 'BYE' : `${m.myScore} × ${m.oppScore}`}</span>
                    <span style="display: block; font-size: 0.65rem; color: #64748b; font-weight: 700; text-transform: uppercase;">Jogos</span>
                  </div>

                  <!-- ADVERSÁRIO -->
                  <div style="display: flex; align-items: center; gap: 0.65rem; text-align: right; flex-direction: row-reverse;">
                    ${m.oppTeam ? `
                      <img src="assets/federations/${m.oppTeam.id}.jpg" alt="${m.oppTeam.uf}" onerror="if (!this.dataset.triedPng) { this.dataset.triedPng = '1'; this.src='assets/federations/${m.oppTeam.id}.png'; } else if (!this.dataset.triedSvg) { this.dataset.triedSvg = '1'; this.src='assets/federations/${m.oppTeam.id}.svg'; } else { this.onerror=null; this.src='assets/logo.jpg'; }" style="width: 34px; height: 24px; border-radius: 3px; object-fit: contain; background: white; padding: 1px; box-shadow: 0 1px 2px rgba(0,0,0,0.15);">
                      <div>
                        <div style="font-weight: 800; font-size: 0.95rem; color: #0b1a30;">${m.oppTeam.nome} (${m.oppTeam.uf})</div>
                        <div style="font-size: 0.7rem; color: #64748b;">Adversário</div>
                      </div>
                    ` : `
                      <div style="background: #ecfdf5; border: 1px dashed #10b981; padding: 0.35rem 0.75rem; border-radius: 4px; color: #047857; font-weight: 800; font-size: 0.85rem;">
                        ⏩ VAGA LIVRE (BYE)
                      </div>
                    `}
                  </div>

                </div>

                <!-- SUB-JOGOS: FEMININO, MASCULINO E MISTA -->
                ${!m.isBye ? `
                  <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(210px, 1fr)); gap: 0.65rem; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 6px; padding: 0.65rem;">
                    
                    <!-- JOGO 1: DUPLA FEMININA -->
                    <div style="background: #ffffff; border: 1px solid ${m.subGames.fem.status === 'vitoria' ? '#fbcfe8' : '#e2e8f0'}; border-radius: 4px; padding: 0.5rem 0.65rem;">
                      <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 0.25rem;">
                        <span style="font-size: 0.72rem; font-weight: 800; color: #be185d;">👩‍🦰 Jogo 1: Feminina</span>
                        ${m.subGames.fem.status === 'vitoria' ? `
                          <span style="background: #dcfce7; color: #15803d; font-size: 0.68rem; font-weight: 800; padding: 1px 5px; border-radius: 3px;">✓ GANHOU</span>
                        ` : m.subGames.fem.status === 'derrota' ? `
                          <span style="background: #fee2e2; color: #b91c1c; font-size: 0.68rem; font-weight: 800; padding: 1px 5px; border-radius: 3px;">✗ PERDEU</span>
                        ` : `
                          <span style="background: #f1f5f9; color: #64748b; font-size: 0.68rem; font-weight: 700; padding: 1px 5px; border-radius: 3px;">Aberto</span>
                        `}
                      </div>
                      <div style="font-size: 0.8rem; font-weight: 700; color: #334155;">
                        ${m.subGames.fem.placar ? `Placar: <strong>${m.subGames.fem.placar}</strong>` : '<span style="color: #94a3b8; font-weight: 400;">Aguardando resultado</span>'}
                      </div>
                    </div>

                    <!-- JOGO 2: DUPLA MASCULINA -->
                    <div style="background: #ffffff; border: 1px solid ${m.subGames.masc.status === 'vitoria' ? '#bfdbfe' : '#e2e8f0'}; border-radius: 4px; padding: 0.5rem 0.65rem;">
                      <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 0.25rem;">
                        <span style="font-size: 0.72rem; font-weight: 800; color: #1d4ed8;">👨 Jogo 2: Masculina</span>
                        ${m.subGames.masc.status === 'vitoria' ? `
                          <span style="background: #dcfce7; color: #15803d; font-size: 0.68rem; font-weight: 800; padding: 1px 5px; border-radius: 3px;">✓ GANHOU</span>
                        ` : m.subGames.masc.status === 'derrota' ? `
                          <span style="background: #fee2e2; color: #b91c1c; font-size: 0.68rem; font-weight: 800; padding: 1px 5px; border-radius: 3px;">✗ PERDEU</span>
                        ` : `
                          <span style="background: #f1f5f9; color: #64748b; font-size: 0.68rem; font-weight: 700; padding: 1px 5px; border-radius: 3px;">Aberto</span>
                        `}
                      </div>
                      <div style="font-size: 0.8rem; font-weight: 700; color: #334155;">
                        ${m.subGames.masc.placar ? `Placar: <strong>${m.subGames.masc.placar}</strong>` : '<span style="color: #94a3b8; font-weight: 400;">Aguardando resultado</span>'}
                      </div>
                    </div>

                    <!-- JOGO 3: DUPLA MISTA (DECISIVO) -->
                    <div style="background: #ffffff; border: 1px solid ${m.subGames.mista.status === 'vitoria' ? '#fde68a' : '#e2e8f0'}; border-radius: 4px; padding: 0.5rem 0.65rem;">
                      <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 0.25rem;">
                        <span style="font-size: 0.72rem; font-weight: 800; color: #b45309;">🤝 Jogo 3: Mista (Decisivo)</span>
                        ${m.subGames.mista.status === 'vitoria' ? `
                          <span style="background: #dcfce7; color: #15803d; font-size: 0.68rem; font-weight: 800; padding: 1px 5px; border-radius: 3px;">✓ GANHOU</span>
                        ` : m.subGames.mista.status === 'derrota' ? `
                          <span style="background: #fee2e2; color: #b91c1c; font-size: 0.68rem; font-weight: 800; padding: 1px 5px; border-radius: 3px;">✗ PERDEU</span>
                        ` : m.subGames.mista.status === 'desnecessario' ? `
                          <span style="background: #f1f5f9; color: #64748b; font-size: 0.68rem; font-weight: 700; padding: 1px 5px; border-radius: 3px;">Não Necessário</span>
                        ` : `
                          <span style="background: #f1f5f9; color: #64748b; font-size: 0.68rem; font-weight: 700; padding: 1px 5px; border-radius: 3px;">Aberto</span>
                        `}
                      </div>
                      <div style="font-size: 0.8rem; font-weight: 700; color: #334155;">
                        ${m.subGames.mista.placar ? `Placar: <strong>${m.subGames.mista.placar}</strong>` : (m.subGames.mista.status === 'desnecessario' ? '<span style="color: #64748b; font-style: italic;">Definido em 2x0</span>' : '<span style="color: #94a3b8; font-weight: 400;">Aguardando disputa</span>')}
                      </div>
                    </div>

                  </div>
                ` : `
                  <div style="background: #f0fdf4; border: 1px dashed #10b981; border-radius: 6px; padding: 0.55rem 0.85rem; font-size: 0.82rem; color: #047857; font-weight: 700;">
                    ⏩ Avanço automático para a próxima fase devido a Vaga Livre (BYE).
                  </div>
                `}

              </div>
            `;
          }).join('')}
        </div>
      `}
    </div>
  `;
}
