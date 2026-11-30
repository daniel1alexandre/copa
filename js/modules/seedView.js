// Módulo Cabeças - Apuração Oficial CBT para Conferência Técnica
import { store } from '../data/store.js';

let selectedCategory = 'todas'; // 'todas' ou id da categoria ('prof', 'cat_a', etc.)

export function calculateCategorySeeds(categoryId) {
  return store.calculateCategorySeeds(categoryId);
}

export function initSeedView() {
  window.selectSeedCategoryTab = (catId) => {
    selectedCategory = catId;
    if (catId && catId !== 'todas') {
      window.selectedTournamentCategory = catId;
    }
    renderSeedView();
  };

  window.handlePrintSeeds = () => {
    window.print();
  };
}

export function renderSeedView() {
  const container = document.getElementById('view-cabecas') || document.getElementById('view-cabeca-chave');
  if (!container) return;

  const categories = store.getActiveCategories();
  const currentCatObj = categories.find(c => c.id === selectedCategory);

  let html = `
    <div class="seeds-header-wrapper" style="margin-bottom: 20px;">
      <div style="display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 16px; background: linear-gradient(135deg, #0b1a30 0%, #028090 100%); color: #fff; padding: 22px 24px; border-radius: 16px; box-shadow: 0 10px 25px rgba(2, 128, 144, 0.2);">
        <div>
          <div style="display: flex; align-items: center; gap: 10px; margin-bottom: 6px;">
            <span style="font-size: 28px;">👑</span>
            <h1 style="font-size: 24px; font-weight: 800; margin: 0; color: #fff; letter-spacing: -0.5px;">
              Cabeças de Chave — Apuração Técnica Oficial CBT
            </h1>
            <span style="background: rgba(255, 183, 3, 0.25); color: #ffb703; font-weight: 700; font-size: 11px; padding: 4px 10px; border-radius: 20px; border: 1px solid rgba(255, 183, 3, 0.5);">
              Somente Conferência
            </span>
          </div>
          <p style="margin: 0; font-size: 13.5px; opacity: 0.92; max-width: 860px; line-height: 1.5;">
            Cálculo oficial baseado nos <strong>2 melhores homens</strong> e nas <strong>2 melhores mulheres</strong> com ranking CBT de cada federação conforme a lista de atletas inscritos.
          </p>
        </div>

        <div style="display: flex; gap: 10px;">
          <button class="btn-primary" onclick="window.handlePrintSeeds()" style="background: rgba(255, 255, 255, 0.15); border: 1px solid rgba(255, 255, 255, 0.3); color: #fff; padding: 8px 16px; border-radius: 8px; font-weight: 600; cursor: pointer; display: flex; align-items: center; gap: 6px;">
            🖨️ Imprimir / PDF
          </button>
        </div>
      </div>

      <!-- AVISO OFICIAL: LISTA SOMENTE PARA CONFERÊNCIA (NÃO INTERFERE NOS CONFRONTOS) -->
      <div style="background: #fefce8; border: 1.5px solid #fde047; padding: 14px 18px; border-radius: 12px; margin-top: 14px; display: flex; align-items: center; gap: 14px; box-shadow: 0 2px 6px rgba(0,0,0,0.03);">
        <span style="font-size: 26px; flex-shrink: 0;">📌</span>
        <div style="font-size: 13px; color: #854d0e; line-height: 1.45;">
          <strong style="color: #713f12; font-size: 13.5px;">Lista Exclusiva para Conferência Técnica:</strong>
          Esta tabela apresenta a apuração matemática oficial dos melhores atletas com ranking CBT por federação.
          <strong style="color: #b45309;">Esta lista destina-se somente para conferência técnica e consulta — ela não interfere na realização dos confrontos</strong> e não altera automaticamente a chave ou a ordem dos jogos.
        </div>
      </div>

      <!-- CRITÉRIOS OFICIAIS CBT (CARD EXPLICATIVO) -->
      <div style="background: #fff; border: 1px solid #e2e8f0; border-radius: 12px; padding: 14px 18px; margin-top: 14px; box-shadow: 0 2px 8px rgba(0,0,0,0.04);">
        <div style="font-weight: 700; font-size: 12.5px; color: #028090; margin-bottom: 8px; text-transform: uppercase; letter-spacing: 0.5px; display: flex; align-items: center; gap: 6px;">
          <span>📋</span> Critérios Oficiais de Apuração dos Cabeças de Chave (CBT)
        </div>
        <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(280px, 1fr)); gap: 12px; font-size: 12px; color: #475569; line-height: 1.45;">
          <div style="background: #f8fafc; padding: 10px 14px; border-radius: 8px; border-left: 3px solid #028090;">
            <strong style="color: #0f172a;">I – Soma dos Rankings CBT:</strong> Considera-se a soma das posições de ranking dos <strong>2 melhores homens (masculino)</strong> e das <strong>2 melhores mulheres (feminino)</strong> com ranking CBT de cada federação.
          </div>
          <div style="background: #f8fafc; padding: 10px 14px; border-radius: 8px; border-left: 3px solid #ffb703;">
            <strong style="color: #0f172a;">II – Critério de Desempate:</strong> Em caso de empate na soma, utiliza-se a <strong>classificação final na Copa das Federações do ano anterior</strong> (SP 1º, RJ 2º, PR 3º, SC 4º, RS 5º, MG 6º, BA 7º, DF 8º).
          </div>
          <div style="background: #f8fafc; padding: 10px 14px; border-radius: 8px; border-left: 3px solid #ef4444;">
            <strong style="color: #0f172a;">III – Composição Mínima:</strong> Caso a equipe não possua ao menos 02 atletas por gênero com ranking para compor a soma, a pontuação do gênero incompleto é <strong>igual a zero</strong>.
          </div>
        </div>
      </div>

      <!-- SELETOR DE CATEGORIAS EM ABAS / PILLS -->
      <div style="display: flex; gap: 8px; overflow-x: auto; padding: 14px 2px 4px 2px; margin-top: 8px;">
        <button 
          onclick="window.selectSeedCategoryTab('todas')" 
          style="padding: 8px 16px; border-radius: 20px; font-weight: 700; font-size: 13px; cursor: pointer; white-space: nowrap; border: 1px solid ${selectedCategory === 'todas' ? '#028090' : '#cbd5e1'}; background: ${selectedCategory === 'todas' ? '#028090' : '#fff'}; color: ${selectedCategory === 'todas' ? '#fff' : '#475569'}; box-shadow: ${selectedCategory === 'todas' ? '0 4px 12px rgba(2, 128, 144, 0.3)' : 'none'}; transition: all 0.2s ease;">
          🌐 Todas as Categorias (Lista Completa)
        </button>
  `;

  categories.forEach(cat => {
    const isSelected = selectedCategory === cat.id;
    html += `
      <button 
        onclick="window.selectSeedCategoryTab('${cat.id}')" 
        style="padding: 8px 16px; border-radius: 20px; font-weight: 700; font-size: 13px; cursor: pointer; white-space: nowrap; border: 1px solid ${isSelected ? '#028090' : '#cbd5e1'}; background: ${isSelected ? '#028090' : '#fff'}; color: ${isSelected ? '#fff' : '#475569'}; box-shadow: ${isSelected ? '0 4px 12px rgba(2, 128, 144, 0.3)' : 'none'}; transition: all 0.2s ease;">
        🎾 ${cat.nome}
      </button>
    `;
  });

  html += `
      </div>
    </div>
  `;

  // RENDERIZAÇÃO APENAS DA LISTA COMPLETA
  if (selectedCategory === 'todas') {
    categories.forEach(cat => {
      html += renderCategoryTable(cat);
    });
  } else if (currentCatObj) {
    html += renderCategoryTable(currentCatObj);
  }

  container.innerHTML = html;
}

