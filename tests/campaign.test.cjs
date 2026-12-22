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
  return { c, state, moves, changed, visited, set, tick: controller.tick, projected: () => controller.projections,
    fight(s, result) { battle = { mode: "campaign", s, result }; } };
}

const off = { team: false, farm: false, chests: false, vip: false };

test("as opções começam desligadas e só mudam para a conta selecionada", async t => {
  const a = account(t), b = account(t);
  assert.deepEqual(a.set(), off);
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
  a.c.campSim = () => ({ win: 1, x: 10, d: 8 });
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
  let now = 1800000000000;
  t.mock.method(Date, "now", () => now);
  a.set("team");
  const pending = a.tick();
  a.state.heroes[1].ab = [3, 4];
  a.state.items.push({ id: 44, s: "arma" });
  await pending;
  assert.deepEqual(a.changed, []);
  assert.deepEqual(a.state.heroes[1].ab, [3, 4]);
  await a.tick();
  assert.deepEqual(a.changed, [], "não repetir imediatamente a análise descartada");
  now += 600000;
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

function mockStorage(t) {
  const store = new Map();
  const previous = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: {
    getItem: key => store.get(key) || null, setItem: (key, value) => store.set(key, value),
    removeItem: key => store.delete(key),
  }});
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, "localStorage", previous);
    else delete globalThis.localStorage;
  });
}

test("após uma troca de login, não reaplica as opções do perfil anterior", async t => {
  mockStorage(t);
  const a = account(t);
  a.set("farm");
  a.c.account = () => "segundo";
  assert.deepEqual(a.set(), off);
  a.set("team");
  a.c.account = () => "a";
  assert.deepEqual(a.set(), { ...off, farm: true });
});

function chestAccount(t) {
  const a = account(t);
  let now = 1800000000000;
  t.mock.method(Date, "now", () => now);
  a.elapse = ms => { now += ms; };
  a.waits = {};
  a.batches = a.dismissed = 0;
  Object.assign(a.state, { chests: { branco: 4, dourado: 2 }, dchests: [{c: "azul", slot: "arma"}] });
  Object.assign(a.c, {
    vipOn: () => true, chestRoomMsg: () => "", chestBusy: () => false, chestWaits: () => a.waits,
    vipOpenAll: async () => {
      a.batches++;
      a.state.chests = {};
      a.state.dchests = [];
    },
    closeChestResults: () => { a.dismissed++; },
  });
  return a;
}

test("exige VIP na ativação e em cada lote, inclusive após expirar", async t => {
  const a = chestAccount(t);
  assert.deepEqual(a.set(), { ...off, vip: true });
  a.c.vipOn = () => false;
  assert.deepEqual(a.set("chests"), off);
  a.c.vipOn = () => true;
  await a.tick();
  assert.equal(a.batches, 0);
  assert.equal(a.set("chests").chests, true);
  a.c.vipOn = () => false;
  await a.tick();
  assert.deepEqual(a.set(), off);
  assert.equal(a.batches, 0);
  a.c.vipOn = () => true;
  a.elapse(10000);
  await a.tick();
  assert.equal(a.batches, 1);
  assert.equal(a.dismissed, 1);
  assert.deepEqual(a.moves, []);
  a.c.vipOpenAll = undefined;
  assert.deepEqual(a.set(), off);
});

test("aguarda o maior prazo de abertura do lote e ignora o relógio de drop", async t => {
  const a = chestAccount(t);
  a.waits.dourado = { at: Date.now(), min: 1 };
  a.waits.azul = { at: Date.now(), min: 2 };
  a.waits.vermelho = { at: Date.now(), min: 99 };
  a.set("chests");
  await a.tick();
  a.elapse(60000);
  await a.tick();
  assert.equal(a.batches, 0);
  a.elapse(60000);
  await a.tick();
  assert.equal(a.batches, 1);
  a.elapse(60000);
  await a.tick();
  assert.equal(a.batches, 1);
});

