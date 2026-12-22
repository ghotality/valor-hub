"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { EventEmitter } = require("node:events");
const { readAccounts } = require("../app/discord-snapshot.cjs");
const { createRelay } = require("../app/discord-client.cjs");
const { accountView } = require("../app/discord-card.cjs");

test("o cartão oculta os quatro nicks por padrão, sem alterar os dados do painel", () => {
  const reports = new Map([1,2,3,4].map(n => [n, { nick: "Privado" + n, king: 40 + n }]));
  const hidden = accountView(reports);
  assert.equal(hidden.online, 4);
  assert.doesNotMatch(JSON.stringify(hidden), /Privado/);
  assert.deepEqual(hidden.rows.map(r => r.name), ["Conta #1", "Conta #2", "Conta #3", "Conta #4"]);
  assert.deepEqual(accountView(reports, { hideNicks: false }).rows.map(r => r.name),
    ["Privado1", "Privado2", "Privado3", "Privado4"]);
  assert.doesNotMatch(JSON.stringify(accountView(reports, { hideNicks: true })), /Privado/);
});

test("mundo e fase têm prioridade mesmo com mapas extensos e a ordem do save", () => {
  const row = (detail, mode = "Campanha") =>
    accountView(new Map([[1, { nick: "A", activity: { mode, detail } }]])).rows[0];
  const live = row("Mundo 16 Distrito Neon · Difícil · Fase 10/10");
  assert.equal(live.stage, "Mundo 16 · Fase 10/10");
  assert.equal(live.difficulty, "Difícil");
  assert.equal(live.detail, "Campanha · Distrito Neon");
  const save = row("Pesadelo · Mundo 5 · Fase 8/10", "Campanha salva");
  assert.equal(save.stage, "Mundo 5 · Fase 8/10");
  assert.equal(save.difficulty, "Pesadelo");
  assert.equal(row("MUNDO 9 " + "Vale ".repeat(16) + "· Tormenta · Fase 7/10").stage, "Mundo 9 · Fase 7/10");
  assert.equal(row("Nível 3", "Masmorra").detail, "Nível 3");
  assert.equal(row("", "PvP").stage, "PvP");
});

const game = "https://valoridle.com.br/";
function slot(nick) {
  const wc = Object.assign(new EventEmitter(), {
    ipc: new EventEmitter(), mainFrame: {}, isDestroyed: () => false, getURL: () => game,
    send(channel, id) {
      assert.equal(channel, "hub:discord-read");
      this.reply = (data, frame = this.mainFrame, request = id) =>
        this.ipc.emit("hub:discord-result", { senderFrame: frame }, request, data);
    },
  });
  return { nick, state: "open", inGame: true, view: { webContents: wc } };
}

test("só conta aberta, da origem do jogo e com resposta atual pode entrar no cartão", async () => {
  const accounts = new Map([1, 2, 3, 4].map(n => [n, slot("Jogador " + n)]));
  const [first, second, third, fourth] = [...accounts.values()].map(a => a.view.webContents);
  second.getURL = () => "https://valoridle.com.br.exemplo.com/";
  accounts.get(3).inGame = false;
  const pending = readAccounts(accounts, game);
  assert.equal(second.reply, undefined);
  assert.equal(third.reply, undefined);
  first.reply({ nick: "Jogador 1" }, {});
  first.reply({ nick: "Jogador 1" }, first.mainFrame, -1);
  first.reply({ nick: "Jogador 1", gold: "25K" });
  fourth.reply({ nick: "Jogador 4", saved: true });
  assert.deepEqual([...(await pending)], [[1, { nick: "Jogador 1", gold: "25K" }]]);
  assert.equal(first.ipc.listenerCount("hub:discord-result"), 0);
});

test("recarga, troca de perfil e fechamento durante /contas descartam dados antigos", async () => {
  const accounts = new Map([1, 2, 3, 4].map(n => [n, slot("Jogador " + n)]));
  const [first, second, third, fourth] = [...accounts.values()].map(a => a.view.webContents);
  const pending = readAccounts(accounts, game);
  first.reply({ nick: "Jogador 1" });
  accounts.set(1, slot("Outro"));
  second.reply({ nick: "Outro" });
  third.emit("did-navigate");
  fourth.emit("destroyed");
  assert.equal((await pending).size, 0);
  for (const wc of [first, second, third, fourth]) {
    assert.equal(wc.ipc.listenerCount("hub:discord-result"), 0);
    assert.equal(wc.listenerCount("did-navigate"), 0);
    assert.equal(wc.listenerCount("destroyed"), 0);
  }
});

test("exige vínculo local e descarta a imagem se o dono desvincular durante a geração", async t => {
  let ws, key, complete;
  const sent = [];
  const hub = createRelay({
    store: { exists: () => !!key, save: async value => { key = value; }, remove: () => { key = null; } },
    render: () => new Promise(resolve => { complete = resolve; }),
    connect: () => (ws = {
      readyState: 1,
      send: raw => sent.push(JSON.parse(raw).op),
      close() { this.readyState = 3; },
    }),
  });
  t.after(() => hub.stop());
  const receive = msg => ws.onmessage({ data: JSON.stringify(msg) });
  const linked = { op: "state", linked: true, name: "teste" };
  const render = { op: "render", id: "12345678-1234-1234-1234-123456789012" };
  await hub.control("status");
  ws.onopen();
  await receive(linked);
  await receive(render);
  assert.equal(complete, undefined);
  await hub.control("issue");
  assert.ok(key);
  await receive(linked);
  const pending = receive(render);
  await hub.control("unlink");
  complete(Buffer.from("imagem"));
  await pending;
  assert.equal(key, null);
  assert.deepEqual(sent, ["hello", "issue", "unlink"]);
});
