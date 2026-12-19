const { test } = require("node:test");
const assert = require("node:assert/strict");
const { createCampaign } = require("../app/campaign");

function account(t) {
  const agents = ["lotus", "brisa", "abalo", "koda", "zora", "vespera"].map((id, i) =>
    ({ id, role: ["healer", "dps", "tank", "debuffer", "dps", "dps"][i] }));
  const heroes = agents.map((_, i) => ({ id: i + 1, a: i, r: 1, lv: 20, ab: [0, 1], eq: {} }));
  const state = { heroes, party: [1,2,3,4,5], items: [], prog: { max: 29, cur: 29, auto: true, farm: 0 },
    play: 1000, cd: { dourado: 1200 } };
  const moves = [], changed = [], visited = new Set();
  const noop = () => {};
  let battle = { mode: "campaign", s: 29 };
  const c = {
    AGENTS: agents, SLOTS: ["arma"], CHESTS: { dourado: { cd: 900 } },
    state: () => state, battle: () => battle, ready: () => true, paused: () => false,
    account: () => "a", nick: () => "Lua", itemMap: () => new Map(state.items.map(i => [i.id, i])),
    partyHeroes: () => state.party.map(id => heroes.find(h => h.id === id)).filter(Boolean),
    partyPower: () => 100, heroCalc: h => ({ power: h.lv + (h.eq.arma || 0) }),
    formationOrder: h => h, tpSnap: h => h, campRwMul: () => 1, campRwOfGame: noop,
    xpFrontMul: stage => stage < 4 ? .1 : 1, bossWorthy: s => s === 19,
    srvNow: Date.now, xpmReset: noop, campCmd: noop, uiDirty: noop, saveLocal: noop,
    renderPartyBar: noop, renderTop: noop, renderPanel: noop,
    equipItem(h, item) {
      for (const old of heroes) if (old.eq.arma === item.id) delete old.eq.arma;
      h.eq.arma = item.id;
      item.eq = h.id;
    },
    onPartyChanged() { changed.push(state.party.slice()); },
    startBattle() {
      moves.push([state.prog.cur, state.prog.auto]);
      battle = { mode: "campaign", s: state.prog.cur };
    },
    campSim(_team, _seed, stage) {
      visited.add(stage);
      return { win: stage === 29 ? 0 : 1, x: stage < 4 ? 200 : stage === 24 ? 100 : 50, d: 10 };
    },
  };
  const controller = createCampaign(c);
  const set = (key, enabled = true) => controller.sync("Lua", key, enabled);
  t.after(() => controller.sync(null));
  return { c, state, moves, changed, visited, set, tick: controller.tick,
    fight(s, result) { battle = { mode: "campaign", s, result }; } };
}

test("as opções começam desligadas e só mudam para a conta selecionada", async t => {
  const a = account(t), b = account(t);
  assert.deepEqual(a.set(), { team: false, farm: false });
  a.set("team");
  assert.equal(b.set().team, false);
  await b.tick();
  assert.equal(b.visited.size, 0);
  a.c.account = () => "outra";
  await a.tick();
  assert.deepEqual(a.changed, []);
  assert.equal(a.set().team, false);
});

test("compara formações, aplica pares de skills e respeita itens fixados e de expedição", async t => {
  const a = account(t);
  const { heroes, items } = a.state;
  items.push({ id: 81, s: "arma", pn: 1, eq: 1 }, { id: 99, s: "arma" }, { id: 98, s: "arma" });
  heroes[0].eq.arma = 81;
  heroes.push({ ...heroes[2], id: 7, ex: true, eq: { arma: 110 } });
  items.push({ id: 110, s: "arma", eq: 7 });
  a.c.campSim = team => ({ win: team.some(h => h.id === 6) ? 1 : 0, d: 10, x: 1 });
  a.set("team");
  await a.tick();
  assert.equal(a.changed.length, 1);
  assert.ok(a.state.party.includes(6));
  assert.ok(!a.state.party.includes(7));
  assert.deepEqual(heroes[5].ab, [2, 0]);
  assert.equal(heroes[0].eq.arma, 81);
  assert.equal(heroes[6].eq.arma, 110);
  assert.deepEqual(a.c.partyHeroes().map(h => h.eq.arma).filter(Boolean).sort(), [81,98,99]);
  await a.tick();
  assert.equal(a.changed.length, 1);
  assert.deepEqual(a.moves, []);
});

