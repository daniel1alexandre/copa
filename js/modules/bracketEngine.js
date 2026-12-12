// Posições estratégicas de BYEs para garantir os quadrantes: Top (1, 3, 6), Bottom (5, 4, 2)
const STANDARD_BYE_SLOTS_32 = [1, 30, 9, 22, 17, 14, 25, 6, 19, 11, 27, 3, 29, 5, 21, 13];

// Semifinal 13º–16º: R13_SEMI_1 (perdedores de R9_1 e R9_2) e R13_SEMI_2 (perdedores de R9_3 e R9_4)
function makeR21Semi(categoryId, idx) {
  return {
    id: `g_rev_r21_s${idx}`,
    code: `R21_SEMI_${idx}`,
    categoria_id: categoryId,
    bracket: 'reversa_17_24',
    fase: 'Semifinais (21º-24º)',
    descricao: `Semifinal 21º-24º (${idx === 1 ? 'A' : 'B'})`,
    lado_a: null,
    lado_b: null,
    is_bye: false,
    status: 'aguardando',
    proxima_fase: 'R21_FINAL',
    proxima_fase_slot: idx === 1 ? 'A' : 'B',
    proxima_fase_perdedor: 'R21_23LUGAR',
    proxima_fase_perdedor_slot: idx === 1 ? 'A' : 'B'
  };
}

function makeR13Semi(categoryId, idx) {
  return {
    id: `g_rev_r13_s${idx}`,
    code: `R13_SEMI_${idx}`,
    categoria_id: categoryId,
    bracket: 'reversa_13_16',
    fase: 'Semifinais (13º-16º)',
    descricao: `Semifinal 13º-16º (${idx === 1 ? 'A' : 'B'})`,
    lado_a: null,
    lado_b: null,
    is_bye: false,
    status: 'aguardando',
    quadra_id: null,
    horario: null,
    resultado_jogo1: null,
    placar_jogo1: '',
    resultado_jogo2: null,
    placar_jogo2: '',
    resultado_jogo3: null,
    placar_jogo3: '',
    vitorias_a: 0,
    vitorias_b: 0,
    vencedor_id: null,
    perdedor_id: null,
    proxima_fase: 'R13_FINAL',
    proxima_fase_slot: idx === 1 ? 'A' : 'B',
    proxima_fase_perdedor: 'R13_15LUGAR',
    proxima_fase_perdedor_slot: idx === 1 ? 'A' : 'B'
  };
}

