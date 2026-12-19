const { WebContentsView, session } = require("electron");
const { scanStages } = require("./farm");

// Este código só roda no renderer isolado. Não execute código do jogo no Node
// nem na janela do HUB. As funções e tabelas de combate vêm do cliente carregado.
function prepare(profile, rewards) {
  // Somente o contexto descartável do simulador recebe estes dados.
  S = profile;
  rebuildMaps();
  const modifiers = { goldGain: 1, xpGain: 1, petGold: 1, petXp: 1, petMs: 1 };
  const team = formationOrder(partyHeroes()).map(hero => tpSnap(hero, 1, modifiers));
  if (!team.length || team.length !== profile.party.length ||
      team.some(h => !h.aid || !(h.max > 0))) throw Error("Equipe inválida");
  const power = partyPower();
  if (!(power > 0) || !Number.isFinite(power)) throw Error("Poder inválido");
  const xp = campRwMul("xp", rewards);
  const gold = campRwMul("gold", rewards);
  const trials = new Map();

  function simulate(id, runs) {
    const battles = trials.get(id) || [];
    trials.set(id, battles);
    for (let i = battles.length; i < runs; i++) {
      const r = campSim(team, 1000 + id * 17 + i * 31, id);
      const d = r.d ?? r.t;
      if (!(d > 0) || !Number.isFinite(d) || !Array.isArray(r.km) || r.km.length !== 3 ||
          ![0, 1, false, true].includes(r.win) || ![r.g, r.x].every(Number.isFinite)) throw Error("Luta inválida");
      battles.push({ s: id, d, km: r.km, win: Boolean(r.win), g: r.g, x: r.x });
    }
    // Repita os ciclos por várias recargas. Não conte prêmios únicos de primeira vitória.
    const chestState = { cd: {}, camp: { pw: power } };
    const context = { ppos: "on", blv: true, rand: mulberry32(81091), rwm: rewards };
    const seconds = battles.reduce((sum, r) => sum + r.d, 0);
    const cycles = Math.ceil(12 * 3600 / seconds);
    let clock = 0;
    for (let n = 0; n < cycles; n++) {
      for (const fight of battles) {
        clock += fight.d;
        campDropEnd(chestState, fight, context, clock, false);
      }
    }
    const chests = Object.values(chestState.chests || {}).reduce((a, b) => a + b, 0);
    return { runs, seconds, wins: battles.filter(r => r.win).length,
      xp: battles.reduce((sum, r) => sum + r.x, 0) * xpFrontMul(id, profile.prog.max) * xp,
      gold: battles.reduce((sum, r) => sum + r.g, 0) * gold,
      boxes: chests / cycles, name: stageInfo(id).wd.n };
  }
  return (ids, runs) => ids.map(id => simulate(id, runs));
}

function simulationCode(source, profile, rewards) {
  return `(() => {
    "use strict";
    // Desative efeitos e use a saída de recompensas brutas de campSim.
    const ENGINE_SRV = true, ABIL_COLOR = {}, HFX_KINDS = {}, XPM = { acc: 0 }, UI = {}, LIVE = {};
    const noop = () => {}, hudFeed = noop, abilSfx = noop, emitSparks = noop, emitSparkle = noop,
      emitDust = noop, emitDebris = noop, emitTrail = noop, tel = noop, sfxOn = () => false, pfxOn = () => false;
    const petMap = { get: id => S.pets[id] };
    ${source}
    window.simulate = (${prepare.toString()})(JSON.parse(${JSON.stringify(JSON.stringify(profile))}), ${JSON.stringify(rewards)});
  })()`;
}

async function simulateAccount(input, signal, progress) {
  const { source, profile, rewards } = input;
  if (typeof source !== "string" || source.length > 900000 || !profile?.party?.length ||
      profile.party.length > 5 || !profile.prog) throw Error("Simulador indisponível");
  signal.throwIfAborted();
  const isolated = session.fromPartition("hub-simulation");
  isolated.setPermissionRequestHandler((_wc, _permission, reply) => reply(false));
  isolated.setPermissionCheckHandler(() => false);
  isolated.webRequest.onBeforeRequest((details, reply) => reply({ cancel: !details.url.startsWith("data:") }));
  const view = new WebContentsView({ webPreferences: { session: isolated, sandbox: true,
    contextIsolation: true, nodeIntegration: false, backgroundThrottling: false } });
  const wc = view.webContents;
  wc.setWindowOpenHandler(() => ({ action: "deny" }));
  wc.on("will-navigate", event => event.preventDefault());
  wc.setAudioMuted(true);
  const dispose = () => { if (!wc.isDestroyed()) wc.close(); };
  signal.addEventListener("abort", dispose, { once: true });
  try {
    const blank = `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; base-uri 'none'; form-action 'none'">`;
    await wc.loadURL("data:text/html," + encodeURIComponent(blank));
    await wc.executeJavaScript(simulationCode(source, profile, rewards));
    const simulate = (ids, count) => {
      signal.throwIfAborted();
      return wc.executeJavaScript("window.simulate(" + JSON.stringify(ids) + "," + count + ")");
    };
    return await scanStages({ current: profile.prog.cur, max: profile.prog.max }, simulate, progress);
  } finally {
    signal.removeEventListener("abort", dispose);
    dispose();
  }
}

module.exports = { simulateAccount };
