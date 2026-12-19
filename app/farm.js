// Índices da campanha a partir de zero. Cada resultado pertence a uma equipe e a um máximo liberado.
const difficulties = ["Normal", "Difícil", "Pesadelo", "Tormenta", "Inferno",
  "Eclipse", "Abismo", "Ruína", "Caos", "Vazio"];
const valid = value => Number.isFinite(value) && value >= 0;
const stageId = n => Number.isInteger(n) && n >= 0 && n < difficulties.length * 200;

function describe(id, names) {
  const world = Math.floor(id % 200 / 10) + 1;
  const phase = id % 10 + 1;
  return { id, world, phase, code: world + "-" + phase, difficulty: difficulties[Math.floor(id / 200)],
    name: names?.[world - 1] || "Mundo " + world };
}

// As derrotas entram no tempo e nos ganhos. Não arredonde antes de ordenar.
function summarize(id, result) {
  const { wins, runs, seconds, xp, gold, boxes, name } = result;
  if (!stageId(id) || !Number.isInteger(runs) || runs < 1 || !Number.isInteger(wins) ||
      wins < 0 || wins > runs || !valid(seconds) || seconds === 0 ||
      ![xp, gold, boxes].every(valid)) throw Error("Resultado de combate inválido");
  const values = [xp, gold, boxes].map(v => v * 3600 / seconds);
  if (!values.every(valid)) throw Error("Rendimento inválido");
  const row = describe(id);
  if (typeof name === "string" && name.length <= 70 && name.trim()) row.name = name;
  return { ...row, values, runs, wins, winRate: wins / runs, seconds: seconds / runs };
}

function rank(rows, index, current) {
  // Prioridade da v1 para fases com pelo menos 80% de vitórias.
  return rows.filter(row => row.wins && row.values[index] > 0).sort((a, b) =>
    Number(b.winRate >= .8) - Number(a.winRate >= .8) ||
    b.values[index] - a.values[index] || b.winRate - a.winRate ||
    Number(b.id === current) - Number(a.id === current) || b.id - a.id);
}

function compareFarm(state, rows) {
  if (!state || !stageId(state.current) || !stageId(state.max) || state.current > state.max ||
      rows?.length !== state.max + 1 || !rows.every((r, i) => r.id === i)) return null;
  const base = rows[state.current];
  const rankings = [0, 1, 2].map(index => rank(rows, index, state.current));
  return { base, best: rankings.map(list => list[0] || null),
    alternatives: rankings.map(list => list.find(r => r.id !== state.current) || null),
    auto: Boolean(state.auto), count: rows.length };
}

// Varredura inteira, seguida de mais lutas para conferir as líderes e a atual.
// Só publica resultados depois de avaliar todas as fases de 0 até max.
async function scanStages({ current, max }, simulate, progress) {
  if (!stageId(max) || !stageId(current) || current > max) throw Error("Mapa indisponível");
  const rows = [];
  const first = 5, confirm = 20;
  async function run(ids, runs) {
    for (let i = 0; i < ids.length; i += 3) {
      const batch = ids.slice(i, i + 3);
      const results = await simulate(batch, runs);
      if (!Array.isArray(results) || results.length !== batch.length) throw Error("Simulação incompleta");
      batch.forEach((id, j) => {
        if (results[j]?.runs !== runs) throw Error("Lutas incompletas");
        rows[id] = summarize(id, results[j]);
      });
      progress?.(rows.length, max + 1, runs === confirm);
    }
  }
  await run(Array.from({ length: max + 1 }, (_, i) => i), first);
  const finalists = new Set([current]);
  for (let i = 0; i < 3; i++) {
    for (const row of rank(rows, i, current).slice(0, 5)) finalists.add(row.id);
  }
  await run([...finalists], confirm);
  // Se uma líder cair na confirmação, confira também quem assumiu a posição.
  for (;;) {
    const unconfirmed = compareFarm({ current, max }, rows).best.filter(r => r && r.runs < confirm);
    if (!unconfirmed.length) return rows;
    await run([...new Set(unconfirmed.map(r => r.id))], confirm);
  }
}

module.exports = { compareFarm, scanStages, summarize };