export function createGraphBracket(federations, categoryId, categoryByes = []) {
  // Quantidade de BYEs = 32 - N (onde N é o total de equipes participantes)
  const numByes = Math.max(0, 32 - federations.length);

  // Separar as federações escolhidas para passar de BYE (respeitando rigorosamente a ordem de ranking e slots)
  const byeFeds = [];
  if (Array.isArray(categoryByes)) {
    for (let i = 0; i < numByes; i++) {
      const byeId = categoryByes[i];
      const fed = byeId ? federations.find(f => f.id === byeId) : null;
      byeFeds.push(fed || null);
    }
  }

  const byeSlots = STANDARD_BYE_SLOTS_32.slice(0, numByes);
  
  // Define os slots oponentes dos BYEs
  const byeOpponentSlots = byeSlots.map(s => s % 2 === 0 ? s + 1 : s - 1);

  const bracketSlots = Array(32).fill(null);
  
  // Posiciona os BYEs SOMENTE se houver federações expressamente escolhidas para passar de BYE
  const hasDefinedByes = byeFeds.some(Boolean);
  if (hasDefinedByes) {
    for (let i = 0; i < numByes; i++) {
      if (byeFeds[i]) {
        bracketSlots[byeSlots[i]] = { isBye: true, code: `B${i + 1}` };
        const oppSlot = byeOpponentSlots[i];
        bracketSlots[oppSlot] = byeFeds[i];
      }
    }
  }

  // Os demais slots ficam TODOS como null para preenchimento manual pelo usuário

  const games = [];

  // ==========================================
  // 1. CHAVE PRINCIPAL (C1 até C32)
  // ==========================================

  // 1ª FASE (Round of 32) -> 16 confrontos (C1 a C16)
  for (let i = 0; i < 16; i++) {
    const slotA = bracketSlots[i * 2];
    const slotB = bracketSlots[i * 2 + 1];
    const matchNum = i + 1;
    const gameId = `g_main_r32_${matchNum}`;
    const code = `C${matchNum}`;

    const isByeA = Boolean(slotA?.isBye);
    const isByeB = Boolean(slotB?.isBye);
    const hasBye = isByeA || isByeB;

    // Próximo jogo: Oitavas (C17 a C24)
    const nextGameNum = 17 + Math.floor(i / 2);
    const nextSlot = i % 2 === 0 ? 'A' : 'B';
    let revGameNum = 1 + Math.floor(i / 2);
    let revSlot = i % 2 === 0 ? 'A' : 'B';

    // Regra específica: No confronto R17_3 o primeiro estado é o perdedor de C7 (que vinha para R17_4),
    // e o perdedor de C5 (BYE) vai para R17_4, fazendo o perdedor de C8 ficar de BYE (em categorias com 27 estados).
    if (numByes === 5 && hasDefinedByes) {
      if (i === 4) { // C5
        revGameNum = 4;
        revSlot = 'A';
      } else if (i === 6) { // C7
        revGameNum = 3;
        revSlot = 'A';
      }
    }

    const teamA = isByeA ? null : slotA;
    const teamB = isByeB ? null : slotB;
    const advancingTeam = isByeA ? teamB : (isByeB ? teamA : null);
    const hasAdvanceWinner = Boolean(hasBye && advancingTeam && advancingTeam.id);

    const game = {
      id: gameId,
      code: code,
      categoria_id: categoryId,
      bracket: 'principal',
      fase: '1ª Fase',
      descricao: `1ª Fase (${matchNum})`,
      lado_a: teamA,
      lado_b: teamB,
      is_bye: hasBye,
      bye_slot: isByeA ? 'A' : (isByeB ? 'B' : null),
      status: hasAdvanceWinner ? 'encerrado' : 'aguardando',
      quadra_id: null,
      horario: null,
      resultado_jogo1: null,
      placar_jogo1: '',
      resultado_jogo2: null,
      placar_jogo2: '',
      resultado_jogo3: null,
      placar_jogo3: '',
      vitorias_a: 0,
      vitorias_b: 0,
      vencedor_id: hasAdvanceWinner ? advancingTeam.id : null,
      perdedor_id: null,
      proxima_fase: `C${nextGameNum}`,
      proxima_fase_slot: nextSlot,
      proxima_fase_perdedor: `R17_${revGameNum}`,
      proxima_fase_perdedor_slot: revSlot
    };

    games.push(game);
  }

  // OITAVAS DE FINAL (C17 a C24) -> 8 confrontos
  for (let i = 0; i < 8; i++) {
    const matchNum = 17 + i;
    const gameId = `g_main_r16_${matchNum}`;
    const code = `C${matchNum}`;
    const nextGameNum = 25 + Math.floor(i / 2);
    const nextSlot = i % 2 === 0 ? 'A' : 'B';

    // Perdedores das Oitavas vão para a Chave Reversa 9º–16º (R9_1 a R9_4)
    const revMatchIndex = Math.floor(i / 2);
    const revCode = `R9_${revMatchIndex + 1}`;
    const revSlot = i % 2 === 0 ? 'A' : 'B';

    games.push({
      id: gameId,
      code: code,
      categoria_id: categoryId,
      bracket: 'principal',
      fase: 'Oitavas de Final',
      descricao: `Oitavas (${i + 1})`,
      lado_a: null,
      lado_b: null,
      is_bye: false,
      status: 'aguardando',
      quadra_id: null,
      horario: null,
      resultado_jogo1: null,
      placar_jogo1: '',
      resultado_jogo2: null,
      placar_jogo2: '',
      resultado_jogo3: null,
      placar_jogo3: '',
      vitorias_a: 0,
      vitorias_b: 0,
      vencedor_id: null,
      perdedor_id: null,
      proxima_fase: `C${nextGameNum}`,
      proxima_fase_slot: nextSlot,
      proxima_fase_perdedor: revCode,
      proxima_fase_perdedor_slot: revSlot
    });
  }

  // QUARTAS DE FINAL (C25 a C28) -> 4 confrontos
  for (let i = 0; i < 4; i++) {
    const matchNum = 25 + i;
    const gameId = `g_main_qf_${matchNum}`;
    const code = `C${matchNum}`;
    const nextGameNum = 29 + Math.floor(i / 2);
    const nextSlot = i % 2 === 0 ? 'A' : 'B';

    // Perdedores das Quartas vão para Chave Reversa 5º–8º (R5_1 e R5_2)
    const revMatch = Math.floor(i / 2) + 1;
    const revSlot = i % 2 === 0 ? 'A' : 'B';

    games.push({
      id: gameId,
      code: code,
      categoria_id: categoryId,
      bracket: 'principal',
      fase: 'Quartas de Final',
      descricao: `Quartas (${i + 1})`,
      lado_a: null,
      lado_b: null,
      is_bye: false,
      status: 'aguardando',
      quadra_id: null,
      horario: null,
      resultado_jogo1: null,
      placar_jogo1: '',
      resultado_jogo2: null,
      placar_jogo2: '',
      resultado_jogo3: null,
      placar_jogo3: '',
      vitorias_a: 0,
      vitorias_b: 0,
      vencedor_id: null,
      perdedor_id: null,
      proxima_fase: `C${nextGameNum}`,
      proxima_fase_slot: nextSlot,
      proxima_fase_perdedor: `R5_${revMatch}`,
      proxima_fase_perdedor_slot: revSlot
    });
  }

  // SEMIFINAIS (C29 e C30)
  for (let i = 0; i < 2; i++) {
    const matchNum = 29 + i;
    const gameId = `g_main_sf_${matchNum}`;
    const code = `C${matchNum}`;
    const nextSlot = i === 0 ? 'A' : 'B';

    games.push({
      id: gameId,
      code: code,
      categoria_id: categoryId,
      bracket: 'principal',
      fase: 'Semifinais',
      descricao: `Semifinal ${i === 0 ? 'A' : 'B'}`,
      lado_a: null,
      lado_b: null,
      is_bye: false,
      status: 'aguardando',
      quadra_id: null,
      horario: null,
      resultado_jogo1: null,
      placar_jogo1: '',
      resultado_jogo2: null,
      placar_jogo2: '',
      resultado_jogo3: null,
      placar_jogo3: '',
      vitorias_a: 0,
      vitorias_b: 0,
      vencedor_id: null,
      perdedor_id: null,
      proxima_fase: 'C31', // Grande Final
      proxima_fase_slot: nextSlot,
      proxima_fase_perdedor: 'C32', // Disputa 3º Lugar
      proxima_fase_perdedor_slot: nextSlot
    });
  }

  // GRANDE FINAL (C31)
  games.push({
    id: 'g_main_final_31',
    code: 'C31',
    categoria_id: categoryId,
    bracket: 'principal',
    fase: 'Finais',
    descricao: 'Grande Final (1º e 2º Lugar)',
    lado_a: null,
    lado_b: null,
    is_bye: false,
    status: 'aguardando',
    quadra_id: null,
    horario: null,
    resultado_jogo1: null,
    placar_jogo1: '',
    resultado_jogo2: null,
    placar_jogo2: '',
    resultado_jogo3: null,
    placar_jogo3: '',
    vitorias_a: 0,
    vitorias_b: 0,
    vencedor_id: null,
    perdedor_id: null,
    proxima_fase: null,
    proxima_fase_slot: null,
    proxima_fase_perdedor: null,
    proxima_fase_perdedor_slot: null
  });

  // DISPUTA 3º LUGAR (C32)
  games.push({
    id: 'g_main_bronze_32',
    code: 'C32',
    categoria_id: categoryId,
    bracket: 'principal',
    fase: 'Finais',
    descricao: 'Disputa 3º e 4º Lugar',
    lado_a: null,
    lado_b: null,
    is_bye: false,
    status: 'aguardando',
    quadra_id: null,
    horario: null,
    resultado_jogo1: null,
    placar_jogo1: '',
    resultado_jogo2: null,
    placar_jogo2: '',
    resultado_jogo3: null,
    placar_jogo3: '',
    vitorias_a: 0,
    vitorias_b: 0,
    vencedor_id: null,
    perdedor_id: null,
    proxima_fase: null,
    proxima_fase_slot: null,
    proxima_fase_perdedor: null,
    proxima_fase_perdedor_slot: null
  });

  // ==========================================
  // 2. CHAVE REVERSA 5º–8º LUGAR (R5)
  // ==========================================
  games.push({
    id: 'g_rev_r5_1',
    code: 'R5_1',
    categoria_id: categoryId,
    bracket: 'reversa_5_8',
    fase: 'Semifinais (5º-8º)',
    descricao: 'Semifinal 5º-8º (A)',
    lado_a: null,
    lado_b: null,
    is_bye: false,
    status: 'aguardando',
    quadra_id: null,
    horario: null,
    resultado_jogo1: null,
    placar_jogo1: '',
    resultado_jogo2: null,
    placar_jogo2: '',
    resultado_jogo3: null,
    placar_jogo3: '',
    vitorias_a: 0,
    vitorias_b: 0,
    vencedor_id: null,
    perdedor_id: null,
    proxima_fase: 'R5_FINAL', // Final 5º lugar
    proxima_fase_slot: 'A',
    proxima_fase_perdedor: 'R5_7LUGAR', // Disputa 7º lugar
    proxima_fase_perdedor_slot: 'A'
  });

  games.push({
    id: 'g_rev_r5_2',
    code: 'R5_2',
    categoria_id: categoryId,
    bracket: 'reversa_5_8',
    fase: 'Semifinais (5º-8º)',
    descricao: 'Semifinal 5º-8º (B)',
    lado_a: null,
    lado_b: null,
    is_bye: false,
    status: 'aguardando',
    quadra_id: null,
    horario: null,
    resultado_jogo1: null,
    placar_jogo1: '',
    resultado_jogo2: null,
    placar_jogo2: '',
    resultado_jogo3: null,
    placar_jogo3: '',
    vitorias_a: 0,
    vitorias_b: 0,
    vencedor_id: null,
    perdedor_id: null,
    proxima_fase: 'R5_FINAL',
    proxima_fase_slot: 'B',
    proxima_fase_perdedor: 'R5_7LUGAR',
    proxima_fase_perdedor_slot: 'B'
  });

  games.push({
    id: 'g_rev_r5_final',
    code: 'R5_FINAL',
    categoria_id: categoryId,
    bracket: 'reversa_5_8',
    fase: 'Finais (5º-8º)',
    descricao: 'Disputa 5º Lugar',
    lado_a: null,
    lado_b: null,
    is_bye: false,
    status: 'aguardando',
    quadra_id: null,
    horario: null,
    resultado_jogo1: null,
    placar_jogo1: '',
    resultado_jogo2: null,
    placar_jogo2: '',
    resultado_jogo3: null,
    placar_jogo3: '',
    vitorias_a: 0,
    vitorias_b: 0,
    vencedor_id: null,
    perdedor_id: null,
    proxima_fase: null,
    proxima_fase_slot: null,
    proxima_fase_perdedor: null,
    proxima_fase_perdedor_slot: null
  });

  games.push({
    id: 'g_rev_r5_7',
    code: 'R5_7LUGAR',
    categoria_id: categoryId,
    bracket: 'reversa_5_8',
    fase: 'Finais (5º-8º)',
    descricao: 'Disputa 7º Lugar',
    lado_a: null,
    lado_b: null,
    is_bye: false,
    status: 'aguardando',
    quadra_id: null,
    horario: null,
    resultado_jogo1: null,
    placar_jogo1: '',
    resultado_jogo2: null,
    placar_jogo2: '',
    resultado_jogo3: null,
    placar_jogo3: '',
    vitorias_a: 0,
    vitorias_b: 0,
    vencedor_id: null,
    perdedor_id: null,
    proxima_fase: null,
    proxima_fase_slot: null,
    proxima_fase_perdedor: null,
    proxima_fase_perdedor_slot: null
  });

  // ==========================================
  // 3. CHAVE REVERSA 9º–16º LUGAR (R9)
  // ==========================================
  // R9_1 a R9_4 (Quartas Reversas para os 8 perdedores das Oitavas)
  for (let i = 1; i <= 4; i++) {
    games.push({
      id: `g_rev_r9_${i}`,
      code: `R9_${i}`,
      categoria_id: categoryId,
      bracket: 'reversa_9_16',
      fase: 'Quartas de Final (9º-16º)',
      descricao: `Quartas 9º-16º (${i})`,
      lado_a: null,
      lado_b: null,
      is_bye: false,
      status: 'aguardando',
      quadra_id: null,
      horario: null,
      resultado_jogo1: null,
      placar_jogo1: '',
      resultado_jogo2: null,
      placar_jogo2: '',
      resultado_jogo3: null,
      placar_jogo3: '',
      vitorias_a: 0,
      vitorias_b: 0,
      vencedor_id: null,
      perdedor_id: null,
      proxima_fase: i <= 2 ? 'R9_SEMI_1' : 'R9_SEMI_2', // Vencedores disputam 9º-12º
      proxima_fase_slot: i % 2 === 1 ? 'A' : 'B',
      proxima_fase_perdedor: i <= 2 ? 'R13_SEMI_1' : 'R13_SEMI_2', // Perdedores jogam semifinal 13º-16º entre si (espelho da árvore)
      proxima_fase_perdedor_slot: i % 2 === 1 ? 'A' : 'B'
    });
  }

  // Semis 9º–12º (1 por quadrante) e Finais 9º–16º (4 disputas no centro)
  games.push({
    id: 'g_rev_r9_s1',
    code: 'R9_SEMI_1',
    categoria_id: categoryId,
    bracket: 'reversa_9_16',
    fase: 'Semifinais (9º-16º)',
    descricao: 'Semifinal 9º-12º (A)',
    lado_a: null, lado_b: null, is_bye: false, status: 'aguardando',
    proxima_fase: 'R9_FINAL', proxima_fase_slot: 'A',
    proxima_fase_perdedor: 'R9_11LUGAR', proxima_fase_perdedor_slot: 'A'
  });
  games.push({
    id: 'g_rev_r9_s2',
    code: 'R9_SEMI_2',
    categoria_id: categoryId,
    bracket: 'reversa_9_16',
    fase: 'Semifinais (9º-16º)',
    descricao: 'Semifinal 9º-12º (B)',
    lado_a: null, lado_b: null, is_bye: false, status: 'aguardando',
    proxima_fase: 'R9_FINAL', proxima_fase_slot: 'B',
    proxima_fase_perdedor: 'R9_11LUGAR', proxima_fase_perdedor_slot: 'B'
  });
  games.push({
    id: 'g_rev_r9_final',
    code: 'R9_FINAL',
    categoria_id: categoryId,
    bracket: 'reversa_9_16',
    fase: 'Finais (9º-16º)',
    descricao: 'Disputa 9º Lugar',
    lado_a: null, lado_b: null, is_bye: false, status: 'aguardando'
  });
  games.push({
    id: 'g_rev_r9_11',
    code: 'R9_11LUGAR',
    categoria_id: categoryId,
    bracket: 'reversa_9_16',
    fase: 'Finais (9º-16º)',
    descricao: 'Disputa 11º Lugar',
    lado_a: null, lado_b: null, is_bye: false, status: 'aguardando'
  });
  // Semifinais 13º–16º (perdedores das Quartas 9º–16º): 1 por quadrante, espelhando a árvore
  games.push(makeR13Semi(categoryId, 1));
  games.push(makeR13Semi(categoryId, 2));
  games.push({
    id: 'g_rev_r13_final',
    code: 'R13_FINAL',
    categoria_id: categoryId,
    bracket: 'reversa_13_16',
    fase: 'Finais (13º-16º)',
    descricao: 'Disputa 13º Lugar',
    lado_a: null, lado_b: null, is_bye: false, status: 'aguardando'
  });
  games.push({
    id: 'g_rev_r13_15',
    code: 'R13_15LUGAR',
    categoria_id: categoryId,
    bracket: 'reversa_13_16',
    fase: 'Finais (13º-16º)',
    descricao: 'Disputa 15º Lugar',
    lado_a: null, lado_b: null, is_bye: false, status: 'aguardando'
  });

  // ==========================================
  // 4. CHAVE REVERSA 17º–24º LUGAR (R17)
  // ==========================================
  // 1ª Rodada: R17_1 a R17_8
  for (let i = 1; i <= 8; i++) {
    const qfNum = Math.floor((i - 1) / 2) + 1;
    const qfSlot = i % 2 === 1 ? 'A' : 'B';
    const loserQfNum = Math.floor((i - 1) / 2) + 1;
    const loserSlot = i % 2 === 1 ? 'A' : 'B';

    let r17ByeSlot = null;
    if (numByes === 5 && hasDefinedByes) {
      if (i === 1) r17ByeSlot = 'A';
      else if (i === 4) r17ByeSlot = 'A';
      else if (i === 5) r17ByeSlot = 'A';
      else if (i === 6) r17ByeSlot = 'B';
      else if (i === 8) r17ByeSlot = 'B';
    }

    games.push({
      id: `g_rev_r17_${i}`,
      code: `R17_${i}`,
      categoria_id: categoryId,
      bracket: 'reversa_17_24',
      fase: '1ª Rodada (17º-24º)',
      descricao: `1ª Rodada 17º-24º (${i})`,
      lado_a: null,
      lado_b: null,
      is_bye: false,
      bye_slot: r17ByeSlot,
      status: 'aguardando',
      proxima_fase: `R17_Q${qfNum}`,
      proxima_fase_slot: qfSlot,
      proxima_fase_perdedor: `R25_Q${loserQfNum}`,
      proxima_fase_perdedor_slot: loserSlot
    });
  }

  // Quartas 17º-24º: R17_Q1 a R17_Q4
  for (let i = 1; i <= 4; i++) {
    games.push({
      id: `g_rev_r17_q${i}`,
      code: `R17_Q${i}`,
      categoria_id: categoryId,
      bracket: 'reversa_17_24',
      fase: 'Quartas de Final (17º-24º)',
      descricao: `Quartas 17º-24º (${i})`,
      lado_a: null,
      lado_b: null,
      is_bye: false,
      status: 'aguardando',
      proxima_fase: i <= 2 ? 'R17_SEMI_1' : 'R17_SEMI_2',
      proxima_fase_slot: i % 2 === 1 ? 'A' : 'B',
      proxima_fase_perdedor: i <= 2 ? 'R21_SEMI_1' : 'R21_SEMI_2', // Perdedores das quartas jogam as semifinais 21º-24º
      proxima_fase_perdedor_slot: i % 2 === 1 ? 'A' : 'B'
    });
  }

  // ==========================================
  // 5. CHAVE REVERSA 25º–27º LUGAR (R25)
  // ==========================================
  // Quartas 25º-27º: R25_Q1 a R25_Q4
  for (let i = 1; i <= 4; i++) {
    let r25ByeSlot = null;
    if (numByes === 5 && hasDefinedByes) {
      if (i === 1) r25ByeSlot = 'A';
      else if (i === 2) r25ByeSlot = 'B';
      else if (i === 4) r25ByeSlot = 'B';
    }

    games.push({
      id: `g_rev_r25_q${i}`,
      code: `R25_Q${i}`,
      categoria_id: categoryId,
      bracket: 'reversa_25_27',
      fase: 'Quartas de Final (25º-27º)',
      descricao: `Quartas 25º-27º (${i})`,
      lado_a: null,
      lado_b: null,
      is_bye: (i === 3 && numByes === 5 && hasDefinedByes),
      bye_slot: r25ByeSlot,
      status: (i === 3 && numByes === 5 && hasDefinedByes) ? 'encerrado' : 'aguardando',
      proxima_fase: i <= 2 ? 'R25_SEMI_1' : 'R25_SEMI_2',
      proxima_fase_slot: i % 2 === 1 ? 'A' : 'B'
    });
  }

  // Semifinais 17º-20º (1 por quadrante: esquerda R17_SEMI_1 e direita R17_SEMI_2)
  games.push({
    id: 'g_rev_r17_s1',
    code: 'R17_SEMI_1',
    categoria_id: categoryId,
    bracket: 'reversa_17_24',
    fase: 'Semifinais (17º-24º)',
    descricao: 'Semifinal 17º-20º (A)',
    lado_a: null, lado_b: null, is_bye: false, status: 'aguardando',
    proxima_fase: 'R17_FINAL', proxima_fase_slot: 'A',
    proxima_fase_perdedor: 'R17_19LUGAR', proxima_fase_perdedor_slot: 'A'
  });
  games.push({
    id: 'g_rev_r17_s2',
    code: 'R17_SEMI_2',
    categoria_id: categoryId,
    bracket: 'reversa_17_24',
    fase: 'Semifinais (17º-24º)',
    descricao: 'Semifinal 17º-20º (B)',
    lado_a: null, lado_b: null, is_bye: false, status: 'aguardando',
    proxima_fase: 'R17_FINAL', proxima_fase_slot: 'B',
    proxima_fase_perdedor: 'R17_19LUGAR', proxima_fase_perdedor_slot: 'B'
  });

  // Semifinais 21º-24º (perdedores das quartas 17º-24º)
  games.push(makeR21Semi(categoryId, 1));
  games.push(makeR21Semi(categoryId, 2));

  // Semifinais 25º-27º
  games.push({
    id: 'g_rev_r25_s1',
    code: 'R25_SEMI_1',
    categoria_id: categoryId,
    bracket: 'reversa_25_27',
    fase: 'Semifinais (25º-27º)',
    descricao: 'Semifinal 25º-27º (A)',
    lado_a: null, lado_b: null, is_bye: false, status: 'aguardando',
    proxima_fase: 'R25_FINAL', proxima_fase_slot: 'A'
  });
  games.push({
    id: 'g_rev_r25_s2',
    code: 'R25_SEMI_2',
    categoria_id: categoryId,
    bracket: 'reversa_25_27',
    fase: 'Semifinais (25º-27º)',
    descricao: 'Semifinal 25º-27º (B)',
    lado_a: null, lado_b: null,
    is_bye: false,
    bye_slot: (numByes === 5 && hasDefinedByes) ? 'A' : null,
    status: 'aguardando',
    proxima_fase: 'R25_FINAL', proxima_fase_slot: 'B'
  });

  // Finais 17º a 24º
  games.push({
    id: 'g_rev_r17_final',
    code: 'R17_FINAL',
    categoria_id: categoryId,
    bracket: 'reversa_17_24',
    fase: 'Finais (17º ao 24º)',
    descricao: 'Disputa 17º Lugar',
    lado_a: null, lado_b: null, is_bye: false, status: 'aguardando'
  });
  games.push({
    id: 'g_rev_r17_19',
    code: 'R17_19LUGAR',
    categoria_id: categoryId,
    bracket: 'reversa_17_24',
    fase: 'Finais (17º ao 24º)',
    descricao: 'Disputa 19º Lugar',
    lado_a: null, lado_b: null, is_bye: false, status: 'aguardando'
  });
  games.push({
    id: 'g_rev_r21_final',
    code: 'R21_FINAL',
    categoria_id: categoryId,
    bracket: 'reversa_17_24',
    fase: 'Finais (17º ao 24º)',
    descricao: 'Disputa 21º Lugar',
    lado_a: null, lado_b: null, is_bye: false, status: 'aguardando'
  });
  games.push({
    id: 'g_rev_r21_23',
    code: 'R21_23LUGAR',
    categoria_id: categoryId,
    bracket: 'reversa_17_24',
    fase: 'Finais (17º ao 24º)',
    descricao: 'Disputa 23º Lugar',
    lado_a: null, lado_b: null, is_bye: false, status: 'aguardando'
  });

  // Final 25º Lugar (25º e 26º)
  games.push({
    id: 'g_rev_r25_final',
    code: 'R25_FINAL',
    categoria_id: categoryId,
    bracket: 'reversa_25_27',
    fase: 'Final (25º e 26º Lugar)',
    descricao: 'Disputa 25º Lugar',
    lado_a: null, lado_b: null, is_bye: false, status: 'aguardando'
  });

  // ==========================================
  // Propaga automaticamente os BYEs iniciais para as Oitavas!
  // ==========================================
  propagateAllByes(games);

  return games;
}

