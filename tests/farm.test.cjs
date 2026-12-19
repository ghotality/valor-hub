const { test } = require("node:test");
const assert = require("node:assert/strict");
const { compareFarm, scanStages, summarize } = require("../app/farm");

function battle(overrides) {
  return { runs: 5, wins: 5, seconds: 60, xp: 100, gold: 60, boxes: 0.25, ...overrides };
}

test("usa o tempo de todas as lutas e soma os ganhos das derrotas", () => {
  const row = summarize(222, battle({ wins: 4 }));
  assert.deepEqual(row.values, [6000, 3600, 15]);
  assert.equal(row.seconds, 12);
  assert.equal(row.winRate, .8);
  assert.equal(row.code, "3-3");
  assert.equal(row.difficulty, "Difícil");
});

test("cada conta percorre o mapa inteiro, sem excluir fases antigas ou privilegiar a atual", async () => {
  const picked = [];
  for (let slot = 0; slot < 4; slot++) {
    const state = { current: 180, max: 211 + slot };
    const visited = [];
    const rows = await scanStages(state, async (ids, runs) => ids.map(id => {
      if (runs === 5) visited.push(id);
      return battle({ runs, wins: runs, xp: id === slot ? 200 : 100, gold: id === 10 - slot ? 120 : 60,
        boxes: id === 15 + slot ? 2 : 1 });
    }));
    assert.deepEqual(visited, Array.from({ length: state.max + 1 }, (_, i) => i));
    const farm = compareFarm(state, rows);
    assert.ok(farm.best.every(row => row.runs === 20));
    assert.equal(farm.base.runs, 20);
    picked.push(farm.best.map(r => r.id));
  }
  assert.deepEqual(picked, [[0,10,15], [1,9,16], [2,8,17], [3,7,18]]);
});

test("prioriza vitórias consistentes, sem arredondar antes de ordenar", () => {
  const rows = [battle({ xp: 300, wins: 3 }), battle({ xp: 100.001, wins: 4 }), battle()]
    .map((r, i) => summarize(i, r));
  const result = compareFarm({current: 2, max: 2}, rows);
  assert.deepEqual(result.best.map(r => r.id), [1, 2, 2]);
  assert.equal(result.alternatives[2].id, 1);
});

test("valida também a nova líder caso as primeiras caiam na confirmação", async () => {
  const state = { current: 7, max: 7 };
  const rows = await scanStages(state, async (ids, runs) => ids.map(id =>
    battle({ runs, wins: runs, xp: runs === 20 && id < 5 ? 1 : 100 - id })));
  const best = compareFarm(state, rows).best[0];
  assert.equal(best.id, 5);
  assert.equal(best.runs, 20);
});

test("sem vitórias ou sem baús não inventa uma recomendação", () => {
  const state = { current: 0, max: 0 };
  const defeated = summarize(0, battle({ wins: 0 }));
  assert.deepEqual(compareFarm(state, [defeated]).best, [null, null, null]);
  const result = compareFarm(state, [summarize(0, battle({ boxes: 0 }))]);
  assert.equal(result.best[0].id, 0);
  assert.equal(result.best[2], null);
});

test("não classifica uma simulação incompleta ou com tempo inválido", async () => {
  const state = { current: 1, max: 2 };
  assert.equal(compareFarm(state, [summarize(0, battle())]), null);
  await assert.rejects(scanStages(state, async () => []), /incompleta/);
  assert.throws(() => summarize(0, battle({ seconds: 0 })), /inválido/);
  assert.throws(() => summarize(0, battle({ xp: Infinity })), /inválido/);
});