// Renderiza exclusivamente a tabela completa com todas as federações e os 2 melhores homens e mulheres
function renderCategoryTable(category) {
  const rankedList = calculateCategorySeeds(category.id);
  const completeList = rankedList.filter(item => item.isComplete);

  let html = `
    <div style="background: #fff; border: 1px solid #e2e8f0; border-radius: 14px; overflow: hidden; box-shadow: 0 4px 16px rgba(0,0,0,0.05); margin-bottom: 24px;">
      <!-- Cabeçalho da Categoria -->
      <div style="background: linear-gradient(135deg, #0f172a 0%, #1e293b 100%); color: #fff; padding: 14px 20px; display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 10px;">
        <div style="display: flex; align-items: center; gap: 10px;">
          <span style="font-size: 20px;">🎾</span>
          <div>
            <h3 style="margin: 0; font-size: 16px; font-weight: 800; color: #fff;">
              Categoria ${category.nome} — Lista Completa para Conferência (${rankedList.length} Federações)
            </h3>
            <p style="margin: 2px 0 0 0; font-size: 12px; color: #94a3b8;">
              Ordenação oficial pela menor soma dos rankings dos 2 melhores homens e das 2 melhores mulheres • Apenas para conferência
            </p>
          </div>
        </div>
        <div style="display: flex; align-items: center; gap: 8px;">
          <span style="background: rgba(16, 185, 129, 0.2); color: #34d399; font-size: 11.5px; font-weight: 700; padding: 4px 10px; border-radius: 20px; border: 1px solid rgba(16, 185, 129, 0.4);">
            ✓ ${completeList.length} Equipes Completas (2M + 2F)
          </span>
          <span style="background: rgba(255, 255, 255, 0.12); color: #e2e8f0; font-size: 11.5px; font-weight: 700; padding: 4px 10px; border-radius: 20px; border: 1px solid rgba(255, 255, 255, 0.2);">
            📋 Não Interfere nos Confrontos
          </span>
        </div>
      </div>

      <!-- Tabela Completa -->
      <div style="overflow-x: auto;">
        <table style="width: 100%; border-collapse: collapse; font-size: 12.5px; text-align: left;">
          <thead>
            <tr style="background: #f1f5f9; color: #475569; font-weight: 700; border-bottom: 2px solid #e2e8f0;">
              <th style="padding: 12px 14px; width: 65px; text-align: center;">Pos</th>
              <th style="padding: 12px 14px; min-width: 220px;">Federação Estadual</th>
              <th style="padding: 12px 14px; min-width: 240px;">👩 2 Melhores Mulheres (Feminino)</th>
              <th style="padding: 12px 14px; min-width: 240px;">👨 2 Melhores Homens (Masculino)</th>
              <th style="padding: 12px 14px; text-align: center; min-width: 130px;">Pontuação CBT (Soma)</th>
              <th style="padding: 12px 14px; text-align: center; min-width: 120px;">Ano Anterior</th>
              <th style="padding: 12px 14px; text-align: center; min-width: 140px;">Status Técnico</th>
            </tr>
          </thead>
          <tbody>
  `;

  rankedList.forEach((item, idx) => {
    const pos = idx + 1;
    let rowBg = pos % 2 === 0 ? '#f8fafc' : '#ffffff';
    if (pos <= 6 && item.isComplete) {
      rowBg = pos % 2 === 0 ? '#fffdf7' : '#ffffff';
    }

    const f1 = item.fem1 ? `${item.fem1.nome} (<strong>${item.fem1.ranking || 'S/R'}</strong>)` : '-';
    const f2 = item.fem2 ? `${item.fem2.nome} (<strong>${item.fem2.ranking || 'S/R'}</strong>)` : '-';
    const m1 = item.masc1 ? `${item.masc1.nome} (<strong>${item.masc1.ranking || 'S/R'}</strong>)` : '-';
    const m2 = item.masc2 ? `${item.masc2.nome} (<strong>${item.masc2.ranking || 'S/R'}</strong>)` : '-';

    let badge = `<span style="color: #64748b; font-weight: 700;">${pos}º</span>`;
    if (pos === 1 && item.isComplete) {
      badge = `<span style="background: #fef3c7; color: #b45309; font-weight: 800; padding: 3px 8px; border-radius: 12px; font-size: 11px;">👑 1º</span>`;
    } else if (pos <= 6 && item.isComplete) {
      badge = `<span style="background: #f1f5f9; color: #0f172a; font-weight: 800; padding: 3px 8px; border-radius: 12px; font-size: 11px;">#${pos}</span>`;
    }

    html += `
      <tr style="background: ${rowBg}; border-bottom: 1px solid #e2e8f0;">
        <td style="padding: 12px 14px; text-align: center;">${badge}</td>
        <td style="padding: 12px 14px;">
          <div style="display: flex; align-items: center; gap: 8px;">
            <img src="${item.imagem}" alt="${item.uf}" style="width: 24px; height: 18px; object-fit: cover; border-radius: 3px; border: 1px solid #cbd5e1;" onerror="this.src='assets/federations/${item.id}.jpg'">
            <div>
              <strong style="color: #0f172a;">${item.uf}</strong>
              <span style="color: #64748b; font-size: 11.5px; margin-left: 4px;">${item.nome}</span>
            </div>
          </div>
        </td>
        <td style="padding: 12px 14px; font-size: 11.5px; color: #334155;">
          <div>1ª: ${f1}</div>
          <div>2ª: ${f2}</div>
        </td>
        <td style="padding: 12px 14px; font-size: 11.5px; color: #334155;">
          <div>1º: ${m1}</div>
          <div>2º: ${m2}</div>
        </td>
        <td style="padding: 12px 14px; text-align: center;">
          ${item.isComplete && item.somaRankings !== null ? `
            <strong style="font-size: 13.5px; color: #028090; background: #e6fffa; border: 1px solid #99f6e4; padding: 4px 10px; border-radius: 6px; display: inline-block;">${item.somaRankings} pts</strong>
          ` : `
            <span style="color: #94a3b8; font-size: 11px; font-style: italic;">
              Incompleto (Art. III)
            </span>
          `}
        </td>
        <td style="padding: 12px 14px; text-align: center; color: #475569; font-size: 12px;">
          ${item.seedAnoAnterior < 999 ? `<strong>${item.seedAnoAnterior}º</strong>` : '<span style="color: #94a3b8;">-</span>'}
        </td>
        <td style="padding: 12px 14px; text-align: center;">
          ${item.isComplete ? `
            <span style="background: #dcfce7; color: #15803d; font-size: 11px; font-weight: 700; padding: 4px 8px; border-radius: 12px;">
              Elegível CBT (2M + 2F)
            </span>
          ` : `
            <span style="background: #fef2f2; color: #991b1b; font-size: 11px; font-weight: 600; padding: 4px 8px; border-radius: 12px;">
              Incompleto (Art. III)
            </span>
          `}
        </td>
      </tr>
    `;
  });

  html += `
          </tbody>
        </table>
      </div>
    </div>
  `;

  return html;
}