// Verifica se um determinado slot ('A' ou 'B') de um confronto é uma VAGA LIVRE (BYE)
// Somente quando o próprio confronto estiver explicitamente marcado como BYE pelo administrador.
export function isSlotVagaLivre(games, game, slot) {
  if (!game || !game.is_bye) return false;
  if (game.bye_slot) {
    return game.bye_slot === slot;
  }
  if (slot === 'A') return !game.lado_a && Boolean(game.lado_b);
  if (slot === 'B') return !game.lado_b && Boolean(game.lado_a);
  return false;
}

// Normaliza metadados (fase, bracket, descrição) para corrigir eventuais strings corrompidas e alinhar o grafo
export function normalizeCategoryGames(games = []) {
  if (!Array.isArray(games)) return games;

  // Semifinais 21º–24º: garante que existam (perdedores das quartas 17º–24º jogam semifinal)
  const hasR17Q = games.some(g => g && g.code === 'R17_Q1');
  if (hasR17Q) {
    const catId = games.find(g => g && g.code === 'R17_Q1').categoria_id;
    [1, 2].forEach(idx => {
      if (!games.some(g => g && g.code === `R21_SEMI_${idx}`)) games.push(makeR21Semi(catId, idx));
    });
    // Migração: disputas 21º/23º antes recebiam os perdedores das quartas direto
    const needsReset = games.some(g => g && /^R17_Q[1-4]$/.test(g.code) && !/^R21_SEMI_/.test(g.proxima_fase_perdedor || ''));
    if (needsReset) {
      games.forEach(g => {
        if (g && (g.code === 'R21_FINAL' || g.code === 'R21_23LUGAR')) {
          g.lado_a = null;
          g.lado_b = null;
          resetGameResult(g);
        }
      });
    }
  }

  // Semifinais 13º–16º: cria nas categorias que ainda não tinham e refaz as disputas de 13º/15º,
  // que antes recebiam os perdedores das Quartas 9º–16º diretamente
  const hasR9 = games.some(g => g && g.code === 'R9_1');
  const hasR13Semis = games.some(g => g && g.code === 'R13_SEMI_1') && games.some(g => g && g.code === 'R13_SEMI_2');
  if (hasR9 && !hasR13Semis) {
    const catId = games.find(g => g && g.code === 'R9_1').categoria_id;
    [1, 2].forEach(idx => {
      if (!games.some(g => g && g.code === `R13_SEMI_${idx}`)) games.push(makeR13Semi(catId, idx));
    });
    games.forEach(g => {
      if (g && (g.code === 'R13_FINAL' || g.code === 'R13_15LUGAR')) {
        g.lado_a = null;
        g.lado_b = null;
        resetGameResult(g);
      }
    });
  }

  games.forEach(g => {
    if (!g || !g.code) return;
    const mR32 = g.code.match(/^C([1-9]|1[0-6])$/);
    if (mR32) {
      const idx = parseInt(mR32[1], 10);
      g.bracket = 'principal';
      g.fase = '1ª Fase';
      g.descricao = `1ª Fase (${idx})`;
      const nextGameNum = 17 + Math.floor((idx - 1) / 2);
      const nextSlot = (idx - 1) % 2 === 0 ? 'A' : 'B';
      const revGameNum = 1 + Math.floor((idx - 1) / 2);
      const revSlot = (idx - 1) % 2 === 0 ? 'A' : 'B';
      g.proxima_fase = `C${nextGameNum}`;
      g.proxima_fase_slot = nextSlot;
      g.proxima_fase_perdedor = `R17_${revGameNum}`;
      g.proxima_fase_perdedor_slot = revSlot;
      return;
    }
    const mOit = g.code.match(/^C(1[7-9]|2[0-4])$/);
    if (mOit) {
      g.bracket = 'principal';
      g.fase = 'Oitavas de Final';
      return;
    }
    const mQrt = g.code.match(/^C(2[5-8])$/);
    if (mQrt) {
      g.bracket = 'principal';
      g.fase = 'Quartas de Final';
      return;
    }
    if (g.code === 'C29' || g.code === 'C30') {
      g.bracket = 'principal';
      g.fase = 'Semifinais';
      return;
    }
    if (g.code === 'C31' || g.code === 'C32') {
      g.bracket = 'principal';
      g.fase = 'Finais';
      return;
    }
    if (g.code.startsWith('R13_')) {
      g.bracket = 'reversa_13_16';
      if (g.code === 'R13_SEMI_1' || g.code === 'R13_SEMI_2') {
        const idx = g.code.endsWith('1') ? 1 : 2;
        g.fase = 'Semifinais (13º-16º)';
        g.proxima_fase = 'R13_FINAL';
        g.proxima_fase_slot = idx === 1 ? 'A' : 'B';
        g.proxima_fase_perdedor = 'R13_15LUGAR';
        g.proxima_fase_perdedor_slot = idx === 1 ? 'A' : 'B';
      } else {
        g.fase = 'Finais (13º-16º)';
      }
      return;
    }
    if (g.code.startsWith('R9_')) {
      g.bracket = 'reversa_9_16';
      const mR9Q = g.code.match(/^R9_([1-4])$/);
      if (mR9Q) {
        const idx = parseInt(mR9Q[1], 10);
        g.fase = 'Quartas de Final (9º-16º)';
        g.proxima_fase = idx <= 2 ? 'R9_SEMI_1' : 'R9_SEMI_2';
        g.proxima_fase_slot = idx % 2 === 1 ? 'A' : 'B';
        g.proxima_fase_perdedor = idx <= 2 ? 'R13_SEMI_1' : 'R13_SEMI_2';
        g.proxima_fase_perdedor_slot = idx % 2 === 1 ? 'A' : 'B';
      } else if (g.code === 'R9_SEMI_1' || g.code === 'R9_SEMI_2') {
        const idx = g.code.endsWith('1') ? 1 : 2;
        g.fase = 'Semifinais (9º-16º)';
        g.proxima_fase = 'R9_FINAL';
        g.proxima_fase_slot = idx === 1 ? 'A' : 'B';
        g.proxima_fase_perdedor = 'R9_11LUGAR';
        g.proxima_fase_perdedor_slot = idx === 1 ? 'A' : 'B';
      } else {
        g.fase = 'Finais (9º-16º)';
      }
      return;
    }
    if (g.code.startsWith('R25_')) {
      g.bracket = 'reversa_25_27';
      if (g.code.startsWith('R25_Q')) g.fase = 'Quartas de Final (25º-27º)';
      else if (g.code.startsWith('R25_SEMI')) g.fase = 'Semifinais (25º-27º)';
      else if (g.code === 'R25_FINAL') g.fase = 'Final (25º e 26º Lugar)';
      return;
    }
    if (g.bracket === 'reversa_17_27' || g.code.startsWith('R17_') || g.code.startsWith('R21_')) {
      g.bracket = 'reversa_17_24';
      const mR17Q = g.code.match(/^R17_Q([1-4])$/);
      if (/^R17_[1-8]$/.test(g.code)) {
        g.fase = '1ª Rodada (17º-24º)';
      } else if (mR17Q) {
        const idx = parseInt(mR17Q[1], 10);
        g.fase = 'Quartas de Final (17º-24º)';
        g.proxima_fase = idx <= 2 ? 'R17_SEMI_1' : 'R17_SEMI_2';
        g.proxima_fase_slot = idx % 2 === 1 ? 'A' : 'B';
        g.proxima_fase_perdedor = idx <= 2 ? 'R21_SEMI_1' : 'R21_SEMI_2';
        g.proxima_fase_perdedor_slot = idx % 2 === 1 ? 'A' : 'B';
      } else if (g.code === 'R21_SEMI_1' || g.code === 'R21_SEMI_2') {
        const idx = g.code.endsWith('1') ? 1 : 2;
        g.fase = 'Semifinais (21º-24º)';
        g.proxima_fase = 'R21_FINAL';
        g.proxima_fase_slot = idx === 1 ? 'A' : 'B';
        g.proxima_fase_perdedor = 'R21_23LUGAR';
        g.proxima_fase_perdedor_slot = idx === 1 ? 'A' : 'B';
      } else if (g.code === 'R17_SEMI_1' || g.code === 'R17_SEMI_2') {
        const idx = g.code.endsWith('1') ? 1 : 2;
        g.fase = 'Semifinais (17º-24º)';
        g.proxima_fase = 'R17_FINAL';
        g.proxima_fase_slot = idx === 1 ? 'A' : 'B';
        g.proxima_fase_perdedor = 'R17_19LUGAR';
        g.proxima_fase_perdedor_slot = idx === 1 ? 'A' : 'B';
      } else if (g.code.includes('_FINAL') || g.code.includes('_19LUGAR') || g.code.includes('_23LUGAR')) {
        g.fase = 'Finais (17º ao 24º)';
      }
    }
  });
  return games;
}

