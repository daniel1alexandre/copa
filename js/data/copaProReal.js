// Resultados reais da Copa das Federações 2026 — Categoria PRO (Chave principal #1, CBT / Tênis Integrado)
// Fonte: súmula oficial da chave principal (ID #245946) e chaves de perdedores #4–#7 publicadas.
// Cada item: [código do jogo, UF lado A, UF lado B, vitórias A, vitórias B]
// Jogos com BYE (null) apenas definem o confronto; o vencedor avança automaticamente.

export const PRO_REAL_FIRST_ROUND = [
  ['C1', 'PR', null], ['C2', 'TO', 'DF'], ['C3', 'AP', 'PB'], ['C4', 'AL', 'MT'],
  ['C5', 'RS', null], ['C6', 'PI', 'AM'], ['C7', 'MG', 'RN'], ['C8', 'PA', 'RJ'],
  ['C9', 'BA', 'RO'], ['C10', 'SC', 'SE'], ['C11', 'CE', 'PE'], ['C12', null, 'GO'],
  ['C13', 'ES', null], ['C14', 'RR', 'MA'], ['C15', 'MS', 'AC'], ['C16', null, 'SP']
];

// Resultados em ordem cronológica (1ª rodada → final) + chave de perdedores 5º–8º
export const PRO_REAL_RESULTS = [
  // 1ª rodada (17/11)
  ['C2', 1, 2], ['C3', 0, 2], ['C4', 2, 0], ['C6', 0, 2], ['C7', 2, 0], ['C8', 0, 2],
  ['C9', 2, 0], ['C10', 2, 0], ['C11', 2, 1], ['C14', 0, 2], ['C15', 2, 0],
  // Oitavas (18/11)
  ['C17', 2, 0], ['C18', 0, 2], ['C19', 2, 1], ['C20', 2, 0],
  ['C21', 2, 0], ['C22', 0, 2], ['C23', 2, 1], ['C24', 0, 2],
  // Quartas (19/11)
  ['C25', 2, 0], ['C26', 1, 2], ['C27', 1, 2], ['C28', 1, 2],
  // Semifinais (20/11)
  ['C29', 2, 1], ['C30', 0, 2],
  // Final e 3º/4º (21/11)
  ['C31', 2, 1], ['C32', 2, 1],
  // Perdedores das quartas (5º–8º)
  ['R5_1', 2, 1], ['R5_2', 0, 2], ['R5_7LUGAR', 2, 1], ['R5_FINAL', 2, 1]
];

export function applyProRealResults(store, categoryId = 'prof') {
  const feds = store.getFederations();
  const idOf = (uf) => (uf ? feds.find(f => f.uf === uf)?.id || null : null);

  const matchups = PRO_REAL_FIRST_ROUND.map(([code, a, b]) => ({
    code,
    teamAId: idOf(a) || (a === null ? 'bye' : null),
    teamBId: idOf(b) || (b === null ? 'bye' : null),
    isBye: a === null || b === null,
    byeSlot: a === null ? 'A' : 'B'
  }));
  store.saveAllFirstRoundMatchups(categoryId, matchups);

  let aplicados = 0;
  const falhas = [];
  PRO_REAL_RESULTS.forEach(([code, va, vb]) => {
    const g = store.getGames(categoryId).find(x => x.code === code);
    if (!g || !g.lado_a || !g.lado_b) { falhas.push(code); return; }
    const w = va > vb ? 'a' : 'b';
    const res = store.recordMatchResult(categoryId, code, {
      resultado_jogo1: w, placar_jogo1: `${va} x ${vb}`,
      vitorias_a: va, vitorias_b: vb,
      resultado_jogo2: null, placar_jogo2: '', resultado_jogo3: null, placar_jogo3: ''
    }, `${code}: ${va} x ${vb} (resultado oficial)`);
    if (res && res.success) aplicados++; else falhas.push(code);
  });
  return { aplicados, falhas };
}