test("baús aguardam janelas, espaço e outras aberturas sem parar o farm", async t => {
  const a = chestAccount(t);
  a.set("chests");
  a.c.paused = () => true;
  await a.tick();
  a.c.paused = () => false;
  a.c.chestBusy = () => true;
  a.elapse(10000);
  await a.tick();
  a.c.chestBusy = () => false;
  a.c.chestRoomMsg = dungeonOnly => dungeonOnly ? "" : "Sem espaço para heróis";
  a.set("farm");
  a.fight(29, "lose");
  a.elapse(10000);
  await a.tick();
  assert.equal(a.batches, 0);
  assert.deepEqual(a.moves, [[24, false]]);
  a.state.chests = {};
  a.elapse(10000);
  await a.tick();
  assert.equal(a.batches, 1);
});

test("não inicia lotes paralelos nem fecha janelas de outra conta", async t => {
  const a = chestAccount(t);
  let done;
  a.c.vipOpenAll = () => new Promise(resolve => { a.batches++; done = resolve; });
  a.set("chests");
  const pending = a.tick();
  a.elapse(90000);
  await a.tick();
  assert.equal(a.batches, 1);
  a.c.account = () => "outra";
  assert.equal(a.set().chests, false);
  a.state.chests = {};
  done();
  await pending;
  assert.equal(a.dismissed, 0);
});

test("respeita prazo após lote parcial e evita insistir após falhas", async t => {
  const a = chestAccount(t);
  a.c.vipOpenAll = async () => {
    if (++a.batches > 1) throw Error("indisponível");
    a.state.chests.branco--;
    a.waits.branco = { at: Date.now(), min: 3 };
  };
  a.set("chests");
  await a.tick();
  a.elapse(60000);
  await a.tick();
  assert.equal(a.batches, 1);
  a.elapse(120000);
  await a.tick();
  a.set("chests", false);
  a.set("chests");
  a.elapse(30000);
  await a.tick();
  assert.equal(a.batches, 2);
  assert.equal(a.dismissed, 1);
  a.set("chests", false);
  a.elapse(60000);
  await a.tick();
  assert.equal(a.batches, 2);
});

test("restaura a opção e o prazo por perfil sem depender da sessão anterior", async t => {
  mockStorage(t);
  const a = chestAccount(t);
  a.set("chests");
  a.c.vipOpenAll = async () => {
    a.waits.branco = { at: Date.now(), min: 3 };
  };
  await a.tick();
  a.c.chestWaits = () => ({});
  a.c.vipOpenAll = async () => { a.batches++; };
  const restored = createCampaign(a.c);
  t.after(() => restored.sync(null));
  assert.equal(restored.sync("Lua").chests, true);
  a.elapse(2 * 60000);
  await restored.tick();
  assert.equal(a.batches, 0);
  a.c.account = () => "segunda";
  assert.equal(restored.sync("Lua").chests, false);
  restored.sync("Lua", "chests", true);
  await restored.tick();
  assert.equal(a.batches, 1);
  a.c.account = () => "a";
  restored.sync("Lua");
  a.elapse(60000);
  await restored.tick();
  assert.equal(a.batches, 2);
});

test("venda é opcional, vinculada ao VIP e só aceita raridades disponíveis por perfil", async t => {
  mockStorage(t);
  const a = chestAccount(t);
  a.c.saleKeys = () => ["comum", "incomum", "raro", "epico"];
  const sale = { items: ["comum", "raro"], heroes: ["epico"] };
  const none = { items: [], heroes: [] };
  assert.deepEqual(a.set().sale, none);
  assert.equal(a.set("sale", { items: ["divino"], heroes: [] }), null);
  assert.equal(a.set("sale", { items: ["comum", "comum"], heroes: [] }), null);
  assert.equal(a.set("sale", { items: [3] }), null);
  a.c.vipOn = () => false;
  assert.equal(a.set("sale", sale), null);
  a.c.vipOn = () => true;
  assert.deepEqual(a.set().sale, none);
  assert.deepEqual(a.set("sale", sale).sale, sale);
  await a.tick();
  assert.equal(a.batches, 0);
  const reopened = createCampaign(a.c);
  t.after(() => reopened.sync(null));
  assert.deepEqual(reopened.sync("Lua").sale, sale);
  a.c.account = () => "segunda";
  assert.deepEqual(reopened.sync("Lua").sale, none);
  a.c.account = () => "a";
  assert.deepEqual(reopened.sync("Lua", "sale", none).sale, none);
});