export function isFirstRoundGame(g) {
  return Boolean(g && (g.fase === '1ª Fase' || /^C([1-9]|1[0-6])$/.test(g.code || '')));
}

// Modo manual na saída da 1ª fase: não sobrescreve automaticamente Oitavas ou R17_1..R17_8
export function syncFirstRoundLosers(games = []) {
  if (!Array.isArray(games)) return games;
  normalizeCategoryGames(games);
  return games;
}

// Zera o resultado de um confronto (mantém equipes e BYE), usado quando um time que o alimentava mudou
function resetGameResult(game) {
  game.placar_confronto = '';
  game.resultado_jogo1 = null; game.placar_jogo1 = '';
  game.resultado_jogo2 = null; game.placar_jogo2 = '';
  game.resultado_jogo3 = null; game.placar_jogo3 = '';
  game.vitorias_a = 0;
  game.vitorias_b = 0;
  game.vencedor_id = null;
  game.perdedor_id = null;
  if (game.is_bye) {
    game.status = 'aguardando';
  } else {
    game.status = (game.lado_a && game.lado_b) ? 'em espera' : 'aguardando';
  }
}

// Remove uma equipe (vencedora ou perdedora de "game") do confronto seguinte e desfaz em cascata
// qualquer resultado que dependa dela, nas chaves de vencedores e nas chaves reversas.
export function clearTeamDownstream(games, game, kind, teamId, depth = 0) {
  if (!Array.isArray(games) || !game || !teamId || depth > 20) return;

  const isWinner = kind === 'winner';
  const targetCode = isWinner ? game.proxima_fase : game.proxima_fase_perdedor;
  const targetSlot = isWinner ? game.proxima_fase_slot : game.proxima_fase_perdedor_slot;
  if (!targetCode) return;

  const next = games.find(g => g.code === targetCode);
  if (!next) return;

  const slotKey = targetSlot === 'A' ? 'lado_a' : (targetSlot === 'B' ? 'lado_b' : null);
  const holdsTeam = slotKey
    ? next[slotKey]?.id === teamId
    : (next.lado_a?.id === teamId || next.lado_b?.id === teamId);
  if (!holdsTeam) return;

  // Resultados já lançados no confronto seguinte deixam de valer: desfaz o que ele propagou
  if (next.vencedor_id) clearTeamDownstream(games, next, 'winner', next.vencedor_id, depth + 1);
  if (next.perdedor_id) clearTeamDownstream(games, next, 'loser', next.perdedor_id, depth + 1);

  if (slotKey) {
    next[slotKey] = null;
  } else if (next.lado_a?.id === teamId) {
    next.lado_a = null;
  } else {
    next.lado_b = null;
  }
  resetGameResult(next);
}

// Coloca uma equipe no lado indicado de um confronto. Se já havia OUTRA equipe ali, o resultado
// lançado nesse confronto deixa de valer e é desfeito em cascata.
function setSlotTeam(games, game, slot, team) {
  const key = slot === 'A' ? 'lado_a' : 'lado_b';
  const current = game[key];
  if (current && team && current.id !== team.id) {
    if (game.vencedor_id) clearTeamDownstream(games, game, 'winner', game.vencedor_id);
    if (game.perdedor_id) clearTeamDownstream(games, game, 'loser', game.perdedor_id);
    resetGameResult(game);
  }
  game[key] = team;
}

// Remove propagação de vencedor/perdedor gerada por um confronto (vale também para a 1ª Fase,
// cujo perdedor continua sendo definido manualmente)
export function clearPostFirstRoundPropagation(games, game, oldWinnerId, oldLoserId, depth = 0) {
  if (!Array.isArray(games) || !game || depth > 12) return;
  if (oldWinnerId) clearTeamDownstream(games, game, 'winner', oldWinnerId, depth);
  if (oldLoserId && !isFirstRoundGame(game)) clearTeamDownstream(games, game, 'loser', oldLoserId, depth);
}