test("aplica o melhor conjunto para a equipe e não entrega o mesmo item a dois heróis", async t => {
  const a = account(t);
  a.state.items = [{ id: 10, s: "arma" }, { id: 11, s: "arma" }];
  a.c.heroCalc = h => ({ power: 10 + (h.eq.arma === 10 ? (h.id === 1 ? 20 : 19) :
    h.eq.arma === 11 && h.id === 1 ? 18 : 0) });
  a.set("team");
  await a.tick();
  assert.equal(a.state.heroes[0].eq.arma, 11);
  assert.equal(a.state.heroes[1].eq.arma, 10);
  assert.equal(a.c.partyHeroes().filter(h => h.eq.arma).length, 2);
});

test("avança, reconhece recuo real, compara XP/h, busca o dourado e volta à campanha", async t => {
  const a = account(t);
  Object.assign(a.state.prog, { cur: 3, auto: false });
  a.fight(3);
  a.set("farm");
  await a.tick();
  await a.tick();
  assert.deepEqual(a.moves, [[29, true]]);
  assert.equal(a.visited.size, 0);
  Object.assign(a.state.prog, { cur: 28, farm: 1 });
  a.fight(28);
  await a.tick();
  assert.equal(a.visited.size, 30);
  assert.deepEqual(a.moves.at(-1), [24, false]);
  a.state.play = 1200;
  await a.tick();
  assert.deepEqual(a.moves.at(-1), [19, false]);
  a.state.cd.dourado = 2100;
  await a.tick();
  assert.deepEqual(a.moves.at(-1), [24, false]);
  a.c.partyPower = () => 105;
  await a.tick();
  assert.deepEqual(a.moves.at(-1), [29, true]);
  assert.deepEqual(a.changed, []);
});

test("não insiste em chefe inelegível nem troca de fase durante outro modo", async t => {
  const a = account(t);
  a.c.bossWorthy = () => false;
  a.state.cd.dourado = 0;
  a.set("farm");
  a.c.battle().mode = "pvp";
  await a.tick();
  assert.equal(a.visited.size, 0);
  a.fight(29, "lose");
  await a.tick();
  await a.tick();
  assert.deepEqual(a.moves, [[24, false]]);
  a.set("farm", false);
  a.state.prog.cur = 10;
  await a.tick();
  assert.equal(a.moves.length, 1);
});

test("cancela a simulação se o usuário desligar ou trocar o perfil", async t => {
  for (const key of ["team", "farm"]) {
    const a = account(t);
    a.fight(29, "lose");
    a.set(key);
    const task = a.tick();
    a.set(key, false);
    await task;
    assert.deepEqual(a.moves, []);
    assert.deepEqual(a.changed, []);
  }
});

test("reavalia XP quando a melhor fase aparente perde na confirmação", async t => {
  const a = account(t);
  const counts = new Map();
  a.c.campSim = (_, seed, s) => {
    counts.set(s, (counts.get(s) || 0) + 1);
    return { win: s !== 29 && (s !== 26 || counts.get(s) <= 5), x: s === 26 ? 500 : s === 15 ? 120 : 20, d: 8 };
  };
  a.set("farm");
  a.fight(29, "lose");
  await a.tick();
  assert.deepEqual(a.moves, [[15, false]]);
  assert.ok(counts.get(26) >= 20);
});

test("volta ao chefe por tempo mesmo sem ganho de poder", async t => {
  const a = account(t);
  const now = 1800000000000;
  const clock = t.mock.method(Date, "now", () => now);
  a.set("farm");
  a.fight(29, "lose");
  await a.tick();
  assert.deepEqual(a.moves, [[24, false]]);
  clock.mock.mockImplementation(() => now + 29 * 60000);
  await a.tick();
  assert.equal(a.moves.length, 1);
  clock.mock.mockImplementation(() => now + 30 * 60000);
  await a.tick();
  assert.deepEqual(a.moves.at(-1), [29, true]);
});