test("não vende se o VIP, a conta ou a seleção mudar durante a abertura", async t => {
  const a = chestAccount(t);
  const sales = [];
  a.c.saleKeys = () => ["comum", "incomum", "raro"];
  a.c.sellBatch = (batch, rules) => sales.push({ batch, rules });
  const rules = { items: ["raro"], heroes: [] };
  for (const change of ["vip", "perfil", "seleção", "desligar", "normal"]) {
    a.c.vipOn = () => true;
    a.c.account = () => "a";
    a.set("chests");
    a.set("sale", rules);
    a.state.chests = { branco: 1 };
    a.c.vipOpenAll = async selling => {
      assert.equal(selling, true);
      if (change === "vip") a.c.vipOn = () => false;
      if (change === "perfil") a.c.account = () => "b";
      if (change === "seleção") a.set("sale", { items: [], heroes: [] });
      if (change === "desligar") a.set("chests", false);
      a.state.chests = {};
      return change;
    };
    a.elapse(60000);
    await a.tick();
  }
  assert.deepEqual(sales, [{ batch: "normal", rules }]);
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

test("analisa ao ligar e aplica os itens novos no próximo ciclo de 10 minutos por conta", async t => {
  const start = 1800000000000;
  let now = start;
  t.mock.method(Date, "now", () => now);
  const a = account(t);
  const state = t.mock.method(a.c, "state");
  const runs = t.mock.method(a.c, "campSim");
  a.set("team");
  await a.tick();
  assert.ok(a.visited.has(29));
  const initial = runs.mock.callCount();
  const reads = state.mock.callCount();
  a.state.items.push({ id: 50, s: "arma" });
  a.state.prog.max = 30;
  a.state.heroes[5].lv++;
  a.c.partyPower = () => 150;
  for (let s = 1; s < 600; s++) {
    now = start + s * 1000;
    await a.tick();
  }
  assert.equal(state.mock.callCount(), reads, "não consultar o jogo entre análises");
  assert.equal(runs.mock.callCount(), initial);
  assert.ok(!a.c.partyHeroes().some(h => h.eq.arma === 50));
  now = start + 600000;
  a.c.paused = () => true;
  await a.tick();
  assert.equal(runs.mock.callCount(), initial);
  a.c.paused = () => false;
  await a.tick();
  assert.ok(a.c.partyHeroes().some(h => h.eq.arma === 50));
  assert.ok(a.visited.has(39));
  assert.deepEqual(a.moves, []);
  const second = runs.mock.callCount();
  now += 600000;
  await a.tick();
  assert.ok(runs.mock.callCount() > second, "revisar mesmo sem mudanças");
});

test("alternar o farm durante a análise não cancela a equipe por 10 minutos", async t => {
  const a = account(t);
  a.set("team");
  const pending = a.tick();
  a.set("farm");
  await pending;
  assert.equal(a.changed.length, 1);
});

test("o farm acompanha o chefe e o baú sem varrer o inventário entre análises de equipe", async t => {
  const a = account(t);
  a.set("team");
  await a.tick();
  const calc = t.mock.method(a.c, "heroCalc");
  const items = a.state.items;
  Object.defineProperty(a.state, "items", { get() { assert.fail("consulta ao inventário"); } });
  a.set("farm");
  a.fight(29, "lose");
  await a.tick();
  assert.deepEqual(a.moves.at(-1), [24, false]);
  a.state.play = 1200;
  items.push({ id: 51, s: "arma" });
  await a.tick();
  assert.deepEqual(a.moves.at(-1), [19, false]);
  assert.equal(calc.mock.callCount(), 0);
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

function cycle(t) {
  let now = 1800000000000;
  t.mock.method(Date, "now", () => now);
  const a = account(t);
  a.next = ms => { now += ms; };
  a.c.bossWorthy = () => false;
  a.start = async () => {
    a.set("team");
    await a.tick();
    a.set("farm");
    a.fight(29, "lose");
    await a.tick();
    assert.deepEqual(a.moves.at(-1), [24, false]);
    await a.tick();
  };
  return a;
}

function pairedParty(t) {
  const a = cycle(t);
  a.c.AGENTS = ["mare", "brisa", "vespera", "torque", "lotus"].map((id, i) =>
    ({id, role: ["tank", "dps", "dps", "buffer", "healer"][i]}));
  a.state.heroes.length = 5;
  a.boss = "02-32-03-41-13";
  a.wave = "02-32-23-41-02";
  a.skills = (team = a.c.partyHeroes()) => team.map(h => h.ab.join("")).join("-");
  a.state.heroes.forEach((h,i) => { h.ab = a.boss.split("-")[i].split("").map(Number); });
  a.c.campSim = (team, seed, stage) => ({win: stage !== 29, d: 25,
    x: stage === 24 ? (a.skills(team) === a.wave ? 108 : 100) : 10});
  return a;
}

test("na mesma formação usa a sinergia de XP, aguarda o fim da luta e restaura o chefe", async t => {
  const a = pairedParty(t);
  await a.start();
  assert.equal(a.skills(), a.wave);
  a.next(1800001);
  a.c.battle().time = 44;
  await a.tick();
  assert.equal(a.state.prog.cur, 24);
  a.fight(24, "win");
  await a.tick();
  assert.equal(a.skills(), a.boss);
  assert.deepEqual(a.moves.at(-1), [29, true]);
});

test("a troca de habilidades para o dourado é reversível e uma edição manual sobrevive ao desligamento", async t => {
  const a = pairedParty(t);
  a.c.bossWorthy = stage => stage === 19;
  await a.start();
  assert.equal(a.skills(), a.wave);
  a.state.play = 1200;
  await a.tick();
  assert.equal(a.state.prog.cur, 19);
  assert.equal(a.skills(), a.boss);
  a.state.cd.dourado = 2100;
  await a.tick();
  assert.equal(a.skills(), a.wave);
  a.state.heroes[2].ab = [4, 2];
  a.set("team", false);
  assert.equal(a.skills(), "02-32-42-41-13");
});

test("recarregar durante o farm devolve as skills no perfil certo antes de subir", async t => {
  mockStorage(t);
  const a = pairedParty(t);
  await a.start();
  assert.equal(a.skills(), a.wave);
  a.set();
  const fresh = createCampaign(a.c);
  t.after(() => fresh.sync(null));
  fresh.sync("Lua", null, null, 10000);
  await fresh.tick();
  assert.equal(a.skills(), a.boss);
  assert.equal(a.state.prog.cur, 29);
  assert.equal(localStorage.getItem("valor-hub:kit:a:Lua"), null);
});

test("uma vitória no chefe não compensa perder a onda anterior", async t => {
  const a = account(t);
  a.c.campSim = (team, seed, s) => {
    const alternate = team.some(h => h.id === 6);
    return {win: s === 29 ? alternate : !alternate, d: 10, x: 10};
  };
  a.set("team");
  await a.tick();
  assert.deepEqual(a.state.party, [1,2,3,4,5]);
});

test("sinergia conjunta passa pela confirmação mesmo se os três primeiros testes empatarem", async t => {
  const a = pairedParty(t);
  a.state.heroes.forEach(h => { h.ab = [0,1]; });
  a.c.campSim = (team, seed, s) => ({win: s !== 29 || (seed >= 582771 && a.skills(team) === a.boss), x: 5, d: 10});
  a.set("team");
  await a.tick();
  assert.equal(a.skills(), a.boss);
});

test("avalia um kit de revanche durante o farm sem tocar na equipe até a hora do chefe", async t => {
  const a = pairedParty(t);
  await a.start();
  const retry = "20-32-03-41-13";
  const simulate = a.c.campSim;
  a.c.campSim = (team, seed, s) => s === 29 ? {win: a.skills(team) === retry, x: 5, d: 10} : simulate(team, seed, s);
  await a.tick();
  assert.equal(a.skills(), a.wave);
  a.next(120001);
  await a.tick();
  assert.equal(a.skills(), retry);
  assert.equal(a.state.prog.cur, 29);
  a.state.prog.max = 30;
  a.state.prog.cur = 30;
  a.fight(30);
  await a.tick();
  assert.equal(a.skills(), a.boss);
});

test("poder de farm maior não antecipa revanche com zero vitórias e não dispara cálculos a cada tick", async t => {
  const a = cycle(t);
  a.set("farm");
  a.fight(29, "lose");
  await a.tick();
  const runs = t.mock.method(a.c, "campSim");
  a.c.partyPower = () => 120;
  await a.tick();
  assert.ok(runs.mock.callCount() > 0);
  const count = runs.mock.callCount();
  for (let i = 0; i < 90; i++) { a.next(1000); await a.tick(); }
  assert.equal(runs.mock.callCount(), count);
  assert.deepEqual(a.moves, [[24, false]]);
});

test("a busca avançada limita as fases e confirma as melhores antes de escolher", async t => {
  const a = account(t);
  a.state.prog.max = a.state.prog.cur = 999;
  const seen = new Set();
  let runs = 0;
  a.c.campSim = (team, seed, s) => {
    if (s < 999) { seen.add(s); runs++; }
    return { win: s < 999, x: s === 899 ? 20 : 10, d: 10 };
  };
  a.set("farm");
  a.fight(999, "lose");
  await a.tick();
  assert.equal(a.state.prog.cur, 899);
  assert.equal(seen.size, 60);
  assert.ok(runs <= 420);
});

test("o XP real desconta o intervalo entre lutas e corrige o destino de farm", async t => {
  const a = cycle(t);
  a.state.heroes.forEach(h => { h.txp = 0; });
  a.c.campSim = (_, seed, s) => ({win: s !== 29, d: 10, x: s === 24 ? 100 : s === 21 ? 90 : 2});
  a.set("farm");
  a.fight(29, "lose");
  await a.tick();
  for (let i = 0; i < 19; i++) {
    a.next(20000);
    a.state.heroes.forEach(h => { h.txp += 100; });
    await a.tick();
  }
  assert.equal(a.set().measuredXp, 18000);
  for (let i = 0; i < 11; i++) {
    a.next(20000);
    a.state.heroes.forEach(h => { h.txp += 100; });
    await a.tick();
  }
  assert.equal(a.state.prog.cur, 21);
  assert.equal(a.set().measuredXp, undefined);
});

test("alterna o pet de combate e o de XP sem pegar o pet de uma expedição", async t => {
  const a = cycle(t);
  a.state.heroes[5].ex = true;
  a.state.heroes[5].pt = "ocupado";
  a.state.pets = { luta: {r:3}, bonus: {r:4,ln:["xp"]}, ocupado:{r:7,ln:["xp"]} };
  for (let i=0;i<4;i++) a.state.pets["dano"+i] = {r:2};
  a.c.heroCalc = h => ({power: 10 + (h.pt === "luta" ? 20 : h.pt?.startsWith("dano") ? 10 : 0)});
  a.c.campSim = (team, seed, s) => ({win: s < 29, d: 10,
    x: s === 24 ? (team.some(h => h.pt === "bonus") ? 120 : 100) : 5});
  await a.start();
  const pets = () => a.c.partyHeroes().map(h => h.pt);
  assert.ok(pets().includes("bonus"));
  assert.equal(new Set(pets()).size, 5);
  a.set("farm", false);
  assert.ok(!pets().includes("bonus"));
  assert.ok(pets().includes("luta"));
  assert.equal(a.state.heroes[5].pt, "ocupado");
});

test("a peça de XP volta à mochila e o item de dano só entra na revanche validada", async t => {
  const a = cycle(t);
  const items = a.state.items = [
    {id: 80, s:"idolo", eq:2}, {id:81, s:"idolo", idl:[{k:"xpGain",v:.15}]},
    {id:82, s:"idolo", idl:[{k:"bossDmg",v:.25}]}, {id:83, s:"idolo", pn:1, idl:[{k:"xpGain",v:.5}]}];
  a.state.heroes[1].eq.idolo = 80;
  a.c.SLOTS = ["idolo"];
  a.c.equipItem = (h, it) => {
    const old = items.find(i => i.id === h.eq.idolo);
    if (old) old.eq = null;
    h.eq.idolo = it.id;
    it.eq = h.id;
  };
  a.c.campSim = (team, seed, s) => {
    const ring = team[1].eq.idolo;
    return {win: s < 29 || ring === 82, d:10, x:s === 24 ? (ring === 81 ? 130 : 100) : 5};
  };
  await a.start();
  assert.equal(a.state.heroes[1].eq.idolo, 81);
  await a.tick();
  a.next(120001);
  await a.tick();
  assert.equal(a.state.heroes[1].eq.idolo, 82);
  a.set("team", false);
  assert.equal(a.state.heroes[1].eq.idolo, 80);
  assert.ok(!items.slice(1).some(it => it.eq));
});

function reserveParty(t) {
  const a = cycle(t);
  a.state.heroes[5].lv = 5;
  a.state.heroes.forEach(h => { h.txp = 12000; });
  a.c.campSim = (team, seed, stage) => ({win: stage < 29 || team.some(h => h.id === 6 && h.lv >= 15),
    x: stage === 24 ? 100 : 5, d: 10});
  return a;
}

async function projections(a) {
  for (let i = 0; i < 500; i++) {
    const result = a.projected();
    const total = a.state.heroes.filter(h => !h.ex && !a.state.party.includes(h.id)).length;
    if (result?.length === total) return result;
    await new Promise(resolve => setTimeout(resolve, 5));
  }
  assert.fail("A projeção não terminou");
}

test("atualização durante treino da v3.0.0 devolve o titular e não recomeça a treinar", async t => {
  mockStorage(t);
  const a = reserveParty(t);
  a.state.party = [1,6,3,4,5];
  a.state.heroes[5].ab = [2,0];
  const key = "valor-hub:kit:a:Lua";
  localStorage.setItem(key, JSON.stringify({owner:"a:Lua", kind:"farm", before:[1,2,3,4,5],
    after:[1,6,3,4,5], changes:[{id:6, a:5, skills:{before:[0,1],after:[2,0]}}]}));
  a.set();
  await a.tick();
  assert.equal(localStorage.getItem(key), null);
  assert.deepEqual(a.state.party,[1,2,3,4,5]);
  assert.deepEqual(a.state.heroes[5].ab,[0,1]);
  assert.equal(a.state.heroes[5].txp,12000);
  await a.start();
  assert.deepEqual(a.state.party,[1,2,3,4,5]);
});

test("estima o primeiro nível sem escalar a reserva nem interromper o farm", async t => {
  const a = reserveParty(t);
  await a.start();
  const before = structuredClone(a.state);
  const moves = a.moves.length, swaps = a.changed.length;
  const [row] = await projections(a);
  assert.equal(row.level,15);
  assert.equal(row.sameLevel,true);
  assert.equal(row.out,2);
  assert.equal(a.set().reserves,undefined);
  assert.deepEqual(a.state, before);
  assert.equal(a.moves.length, moves);
  assert.equal(a.changed.length, swaps);
  assert.deepEqual(a.state.party, [1,2,3,4,5]);
  assert.equal(a.state.prog.cur, 24);
  a.next(30 * 60000);
  await a.tick();
  assert.deepEqual(a.state.party, [1,2,3,4,5]);
  assert.deepEqual(a.state.heroes[5].ab,[0,1]);
  assert.equal(a.state.prog.cur, 29);
});

test("testa todas as raridades e funções, inclusive além da quarta reserva, com equipamento e pares ordenados", async t => {
  const a = reserveParty(t);
  const { heroes, items } = a.state;
  heroes[0].lv = 22;
  for (const [i,role] of ["tank","healer","dps","buffer","debuffer","dps"].entries()) {
    a.c.AGENTS.push({id:"extra"+i, role});
    heroes.push({...heroes[5], id:7+i, a:6+i, r:i, ex:i===5});
  }
  items.push({id:10, s:"arma"}, {id:500, s:"arma", pn:1});
  a.c.heroCalc = h => ({power:h.lv + (h.id===11 && h.eq.arma === 10 ? 20 : 0)});
  const equal = new Set();
  a.c.campSim = team => {
    if (team.every(h => h.lv === 22)) equal.add(team.find(h => h.id > 5)?.id);
    const win = team.some(h => h.id===11 && h.lv>=17 && h.eq.arma===10 && String(h.ab)==="4,3");
    assert.ok(!team.some(h => h.eq.arma===500));
    return {win, x:1, d:10};
  };
  a.set("team");
  await a.tick();
  const rows = await projections(a);
  assert.equal(rows.length,6);
  assert.equal(rows.find(row=>row.id===11).level,17);
  assert.ok(rows.filter(row=>row.id!==11).every(row=>row.level===null));
  assert.deepEqual([...equal].filter(Boolean).sort((a,b)=>a-b), [6,7,8,9,10,11]);
  assert.deepEqual(heroes[10].eq,{});
  assert.deepEqual(heroes[10].ab,[0,1]);
});

test("compara com o titular real mesmo quando o nível de referência é diferente e descarta empates", async t => {
  const a = reserveParty(t);
  a.state.heroes[1].lv = 11;
  a.c.campSim = team => {
    const h = team.find(h => h.id === 6 || h.id === 2);
    return {win:1,d:h.id===6 ? 40-h.lv : 39-h.lv, x:10};
  };
  a.set("team");
  await a.tick();
  const [row] = await projections(a);
  assert.equal(row.out,2);
  assert.equal(row.sameLevel,false);
  assert.equal(row.level,14);
});

test("mantém a campanha livre, reutiliza projeções e cancela ao desligar ou mudar de perfil", async t => {
  const a = reserveParty(t);
  let runs = 0;
  const fight = a.c.campSim;
  a.c.campSim = (team,...rest) => {
    if (team.some(h => h.id===6 && h.lv>5)) runs++;
    return fight(team,...rest);
  };
  a.set("team");
  await a.tick();
  assert.equal(runs,0);
  assert.equal(a.projected().length,0);
  await projections(a);
  const count = runs;
  assert.ok(count>0);
  a.next(600000);
  await a.tick();
  await projections(a);
  assert.equal(runs,count);
  a.set("team",false);
  assert.equal(a.projected(),undefined);
  a.set("team");
  await a.tick();
  a.c.account = () => "outro";
  a.set();
  assert.equal(a.projected(), undefined);
  await new Promise(resolve=>setTimeout(resolve,30));
  assert.equal(runs,count);
});

test("usa o par projetado só após atingir o nível e confirmar o ganho na equipe real", async t => {
  const a = reserveParty(t);
  let allowed = true;
  a.c.campSim = (team, seed, stage) => {
    const good = team.some(h => h.id === 6 && h.lv >= 15 && String(h.ab) === "4,3");
    return { win:stage===29 ? good : !good || allowed, x:10, d:10 };
  };
  a.set("team");
  await a.tick();
  const [row] = await projections(a);
  assert.equal(row.level,15);
  assert.deepEqual(row.skills,[4,3]);
  assert.deepEqual(a.state.party,[1,2,3,4,5]);
  a.state.heroes[5].lv = 15;
  allowed = false;
  a.next(600000);
  await a.tick();
  assert.deepEqual(a.state.party,[1,2,3,4,5], "perdeu a onda anterior");
  await projections(a);
  allowed = true;
  a.next(600000);
  await a.tick();
  assert.deepEqual(a.state.party,[1,6,3,4,5]);
  assert.deepEqual(a.state.heroes[5].ab,[4,3]);
});

test("a reavaliação de dez minutos prepara melhorias sem equipar no meio do farm", async t => {
  const a = pairedParty(t);
  await a.start();
  await a.tick();
  a.state.items.push({id: 75, s: "arma"});
  const old = a.c.campSim;
  a.c.campSim = (team, seed, s) => s === 29 && team.some(h => h.eq.arma === 75) ?
    {win: 1, d: 8, x: 100} : old(team, seed, s);
  a.next(10 * 60000);
  await a.tick();
  assert.equal(a.skills(), a.wave);
  assert.ok(!a.state.items[0].eq);
  a.next(20 * 60000);
  await a.tick();
  assert.ok(a.state.items[0].eq);
  assert.equal(a.state.prog.cur, 29);
});

test("desligar o farm durante a simulação de XP descarta a troca temporária", async t => {
  const a = pairedParty(t);
  a.set("team");
  await a.tick();
  a.set("farm");
  a.fight(29, "lose");
  await a.tick();
  const task = a.tick();
  a.set("farm", false);
  await task;
  assert.equal(a.skills(), a.boss);
  assert.deepEqual(a.moves, [[24, false]]);
});

test("o farm por conta própria nunca altera skills, pets, titulares ou equipamento", async t => {
  const a = pairedParty(t);
  const before = structuredClone(a.state.heroes);
  a.set("farm");
  a.fight(29, "lose");
  await a.tick();
  await a.tick();
  a.next(30 * 60000);
  await a.tick();
  assert.deepEqual(a.state.heroes, before);
  assert.equal(a.changed.length, 0);
});

function saleFixture() {
  const { chestSales } = require("../app/campaign");
  const keys = ["comum", "incomum", "raro", "epico", "lendario", "mitico", "supremo", "celestial", "divino"];
  const reward = (type, r, id, extra) => ({ type, kept: true, obj: { r, id }, ...extra });
  const out = keys.flatMap((_, i) => [reward("item", i, 100 + i), reward("hero", i, 200 + i)]);
  out.push(reward("item", 2, 1), reward("hero", 2, 2), reward("hero", 2, 3),
    reward("item", 2, 4, { mail: true }), reward("hero", 2, 5, { kept: false }),
    reward("item", 2, 6, { sold: true }), reward("other", 2, 7));
  const ctx = {
    S: { items: [{ id: 1 }], heroes: [{ id: 2 }], party: [3] }, SLOTS: ["arma"],
    CXG: { sellR: new Set([0]) }, document: { querySelector: () => ({ isConnected: true }) },
    RAR: keys.map(key => ({ key })), rarVis: () => ctx.RAR, mkAsPref: () => ({ h: 5 }),
    calls: 0, sold: [], cxgShow: rewards => { ctx.CXG.res = rewards; ctx.CXG.on = true; },
    cxgSellList: () => ctx.CXG.res.flatMap(box => box.out.map(o => ({ o, r: o.obj.r }))),
    cxgSellDo(mode) {
      assert.equal(mode, "sel");
      ctx.sold = ctx.cxgSellList().filter(({ r }) => ctx.CXG.sellR.has(r)).map(({ o }) => o.obj.id);
    },
    async vipOpenAll() {
      ctx.calls++;
      ctx.CXG.wait = true;
      assert.equal(ctx.mkAsPref().h, -1);
      assert.equal(ctx.mkAsPref().i.arma, -1);
      ctx.CXG.wait = false;
      ctx.cxgShow([{ out }], { k: "branco" });
    },
  };
  const api = require("node:vm").runInNewContext("(" + chestSales.toString() + ")()", ctx);
  return { api, ctx, keys };
}

test("venda VIP separa as 100 combinações de raridade ou nenhuma em cada categoria", async () => {
  const { api, ctx, keys } = saleFixture();
  const batch = await api.vipOpenAll(true);
  const original = ctx.CXG.sellR;
  for (const item of [null, ...keys]) for (const hero of [null, ...keys]) {
    ctx.sold = [];
    api.sellBatch(batch, { items: item ? [item] : [], heroes: hero ? [hero] : [] });
    const expected = [];
    if (item) expected.push(100 + keys.indexOf(item));
    if (hero) expected.push(200 + keys.indexOf(hero));
    assert.deepEqual(Array.from(ctx.sold).sort(), expected);
    assert.equal(ctx.CXG.res, batch.rewards);
    assert.equal(ctx.CXG.sellR, original);
    assert.equal(ctx.mkAsPref().h, 5);
  }
});

test("não abre sem filtros seguros nem vende se a tabela ou o lote mudar", async () => {
  const { api, ctx } = saleFixture();
  const rules = { items: ["raro"], heroes: ["raro"] };
  ctx.rarVis = () => [];
  await api.vipOpenAll(true);
  await api.vipOpenAll(false);
  ctx.rarVis = () => ctx.RAR.slice(1);
  await api.vipOpenAll(true);
  assert.equal(ctx.calls, 0);
  ctx.rarVis = () => ctx.RAR;
  const batch = await api.vipOpenAll(true);
  ctx.RAR.reverse();
  api.sellBatch(batch, rules);
  assert.deepEqual(ctx.sold, []);
  ctx.RAR.reverse();
  ctx.CXG.res = [...batch.rewards];
  api.sellBatch(batch, rules);
  assert.deepEqual(ctx.sold, []);
});