// Propaga automaticamente vencedor, BYE e perdedor de um único confronto.
// Na 1ª Fase só o VENCEDOR (inclusive quem passa por BYE) avança, direto para as Oitavas;
// o perdedor da 1ª Fase continua sendo definido manualmente.
export function propagatePostFirstRoundFrom(games, sourceGame, depth = 0) {
  let winnerPropagated = null;
  let loserPropagated = null;

  if (!Array.isArray(games) || !sourceGame || depth > 12) {
    return { winnerPropagated, loserPropagated };
  }
  const firstRound = isFirstRoundGame(sourceGame);

  if (sourceGame.is_bye) {
    const byeWinner = sourceGame.bye_slot === 'A'
      ? sourceGame.lado_b
      : (sourceGame.bye_slot === 'B' ? sourceGame.lado_a : (sourceGame.lado_a || sourceGame.lado_b));
    if (!byeWinner) {
      sourceGame.vencedor_id = null;
      sourceGame.perdedor_id = null;
      sourceGame.status = 'aguardando';
      return { winnerPropagated, loserPropagated };
    }
    sourceGame.vencedor_id = byeWinner.id;
    sourceGame.perdedor_id = null;
    sourceGame.status = 'encerrado';
  }

  const winnerTeam = sourceGame.vencedor_id
    ? (sourceGame.lado_a?.id === sourceGame.vencedor_id
      ? sourceGame.lado_a
      : (sourceGame.lado_b?.id === sourceGame.vencedor_id ? sourceGame.lado_b : null))
    : null;

  const loserTeam = (!firstRound && !sourceGame.is_bye && sourceGame.perdedor_id)
    ? (sourceGame.lado_a?.id === sourceGame.perdedor_id
      ? sourceGame.lado_a
      : (sourceGame.lado_b?.id === sourceGame.perdedor_id ? sourceGame.lado_b : null))
    : null;

  const deliver = (targetCode, slot, team) => {
    const target = games.find(g => g.code === targetCode);
    if (!target) return null;
    if (slot === 'A' || slot === 'B') {
      setSlotTeam(games, target, slot, team);
    } else if (!target.lado_a) {
      target.lado_a = team;
    } else if (!target.lado_b && target.lado_a.id !== team.id) {
      target.lado_b = team;
    }
    if (target.is_bye) {
      propagatePostFirstRoundFrom(games, target, depth + 1);
    } else if (target.lado_a && target.lado_b && target.status === 'aguardando') {
      target.status = 'em espera';
    }
    return { code: target.code, fase: target.fase, team: team.nome };
  };

  if (winnerTeam && sourceGame.proxima_fase) {
    winnerPropagated = deliver(sourceGame.proxima_fase, sourceGame.proxima_fase_slot, winnerTeam);
  }
  if (loserTeam && sourceGame.proxima_fase_perdedor) {
    loserPropagated = deliver(sourceGame.proxima_fase_perdedor, sourceGame.proxima_fase_perdedor_slot, loserTeam);
  }

  return { winnerPropagated, loserPropagated };
}


// ============================================================
// BYEs ESTRUTURAIS (chaves reversas 17º–24º e 25º–27º)
// ============================================================
// Quando um confronto é BYE (ou vazio), não existe perdedor/vencedor para alimentar a vaga seguinte.
// Estas rotinas descobrem essas vagas livres e fazem o estado restante avançar sozinho.
const R17_FIRST_ROUND_RE = /^R17_[1-8]$/;

function structuralSlotIsBye(games, game, slot) {
  const winnerFeeders = games.filter(f => f.proxima_fase === game.code && f.proxima_fase_slot === slot);
  const loserFeeders = games.filter(f => f.proxima_fase_perdedor === game.code && f.proxima_fase_perdedor_slot === slot);
  if (!winnerFeeders.length && !loserFeeders.length) return false;
  const winnerVoid = winnerFeeders.length > 0 && winnerFeeders.every(f => f.is_void);
  const loserNone = loserFeeders.length > 0 && loserFeeders.every(f => f.is_bye);
  return winnerVoid || loserNone;
}

function clearAutoByeFlags(games, game) {
  if (game.vencedor_id) clearTeamDownstream(games, game, 'winner', game.vencedor_id);
  game.is_bye = false;
  game.is_void = false;
  game.bye_auto = false;
  game.bye_slot = null;
  game.vencedor_id = null;
  game.perdedor_id = null;
  game.status = (game.lado_a && game.lado_b) ? 'em espera' : 'aguardando';
}

function setAutoBye(games, game, byeSlot) {
  const keepKey = byeSlot === 'A' ? 'lado_b' : 'lado_a';
  const byeKey = byeSlot === 'A' ? 'lado_a' : 'lado_b';
  const activeTeam = game[keepKey];
  const newWinnerId = activeTeam?.id || null;

  if (game.is_bye && game.bye_auto && !game.is_void && game.bye_slot === byeSlot && game.vencedor_id === newWinnerId) {
    return false;
  }
  if (game.vencedor_id && game.vencedor_id !== newWinnerId) {
    clearTeamDownstream(games, game, 'winner', game.vencedor_id);
  }
  game[byeKey] = null;
  game.is_bye = true;
  game.is_void = false;
  game.bye_auto = true;
  game.bye_slot = byeSlot;
  game.vencedor_id = newWinnerId;
  game.perdedor_id = null;
  game.status = newWinnerId ? 'encerrado' : 'aguardando';
  if (newWinnerId) propagatePostFirstRoundFrom(games, game);
  return true;
}

function setAutoVoid(games, game) {
  if (game.is_bye && game.is_void && game.bye_auto) return false;
  if (game.vencedor_id) clearTeamDownstream(games, game, 'winner', game.vencedor_id);
  game.lado_a = null;
  game.lado_b = null;
  game.is_bye = true;
  game.is_void = true;
  game.bye_auto = true;
  game.bye_slot = null;
  game.vencedor_id = null;
  game.perdedor_id = null;
  game.status = 'encerrado';
  return true;
}

// Com a 1ª Fase toda decidida e todos os perdedores já colocados em R17_1..R17_8, as vagas que
// continuam vazias são BYEs (os estados que vieram de BYE na 1ª Fase não têm perdedor para enviar).
function inferR17Byes(games) {
  const r17 = games.filter(g => R17_FIRST_ROUND_RE.test(g.code || ''));
  if (!r17.length) return false;

  const firstRound = games.filter(g => isFirstRoundGame(g));
  const firstRoundDone = firstRound.length > 0 && firstRound.every(g => {
    if (g.is_bye) return Boolean(g.vencedor_id);
    return g.status === 'encerrado' && Boolean(g.vencedor_id);
  });
  const realLosers = firstRound.filter(g => !g.is_bye).length;
  const placed = r17.reduce((n, g) => n + (g.lado_a ? 1 : 0) + (g.lado_b ? 1 : 0), 0);
  const complete = firstRoundDone && placed === realLosers;

  let changed = false;
  for (const g of r17) {
    if (!complete) {
      if (g.bye_auto && g.is_bye) { clearAutoByeFlags(games, g); changed = true; }
      continue;
    }
    if (g.is_bye && !g.bye_auto) continue; // BYE marcado manualmente
    const emptyA = !g.lado_a;
    const emptyB = !g.lado_b;
    if (emptyA && emptyB) {
      changed = setAutoVoid(games, g) || changed;
    } else if (emptyA || emptyB) {
      changed = setAutoBye(games, g, emptyA ? 'A' : 'B') || changed;
    } else if (g.bye_auto && g.is_bye) {
      clearAutoByeFlags(games, g);
      changed = true;
    }
  }
  return changed;
}

// Detecta vagas livres (BYE) criadas pela estrutura da chave e faz o estado restante avançar
export function applyStructuralByes(games) {
  if (!Array.isArray(games) || !games.length) return;

  for (let iter = 0; iter < 12; iter++) {
    let changed = inferR17Byes(games);

    for (const g of games) {
      if (!g || isFirstRoundGame(g) || R17_FIRST_ROUND_RE.test(g.code || '')) continue;

      const byeA = structuralSlotIsBye(games, g, 'A');
      const byeB = structuralSlotIsBye(games, g, 'B');

      if (g.is_bye && !g.bye_auto) continue; // BYE marcado manualmente: respeita

      if (byeA && byeB) {
        changed = setAutoVoid(games, g) || changed;
      } else if (byeA || byeB) {
        const slot = byeA ? 'A' : 'B';
        // Se já existe um estado na vaga que seria BYE, o confronto foi montado à mão: não mexe
        if ((slot === 'A' && g.lado_a) || (slot === 'B' && g.lado_b)) continue;
        changed = setAutoBye(games, g, slot) || changed;
      } else if (g.bye_auto && g.is_bye) {
        clearAutoByeFlags(games, g);
        changed = true;
      }
    }

    if (!changed) break;
  }
}

// Propaga vencedores e BYEs (e, após a 1ª Fase, também os perdedores) pelo grafo inteiro
// fillOnly: só preenche vagas vazias, sem substituir equipes já colocadas (usado ao carregar dados salvos)
export function propagateAllByes(games, { fillOnly = false } = {}) {
  if (!Array.isArray(games)) return;
  let changed = true;
  let iterations = 0;

  while (changed && iterations < 30) {
    changed = false;
    iterations++;

    for (const g of games) {
      const firstRound = isFirstRoundGame(g);

      if (g.is_bye) {
        const byeWin = g.bye_slot === 'A' ? g.lado_b : (g.bye_slot === 'B' ? g.lado_a : (g.lado_a || g.lado_b));
        if (byeWin && (g.vencedor_id !== byeWin.id || g.status !== 'encerrado')) {
          g.vencedor_id = byeWin.id;
          g.perdedor_id = null;
          g.status = 'encerrado';
          changed = true;
        }
      }

      if (g.vencedor_id && g.proxima_fase) {
        const nextGame = games.find(t => t.code === g.proxima_fase);
        const winTeam = (g.lado_a?.id === g.vencedor_id) ? g.lado_a : (g.lado_b?.id === g.vencedor_id ? g.lado_b : null);
        if (nextGame && winTeam) {
          const key = g.proxima_fase_slot === 'A' ? 'lado_a' : (g.proxima_fase_slot === 'B' ? 'lado_b' : null);
          if (key && nextGame[key]?.id !== winTeam.id && !(fillOnly && nextGame[key])) {
            setSlotTeam(games, nextGame, g.proxima_fase_slot, winTeam);
            changed = true;
          }
        }
      }

      if (!firstRound && !g.is_bye && g.perdedor_id && g.proxima_fase_perdedor) {
        const revGame = games.find(t => t.code === g.proxima_fase_perdedor);
        const loseTeam = (g.lado_a?.id === g.perdedor_id) ? g.lado_a : (g.lado_b?.id === g.perdedor_id ? g.lado_b : null);
        if (revGame && loseTeam) {
          const key = g.proxima_fase_perdedor_slot === 'A' ? 'lado_a' : (g.proxima_fase_perdedor_slot === 'B' ? 'lado_b' : null);
          if (key && revGame[key]?.id !== loseTeam.id && !(fillOnly && revGame[key])) {
            setSlotTeam(games, revGame, g.proxima_fase_perdedor_slot, loseTeam);
            changed = true;
          }
        }
      }

      if (!g.is_bye && g.lado_a && g.lado_b && g.status === 'aguardando') {
        g.status = 'em espera';
        changed = true;
      }
    }
  }

  applyStructuralByes(games);
}