test("cada derrota só conta uma vez e uma vitória cancela o recuo", async t => {
  const a = account(t);
  a.set("farm");
  a.c.campSim = () => ({ win: 1, x: 10, d: 5 });
  a.fight(29, "lose");
  for (let i = 0; i < 5; i++) await a.tick();
  assert.deepEqual(a.moves, []);
  a.fight(29, "win");
  await a.tick();
  for (let i = 0; i < 2; i++) {
    a.fight(29, "lose");
    await a.tick();
  }
  assert.deepEqual(a.moves, []);
  a.fight(29, "lose");
  await a.tick();
  assert.equal(a.moves.length, 1);
});

test("descarta planos quando o jogador muda a equipe ou o inventário", async t => {
  const a = account(t);
  a.set("team");
  const pending = a.tick();
  a.state.heroes[1].ab = [3, 4];
  a.state.items.push({ id: 44, s: "arma" });
  await pending;
  assert.deepEqual(a.changed, []);
  assert.deepEqual(a.state.heroes[1].ab, [3, 4]);
  await a.tick();
  assert.equal(a.changed.length, 1);
});

test("um time incompleto recebe reservas e skills sem remover os itens fixados", async t => {
  const a = account(t);
  a.state.party = [1, 2, null, null, null];
  a.set("team");
  await a.tick();
  assert.equal(new Set(a.state.party).size, 5);
  assert.ok(a.state.party.every(Boolean));
  assert.deepEqual(a.state.heroes[0].ab, [1, 3]);
});

test("após uma troca de login, não reaplica as opções do perfil anterior", async t => {
  const a = account(t);
  const store = new Map();
  const previous = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: {
    getItem: key => store.get(key) || null, setItem: (key, value) => store.set(key, value),
  }});
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, "localStorage", previous);
    else delete globalThis.localStorage;
  });
  a.set("farm");
  a.c.account = () => "segundo";
  assert.deepEqual(a.set(), { team: false, farm: false });
  a.set("team");
  a.c.account = () => "a";
  assert.deepEqual(a.set(), { team: false, farm: true });
});

test("recalcula o farm periodicamente e quando muda a equipe, sem adiar o chefe", async t => {
  const a = account(t);
  const now = 1800000000000;
  const clock = t.mock.method(Date, "now", () => now);
  let best = 11, runs = 0;
  a.c.campSim = (_, seed, s) => {
    runs++;
    return { win: s < 29, x: s === best ? 100 : 5, d: 10 };
  };
  a.set("farm");
  a.fight(29, "lose");
  await a.tick();
  assert.deepEqual(a.moves, [[11, false]]);
  const count = runs;
  for (let i = 0; i < 15; i++) await a.tick();
  assert.equal(runs, count, "não repetir a busca inteira a cada segundo");
  best = 22;
  clock.mock.mockImplementation(() => now + 5 * 60000);
  await a.tick();
  assert.deepEqual(a.moves.at(-1), [22, false]);
  best = 18;
  a.state.party[1] = 6;
  await a.tick();
  assert.deepEqual(a.moves.at(-1), [18, false]);
  clock.mock.mockImplementation(() => now + 30 * 60000);
  await a.tick();
  assert.deepEqual(a.moves.at(-1), [29, true]);
});

test("mantém a análise ativa para itens novos e para um mundo recém-liberado", async t => {
  const a = account(t);
  a.set("team");
  await a.tick();
  assert.ok(a.visited.has(29));
  a.state.items.push({ id: 50, s: "arma" });
  await a.tick();
  assert.ok(a.c.partyHeroes().some(h => h.eq.arma === 50));
  a.state.prog.max = 30;
  await a.tick();
  assert.ok(a.visited.has(39));
  assert.deepEqual(a.moves, []);
});

test("o relógio do baú usa o tempo do jogo e o farm volta mesmo se o chefe não der o baú", async t => {
  const a = account(t);
  a.c.srvNow = () => 1800000000000;
  a.state.cd.dourado = a.c.srvNow() - 899000;
  a.set("farm");
  a.fight(29, "lose");
  await a.tick();
  assert.deepEqual(a.moves, [[24, false]]);
  a.c.srvNow = () => 1800000001000;
  await a.tick();
  assert.deepEqual(a.moves.at(-1), [19, false]);
  a.fight(19, "win");
  await a.tick();
  await a.tick();
  assert.deepEqual(a.moves, [[24, false], [19, false], [24, false]]);
});