// Atualiza individualmente um confronto da 1ª rodada (C1 a C16)
export function updateFirstRoundMatch(games, gameCode, teamA, teamB, isBye, byeSlot = 'B') {
  const game = games.find(g => g.code === gameCode);
  if (!game) return { success: false, message: `Jogo ${gameCode} não encontrado.` };

  // Se o confronto estiver marcado como BYE (ou uma equipe for 'BYE'), ele é BYE
  const isByeA = teamA?.id === 'bye' || teamA?.id === 'BYE';
  const isByeB = teamB?.id === 'bye' || teamB?.id === 'BYE';
  const isActuallyBye = Boolean(isBye || isByeA || isByeB);
  const effectiveByeSlot = isByeA ? 'A' : (isByeB ? 'B' : (byeSlot === 'A' ? 'A' : (byeSlot === 'B' ? 'B' : ((teamA && !teamB) ? 'B' : ((!teamA && teamB) ? 'A' : 'B')))));

  const previousWinnerId = game.vencedor_id;

  game.is_bye = isActuallyBye;
  game.bye_slot = isActuallyBye ? effectiveByeSlot : null;

  if (isActuallyBye) {
    // Confronto com BYE (vaga livre): quem tiver equipe definida passa direto como vencedor!
    if (effectiveByeSlot === 'B') {
      game.lado_a = teamA;
      game.lado_b = null;
      game.vencedor_id = teamA?.id || null;
    } else {
      game.lado_a = null;
      game.lado_b = teamB;
      game.vencedor_id = teamB?.id || null;
    }
    // Placar não recebe nenhum resultado quando passa de BYE
    game.vitorias_a = 0;
    game.vitorias_b = 0;
    game.resultado_jogo1 = null;
    game.placar_jogo1 = '';
    game.resultado_jogo2 = null;
    game.placar_jogo2 = '';
    game.resultado_jogo3 = null;
    game.placar_jogo3 = '';
    game.perdedor_id = null;
    game.status = game.vencedor_id ? 'encerrado' : 'aguardando';
  } else {
    // Confronto normal entre duas equipes
    game.lado_a = teamA;
    game.lado_b = teamB;
    game.vencedor_id = null;
    game.perdedor_id = null;
    game.vitorias_a = 0;
    game.vitorias_b = 0;
    game.resultado_jogo1 = null;
    game.placar_jogo1 = '';
    game.resultado_jogo2 = null;
    game.placar_jogo2 = '';
    game.resultado_jogo3 = null;
    game.placar_jogo3 = '';
    game.status = (teamA && teamB) ? 'em espera' : 'aguardando';
  }

  // Se o vencedor deste confronto mudou, retira o antigo das Oitavas (e desfaz o que dependia dele)
  if (previousWinnerId && previousWinnerId !== game.vencedor_id) {
    clearTeamDownstream(games, game, 'winner', previousWinnerId);
  }

  // Propaga vencedores e BYEs para todo o chaveamento
  propagateAllByes(games);

  return { success: true, game };
}

// Propagador do Grafo de Jogos: atualiza vencedor e perdedor
export function propagateMatchResult(games, gameCode, resultData) {
  const game = games.find(g => g.code === gameCode);
  if (!game) return { success: false, message: `Jogo ${gameCode} não encontrado.` };

  // Copia o estado anterior para suporte a UNDO
  const previousState = JSON.parse(JSON.stringify(game));
  const oldWinnerId = game.vencedor_id;
  const oldLoserId = game.perdedor_id;

  // Atualiza placares individuais e parciais
  game.resultado_jogo1 = resultData.resultado_jogo1 || null;
  game.placar_jogo1 = resultData.placar_jogo1 || '';
  game.resultado_jogo2 = resultData.resultado_jogo2 || null;
  game.placar_jogo2 = resultData.placar_jogo2 || '';
  game.resultado_jogo3 = resultData.resultado_jogo3 || null;
  game.placar_jogo3 = resultData.placar_jogo3 || '';

  // Contagem de vitórias na série Melhor de 3
  let vitoriasA = 0;
  let vitoriasB = 0;

  const r1 = String(game.resultado_jogo1 || '').toLowerCase();
  const r2 = String(game.resultado_jogo2 || '').toLowerCase();
  const r3 = String(game.resultado_jogo3 || '').toLowerCase();

  if (r1 === 'a') vitoriasA++;
  else if (r1 === 'b') vitoriasB++;

  if (r2 === 'a') vitoriasA++;
  else if (r2 === 'b') vitoriasB++;

  if (r3 === 'a') vitoriasA++;
  else if (r3 === 'b') vitoriasB++;

  if (resultData.vitorias_a !== undefined && resultData.vitorias_b !== undefined) {
    vitoriasA = Number(resultData.vitorias_a);
    vitoriasB = Number(resultData.vitorias_b);
  }

  game.vitorias_a = vitoriasA;
  game.vitorias_b = vitoriasB;

  let winnerPropagated = null;
  let loserPropagated = null;

  // Se o resultado do jogo for maior para um dos estados, este é vencedor e o outro perdedor
  const hasDecidedWinner = (vitoriasA > 0 || vitoriasB > 0) && (vitoriasA !== vitoriasB);
  if (hasDecidedWinner || vitoriasA >= 2 || vitoriasB >= 2) {
    const isWinnerA = vitoriasA > vitoriasB;
    const winnerTeam = isWinnerA ? game.lado_a : game.lado_b;
    const loserTeam = isWinnerA ? game.lado_b : game.lado_a;

    const newWinnerId = winnerTeam?.id || null;
    const newLoserId = loserTeam?.id || null;

    // Se o vencedor/perdedor mudou numa correção, desfaz o que dependia da decisão anterior
    if (oldWinnerId && oldWinnerId !== newWinnerId) clearTeamDownstream(games, game, 'winner', oldWinnerId);
    if (oldLoserId && oldLoserId !== newLoserId && !isFirstRoundGame(game)) clearTeamDownstream(games, game, 'loser', oldLoserId);

    game.vencedor_id = newWinnerId;
    game.perdedor_id = newLoserId;
    game.status = 'encerrado';

    // 1ª Fase: o vencedor vai direto para as Oitavas (o perdedor segue manual).
    // Demais fases: vencedor avança e perdedor vai para a chave reversa correspondente.
    const prop = propagatePostFirstRoundFrom(games, game);
    winnerPropagated = prop.winnerPropagated;
    loserPropagated = prop.loserPropagated;
  } else {
    // Confronto ainda não decidido (ex.: 1x0, 0x1 ou 1x1 aguardando Jogo 3)
    game.vencedor_id = null;
    game.perdedor_id = null;
    if (oldWinnerId || oldLoserId) {
      clearPostFirstRoundPropagation(games, game, oldWinnerId, oldLoserId);
    }
    if (resultData.status) {
      game.status = resultData.status;
    } else {
      game.status = (vitoriasA > 0 || vitoriasB > 0) ? 'em andamento' : 'em espera';
    }
  }

  // Vagas livres (BYE) das chaves reversas: o estado que ficou sem adversário avança sozinho
  applyStructuralByes(games);

  return {
    success: true,
    game: game,
    winnerPropagated,
    loserPropagated,
    previousState
  };
}

// Desfazer (UNDO) do resultado de um confronto
export function revertMatchResult(games, gameCode, previousState) {
  const game = games.find(g => g.code === gameCode);
  if (!game) return { success: false, message: 'Jogo não encontrado' };

  const currentWinnerId = game.vencedor_id;
  const currentLoserId = game.perdedor_id;
  clearPostFirstRoundPropagation(games, game, currentWinnerId, currentLoserId);

  // Restaura dados do jogo
  if (previousState) {
    Object.assign(game, previousState);
  } else {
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
  }

  if ((game.status === 'encerrado' || game.is_bye) && game.vencedor_id) {
    propagatePostFirstRoundFrom(games, game);
  }

  return { success: true, game };
}

// Calcula classificação e pontuação progressiva da categoria conforme os estados iniciam e passam de fase
export function calculateCategoryPlacements(games = [], pointsTable = {}, participatingFeds = [], categoryByes = [], categorySeeds = []) {
  const teamMap = new Map(); // teamId -> { team, pontos, faseAtual, colocacao, prioridade }

  const numByes = Math.max(0, 32 - participatingFeds.length);
  const byeTeamIds = new Set();

  // 1. Identifica apenas BYEs explícitos configurados nos confrontos (nunca cria BYEs automáticos pelos cabeças)
  if (Array.isArray(categoryByes) && categoryByes.length > 0) {
    categoryByes.slice(0, numByes).forEach(id => {
      if (id) byeTeamIds.add(id);
    });
  }

  // 2. Também identifica BYEs diretamente presentes na 1ª fase dos confrontos
  games.forEach(g => {
    if (g.fase === '1ª Fase' && g.is_bye) {
      if (g.lado_a && !g.lado_a.isBye && g.lado_a.id) byeTeamIds.add(g.lado_a.id);
      if (g.lado_b && !g.lado_b.isBye && g.lado_b.id) byeTeamIds.add(g.lado_b.id);
      if (g.vencedor_id && g.vencedor_id !== 'bye') byeTeamIds.add(g.vencedor_id);
    }
  });

  // Inicializa todas as federações participantes com a pontuação e fase em que iniciaram:
  // - Quem iniciou de BYE avança direto para as Oitavas de Final (Top 16) e garante no mínimo 12 pts (pointsTable[16])
  // - Quem iniciou na 1ª Fase disputa a 1ª rodada e garante no mínimo a pontuação de 27º lugar (1 pt - pointsTable[27])
  participatingFeds.forEach(fed => {
    if (!fed || !fed.id) return;
    const hasBye = byeTeamIds.has(fed.id);
    teamMap.set(fed.id, {
      id: fed.id,
      equipe_id: fed.id,
      nome: fed.nome,
      sigla: fed.sigla,
      uf: fed.uf,
      pontos: hasBye ? (pointsTable[16] || 12) : (pointsTable[27] || 1),
      faseAtual: hasBye ? 'Oitavas (BYE)' : '1ª Fase',
      colocacao: hasBye ? 16 : 27,
      prioridade: hasBye ? 2 : 1
    });
  });

  // Também garante qualquer federação presente nos slots de jogos
  games.forEach(g => {
    [g.lado_a, g.lado_b].forEach(team => {
      if (team && team.id && !teamMap.has(team.id)) {
        const hasBye = byeTeamIds.has(team.id);
        teamMap.set(team.id, {
          id: team.id,
          equipe_id: team.id,
          nome: team.nome,
          sigla: team.sigla,
          uf: team.uf,
          pontos: hasBye ? (pointsTable[16] || 12) : (pointsTable[27] || 1),
          faseAtual: hasBye ? 'Oitavas (BYE)' : '1ª Fase',
          colocacao: hasBye ? 16 : 27,
          prioridade: hasBye ? 2 : 1
        });
      }
    });
  });

  // Função auxiliar para registrar ou subir a pontuação de uma equipe conforme ela avança
  function registerPoints(team, points, faseName, colocacaoVal, prioridade) {
    if (!team || !team.id) return;
    const existing = teamMap.get(team.id);
    if (!existing) {
      teamMap.set(team.id, {
        id: team.id,
        equipe_id: team.id,
        nome: team.nome,
        sigla: team.sigla,
        uf: team.uf,
        pontos: points,
        faseAtual: faseName,
        colocacao: colocacaoVal,
        prioridade: prioridade
      });
      return;
    }

    if (points > existing.pontos || (points === existing.pontos && prioridade > existing.prioridade)) {
      existing.pontos = points;
      existing.faseAtual = faseName;
      existing.colocacao = colocacaoVal;
      existing.prioridade = prioridade;
    }
  }

  // 1. PRIMEIRA FASE (C1 a C16)
  const r32Games = games.filter(g => g.fase === '1ª Fase');
  r32Games.forEach(g => {
    if (g.is_bye) {
      // Equipe passou de BYE direto para as Oitavas de Final (Top 16)
      const byeTeam = (g.lado_a?.id && !g.lado_a.isBye ? g.lado_a : (g.lado_b?.id && !g.lado_b.isBye ? g.lado_b : null)) || (g.vencedor_id ? { id: g.vencedor_id } : null);
      if (byeTeam) registerPoints(byeTeam, pointsTable[16] || 12, 'Oitavas (BYE)', 16, 2);
    } else if (g.status === 'encerrado' && g.vencedor_id) {
      // Equipe venceu o confronto da 1ª fase e passou para as Oitavas de Final (Top 16)
      const winner = g.lado_a?.id === g.vencedor_id ? g.lado_a : g.lado_b;
      const loser = g.lado_a?.id === g.vencedor_id ? g.lado_b : g.lado_a;
      if (winner) registerPoints(winner, pointsTable[16] || 12, 'Oitavas (Top 16)', 16, 2);
      if (loser) registerPoints(loser, pointsTable[27] || 1, '1ª Fase (Reversa)', 27, 1);
    }
  });

  // 2. OITAVAS DE FINAL (C17 a C24)
  const oitavasGames = games.filter(g => g.fase === 'Oitavas de Final');
  oitavasGames.forEach(g => {
    // Qualquer equipe presente nas Oitavas porque avançou garante no mínimo 12 pts (Top 16)
    if (g.lado_a && !g.lado_a.isBye) registerPoints(g.lado_a, pointsTable[16] || 12, 'Oitavas (Top 16)', 16, 2);
    if (g.lado_b && !g.lado_b.isBye) registerPoints(g.lado_b, pointsTable[16] || 12, 'Oitavas (Top 16)', 16, 2);

    if (g.status === 'encerrado' && g.vencedor_id) {
      const winner = g.lado_a?.id === g.vencedor_id ? g.lado_a : g.lado_b;
      const loser = g.lado_a?.id === g.vencedor_id ? g.lado_b : g.lado_a;
      // Vencedor passou para as Quartas de Final (Top 8)
      if (winner) registerPoints(winner, pointsTable[8] || 26, 'Quartas de Final (Top 8)', 8, 3);
      // Perdedor vai para a Reversa de 9º a 16º
      if (loser) registerPoints(loser, pointsTable[16] || 12, 'Disputa 9º–16º', 16, 2);
    }
  });

  // 3. QUARTAS DE FINAL (C25 a C28)
  const quartasGames = games.filter(g => g.fase === 'Quartas de Final');
  quartasGames.forEach(g => {
    // Equipe presente nas Quartas garante no mínimo 26 pts (Top 8)
    if (g.lado_a) registerPoints(g.lado_a, pointsTable[8] || 26, 'Quartas de Final (Top 8)', 8, 3);
    if (g.lado_b) registerPoints(g.lado_b, pointsTable[8] || 26, 'Quartas de Final (Top 8)', 8, 3);

    if (g.status === 'encerrado' && g.vencedor_id) {
      const winner = g.lado_a?.id === g.vencedor_id ? g.lado_a : g.lado_b;
      const loser = g.lado_a?.id === g.vencedor_id ? g.lado_b : g.lado_a;
      // Vencedor passou para as Semifinais (Top 4)
      if (winner) registerPoints(winner, pointsTable[4] || 40, 'Semifinalista (Top 4)', 4, 4);
      // Perdedor vai para a Reversa de 5º a 8º
      if (loser) registerPoints(loser, pointsTable[8] || 26, 'Quartas de Final (Top 8)', 8, 3);
    }
  });

  // 4. SEMIFINAIS (C29 e C30)
  const semisGames = games.filter(g => g.fase === 'Semifinal' || g.fase === 'Semifinais' || g.code === 'C29' || g.code === 'C30');
  semisGames.forEach(g => {
    if (g.lado_a) registerPoints(g.lado_a, pointsTable[4] || 40, 'Semifinalista (Top 4)', 4, 4);
    if (g.lado_b) registerPoints(g.lado_b, pointsTable[4] || 40, 'Semifinalista (Top 4)', 4, 4);

    if (g.status === 'encerrado' && g.vencedor_id) {
      const winner = g.lado_a?.id === g.vencedor_id ? g.lado_a : g.lado_b;
      const loser = g.lado_a?.id === g.vencedor_id ? g.lado_b : g.lado_a;
      // Vencedor passou para a Grande Final (Top 2)
      if (winner) registerPoints(winner, pointsTable[2] || 50, 'Finalista (Top 2)', 2, 5);
      // Perdedor vai para a Disputa de 3º Lugar
      if (loser) registerPoints(loser, pointsTable[4] || 40, 'Semifinalista (Top 4)', 4, 4);
    }
  });

  // 5. GRANDE FINAL (C31)
  const finalGame = games.find(g => g.code === 'C31');
  if (finalGame) {
    if (finalGame.lado_a) registerPoints(finalGame.lado_a, pointsTable[2] || 50, 'Finalista (Top 2)', 2, 5);
    if (finalGame.lado_b) registerPoints(finalGame.lado_b, pointsTable[2] || 50, 'Finalista (Top 2)', 2, 5);

    if (finalGame.status === 'encerrado' && finalGame.vencedor_id) {
      const winner = finalGame.lado_a?.id === finalGame.vencedor_id ? finalGame.lado_a : finalGame.lado_b;
      const runnerUp = finalGame.lado_a?.id === finalGame.vencedor_id ? finalGame.lado_b : finalGame.lado_a;
      if (winner) registerPoints(winner, pointsTable[1] || 55, '1º Lugar (Campeão 🥇)', 1, 10);
      if (runnerUp) registerPoints(runnerUp, pointsTable[2] || 50, '2º Lugar (Vice-Campeão 🥈)', 2, 9);
    }
  }

  // 6. DISPUTA DE 3º LUGAR (C32)
  const bronzeGame = games.find(g => g.code === 'C32');
  if (bronzeGame) {
    if (bronzeGame.status === 'encerrado' && bronzeGame.vencedor_id) {
      const bronze = bronzeGame.lado_a?.id === bronzeGame.vencedor_id ? bronzeGame.lado_a : bronzeGame.lado_b;
      const fourth = bronzeGame.lado_a?.id === bronzeGame.vencedor_id ? bronzeGame.lado_b : bronzeGame.lado_a;
      if (bronze) registerPoints(bronze, pointsTable[3] || 45, '3º Lugar (Bronze 🥉)', 3, 8);
      if (fourth) registerPoints(fourth, pointsTable[4] || 40, '4º Lugar', 4, 7);
    }
  }

  // 7. CHAVE REVERSA 5º–8º LUGAR
  const r5S1 = games.find(g => g.code === 'R5_S1');
  const r5S2 = games.find(g => g.code === 'R5_S2');
  [r5S1, r5S2].forEach(g => {
    if (g) {
      if (g.lado_a) registerPoints(g.lado_a, pointsTable[8] || 26, 'Disputa 5º–8º Lugar', 8, 3);
      if (g.lado_b) registerPoints(g.lado_b, pointsTable[8] || 26, 'Disputa 5º–8º Lugar', 8, 3);
      if (g.status === 'encerrado' && g.vencedor_id) {
        const winner = g.lado_a?.id === g.vencedor_id ? g.lado_a : g.lado_b;
        if (winner) registerPoints(winner, pointsTable[6] || 32, 'Disputa 5º Lugar', 6, 4);
      }
    }
  });

  const r5Final = games.find(g => g.code === 'R5_FINAL');
  if (r5Final && r5Final.status === 'encerrado' && r5Final.vencedor_id) {
    const winner = r5Final.lado_a?.id === r5Final.vencedor_id ? r5Final.lado_a : r5Final.lado_b;
    const loser = r5Final.lado_a?.id === r5Final.vencedor_id ? r5Final.lado_b : r5Final.lado_a;
    if (winner) registerPoints(winner, pointsTable[5] || 36, '5º Lugar', 5, 8);
    if (loser) registerPoints(loser, pointsTable[6] || 32, '6º Lugar', 6, 7);
  }

  const r5Seventh = games.find(g => g.code === 'R5_7LUGAR');
  if (r5Seventh && r5Seventh.status === 'encerrado' && r5Seventh.vencedor_id) {
    const winner = r5Seventh.lado_a?.id === r5Seventh.vencedor_id ? r5Seventh.lado_a : r5Seventh.lado_b;
    const loser = r5Seventh.lado_a?.id === r5Seventh.vencedor_id ? r5Seventh.lado_b : r5Seventh.lado_a;
    if (winner) registerPoints(winner, pointsTable[7] || 29, '7º Lugar', 7, 8);
    if (loser) registerPoints(loser, pointsTable[8] || 26, '8º Lugar', 8, 7);
  }

  // 8. CHAVE REVERSA 9º–16º LUGAR
  const r9Quarts = games.filter(g => ['R9_1', 'R9_2', 'R9_3', 'R9_4'].includes(g.code));
  r9Quarts.forEach(g => {
    if (g.lado_a) registerPoints(g.lado_a, pointsTable[16] || 12, 'Disputa 9º–16º Lugar', 16, 2);
    if (g.lado_b) registerPoints(g.lado_b, pointsTable[16] || 12, 'Disputa 9º–16º Lugar', 16, 2);
    if (g.status === 'encerrado' && g.vencedor_id) {
      const winner = g.lado_a?.id === g.vencedor_id ? g.lado_a : g.lado_b;
      if (winner) registerPoints(winner, pointsTable[12] || 17, 'Disputa 9º–12º Lugar', 12, 3);
    }
  });

  const r9Semis = games.filter(g => ['R9_SEMI_1', 'R9_SEMI_2'].includes(g.code));
  r9Semis.forEach(g => {
    if (g.status === 'encerrado' && g.vencedor_id) {
      const winner = g.lado_a?.id === g.vencedor_id ? g.lado_a : g.lado_b;
      if (winner) registerPoints(winner, pointsTable[10] || 21, 'Disputa 9º Lugar', 10, 4);
    }
  });

  const r9Final = games.find(g => g.code === 'R9_FINAL');
  if (r9Final && r9Final.status === 'encerrado' && r9Final.vencedor_id) {
    const winner = r9Final.lado_a?.id === r9Final.vencedor_id ? r9Final.lado_a : r9Final.lado_b;
    const loser = r9Final.lado_a?.id === r9Final.vencedor_id ? r9Final.lado_b : r9Final.lado_a;
    if (winner) registerPoints(winner, pointsTable[9] || 23, '9º Lugar', 9, 8);
    if (loser) registerPoints(loser, pointsTable[10] || 21, '10º Lugar', 10, 7);
  }

  const r9Eleventh = games.find(g => g.code === 'R9_11LUGAR');
  if (r9Eleventh && r9Eleventh.status === 'encerrado' && r9Eleventh.vencedor_id) {
    const winner = r9Eleventh.lado_a?.id === r9Eleventh.vencedor_id ? r9Eleventh.lado_a : r9Eleventh.lado_b;
    const loser = r9Eleventh.lado_a?.id === r9Eleventh.vencedor_id ? r9Eleventh.lado_b : r9Eleventh.lado_a;
    if (winner) registerPoints(winner, pointsTable[11] || 19, '11º Lugar', 11, 8);
    if (loser) registerPoints(loser, pointsTable[12] || 17, '12º Lugar', 12, 7);
  }

  const r13Semis = games.filter(g => ['R13_SEMI_1', 'R13_SEMI_2'].includes(g.code));
  r13Semis.forEach(g => {
    if (g.status === 'encerrado' && g.vencedor_id) {
      const winner = g.lado_a?.id === g.vencedor_id ? g.lado_a : g.lado_b;
      if (winner) registerPoints(winner, pointsTable[14] || 14, 'Disputa 13º Lugar', 14, 4);
    }
  });

  const r13Final = games.find(g => g.code === 'R13_FINAL');
  if (r13Final && r13Final.status === 'encerrado' && r13Final.vencedor_id) {
    const winner = r13Final.lado_a?.id === r13Final.vencedor_id ? r13Final.lado_a : r13Final.lado_b;
    const loser = r13Final.lado_a?.id === r13Final.vencedor_id ? r13Final.lado_b : r13Final.lado_a;
    if (winner) registerPoints(winner, pointsTable[13] || 15, '13º Lugar', 13, 8);
    if (loser) registerPoints(loser, pointsTable[14] || 14, '14º Lugar', 14, 7);
  }

  const r13Fifteenth = games.find(g => g.code === 'R13_15LUGAR');
  if (r13Fifteenth && r13Fifteenth.status === 'encerrado' && r13Fifteenth.vencedor_id) {
    const winner = r13Fifteenth.lado_a?.id === r13Fifteenth.vencedor_id ? r13Fifteenth.lado_a : r13Fifteenth.lado_b;
    const loser = r13Fifteenth.lado_a?.id === r13Fifteenth.vencedor_id ? r13Fifteenth.lado_b : r13Fifteenth.lado_a;
    if (winner) registerPoints(winner, pointsTable[15] || 13, '15º Lugar', 15, 8);
    if (loser) registerPoints(loser, pointsTable[16] || 12, '16º Lugar', 16, 7);
  }

  // 9. CHAVE REVERSA 17º–24º LUGAR
  const r17Quarts = games.filter(g => ['R17_Q1', 'R17_Q2', 'R17_Q3', 'R17_Q4'].includes(g.code));
  r17Quarts.forEach(g => {
    if (g.lado_a) registerPoints(g.lado_a, pointsTable[24] || 4, 'Disputa 17º–24º Lugar', 24, 2);
    if (g.lado_b) registerPoints(g.lado_b, pointsTable[24] || 4, 'Disputa 17º–24º Lugar', 24, 2);
    if (g.status === 'encerrado' && g.vencedor_id) {
      const winner = g.lado_a?.id === g.vencedor_id ? g.lado_a : g.lado_b;
      if (winner) registerPoints(winner, pointsTable[20] || 8, 'Disputa 17º–20º Lugar', 20, 3);
    }
  });

  const r17Final = games.find(g => g.code === 'R17_FINAL');
  if (r17Final && r17Final.status === 'encerrado' && r17Final.vencedor_id) {
    const winner = r17Final.lado_a?.id === r17Final.vencedor_id ? r17Final.lado_a : r17Final.lado_b;
    const loser = r17Final.lado_a?.id === r17Final.vencedor_id ? r17Final.lado_b : r17Final.lado_a;
    if (winner) registerPoints(winner, pointsTable[17] || 11, '17º Lugar', 17, 8);
    if (loser) registerPoints(loser, pointsTable[18] || 10, '18º Lugar', 18, 7);
  }

  const r17Nineteenth = games.find(g => g.code === 'R17_19LUGAR');
  if (r17Nineteenth && r17Nineteenth.status === 'encerrado' && r17Nineteenth.vencedor_id) {
    const winner = r17Nineteenth.lado_a?.id === r17Nineteenth.vencedor_id ? r17Nineteenth.lado_a : r17Nineteenth.lado_b;
    const loser = r17Nineteenth.lado_a?.id === r17Nineteenth.vencedor_id ? r17Nineteenth.lado_b : r17Nineteenth.lado_a;
    if (winner) registerPoints(winner, pointsTable[19] || 9, '19º Lugar', 19, 8);
    if (loser) registerPoints(loser, pointsTable[20] || 8, '20º Lugar', 20, 7);
  }

  const r21Final = games.find(g => g.code === 'R21_FINAL');
  if (r21Final && r21Final.status === 'encerrado' && r21Final.vencedor_id) {
    const winner = r21Final.lado_a?.id === r21Final.vencedor_id ? r21Final.lado_a : r21Final.lado_b;
    const loser = r21Final.lado_a?.id === r21Final.vencedor_id ? r21Final.lado_b : r21Final.lado_a;
    if (winner) registerPoints(winner, pointsTable[21] || 7, '21º Lugar', 21, 8);
    if (loser) registerPoints(loser, pointsTable[22] || 6, '22º Lugar', 22, 7);
  }

  const r21Third = games.find(g => g.code === 'R21_23LUGAR');
  if (r21Third && r21Third.status === 'encerrado' && r21Third.vencedor_id) {
    const winner = r21Third.lado_a?.id === r21Third.vencedor_id ? r21Third.lado_a : r21Third.lado_b;
    const loser = r21Third.lado_a?.id === r21Third.vencedor_id ? r21Third.lado_b : r21Third.lado_a;
    if (winner) registerPoints(winner, pointsTable[23] || 5, '23º Lugar', 23, 8);
    if (loser) registerPoints(loser, pointsTable[24] || 4, '24º Lugar', 24, 7);
  }

  // 10. CHAVE REVERSA 25º–27º LUGAR
  const r25Final = games.find(g => g.code === 'R25_FINAL');
  if (r25Final && r25Final.status === 'encerrado' && r25Final.vencedor_id) {
    const winner = r25Final.lado_a?.id === r25Final.vencedor_id ? r25Final.lado_a : r25Final.lado_b;
    const loser = r25Final.lado_a?.id === r25Final.vencedor_id ? r25Final.lado_b : r25Final.lado_a;
    if (winner) registerPoints(winner, pointsTable[25] || 3, '25º Lugar', 25, 8);
    if (loser) registerPoints(loser, pointsTable[26] || 2, '26º Lugar', 26, 7);
  }

  const r25Semi1 = games.find(g => g.code === 'R25_SEMI_1');
  if (r25Semi1 && r25Semi1.status === 'encerrado' && r25Semi1.vencedor_id) {
    const loser = r25Semi1.lado_a?.id === r25Semi1.vencedor_id ? r25Semi1.lado_b : r25Semi1.lado_a;
    if (loser) registerPoints(loser, pointsTable[27] || 1, '27º Lugar', 27, 8);
  }

  const r25Semi2 = games.find(g => g.code === 'R25_SEMI_2');
  if (r25Semi2 && r25Semi2.status === 'encerrado' && r25Semi2.vencedor_id) {
    const loser = r25Semi2.lado_a?.id === r25Semi2.vencedor_id ? r25Semi2.lado_b : r25Semi2.lado_a;
    if (loser) registerPoints(loser, pointsTable[27] || 1, '27º Lugar', 27, 8);
  }

  // Converte Map para Array e ordena:
  // 1. Quem tem mais pontos fica na frente
  // 2. Quem tem colocação definida na frente
  // 3. Ordem alfabética
  const list = Array.from(teamMap.values());
  list.sort((a, b) => {
    if (b.pontos !== a.pontos) return b.pontos - a.pontos;
    if (a.colocacao !== null && b.colocacao !== null && a.colocacao !== b.colocacao) {
      return a.colocacao - b.colocacao;
    }
    if (a.colocacao !== null && b.colocacao === null) return -1;
    if (a.colocacao === null && b.colocacao !== null) return 1;
    return a.nome.localeCompare(b.nome, 'pt-BR');
  });

  list.forEach((item, idx) => {
    item.posicao = idx + 1;
  });

  return list;
}
