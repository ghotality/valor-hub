// Consulta a interface e o save local no contexto isolado do Electron.
if (window.top === window && location.origin === "https://valoridle.com.br") {
  const { ipcRenderer } = require("electron");
  const $ = selector => document.querySelector(selector);
  const text = element => element?.textContent.trim().slice(0, 48) || "";
  const number = value => Number.isSafeInteger(value) && value >= 0 ? value : null;
  const fmt = value => number(value)?.toLocaleString("pt-BR");
  // Na ordem dos índices do save. A chave da arte nem sempre é o nome exibido.
  const artKeys = new Map([
    ["Isa", "lotus"], ["Mirelle", "ramos"], ["Raga", "brisa"], ["Rey", "vespera"],
    ["Aeron", "faisca"], ["Brax", "bastiao"], ["Kael", "abalo"], ["Thorum", "mare"],
    ["Elyon", "vigia"], ["Seraphine", "torque"], ["Corrupt", "corrupt"], ["Karen", "karen"],
    ["Koda", "koda"], ["Naja", "naja"], ["Ellie", "ellie"], ["Zora", "zora"],
  ]);
  const names = [...artKeys.keys()];
  const figures = new Map();
  let checkedArt = false;

  // O card novo mostra só o rosto. Leia uma vez as figuras estáticas já
  // carregadas pelo jogo, sem executar scripts nem buscar arquivos externos.
  function readFigures() {
    if (checkedArt) return;
    checkedArt = true;
    for (const script of document.scripts) {
      if (script.src) continue;
      const source = script.textContent;
      const start = source.search(/\bconst\s+CUSTOM_ART\s*=\s*\{/);
      if (start < 0) continue;
      const end = source.slice(start).search(/^[ \t]*};/m);
      if (end < 0) continue;
      const catalog = source.slice(start, start + end);
      const entries = catalog.split(/^[ \t]+(\w+):\s*\{/m);
      for (let i = 1; i < entries.length; i += 2) {
        const src = entries[i + 1].match(/\bportrait:\s*['"](data:image\/(?:webp|png);base64,[A-Za-z0-9+/=]{1,64000})['"]/);
        if (src) figures.set(entries[i], src[1]);
      }
      break;
    }
  }

  // O inventário só aparece no DOM ao abrir Itens. Leia o save do próprio jogo
  // nesta partição. Se houver mais de um candidato, não misture perfis.
  function savedGame(nick, ids) {
    let match;
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!/^valor-idle-save-v1(?::[^:]+)?$/.test(key)) continue;
      let game;
      try { game = JSON.parse(localStorage.getItem(key)); } catch { continue; }
      if (!game?.prof?.nick || !Array.isArray(game.items) || !Array.isArray(game.party)) continue;
      if (nick && game.prof.nick !== nick) continue;
      if (ids.length && !ids.every(id => game.party.some(item => String(item) === id))) continue;
      if (match) return null;
      match = game;
    }
    return match;
  }

  function savedParty(game) {
    if (!Array.isArray(game.heroes)) return [];
    return game.party.filter(Boolean).slice(0, 5).map(id => {
      const hero = game.heroes.find(h => h?.id === id);
      if (!hero) return null;
      const name = names[hero.a] || "Herói";
      return { name, icon: figures.get(artKeys.get(name)), lv: number(hero.lv), rarity: number(hero.r), power: fmt(hero.power) };
    }).filter(Boolean);
  }

  function hero(card) {
    const name = text(card.querySelector(".pc-name"));
    const src = figures.get(artKeys.get(name)) || card.querySelector(".pc-port img")?.src || "";
    return {
      name,
      lv: text(card.querySelector(".plvn")) || card.dataset.lv,
      power: text(card.querySelector(".ppwn")) || card.title.match(/Poder\s*:?\s*(\d[\d.,]*[A-Za-z]*)/i)?.[1],
      rarity: card.className.match(/\br(\d)\b/)?.[1],
      icon: src.length < 256000 && /^data:image\/(png|webp|jpeg);base64,/.test(src) ? src : "",
    };
  }

  function kingLevel(save) {
    const badge = text($(".top-rei .tr-port b, #hudRei .hr-tx b:not(.new)"));
    const level = badge.match(/^(?:Nv\.?\s*)?(\d+)$/i)?.[1];
    const rei = save?.rei;
    return Number(level) || number(rei?.lv ?? rei?.level ?? rei?.l) || null;
  }

  // Os títulos da bandeja preservam a quantidade real mesmo quando o ícone diz 99+.
  function trayCount(button) {
    const n = button?.title.match(/:\s*(\d+)\s+para abrir/i)?.[1] || text(button?.querySelector("b"));
    return /^\d+$/.test(n) ? Number(n) : null;
  }

  function hourly(amount) {
    if (!Number.isFinite(amount) || amount < 0) return "";
    return "≈ " + Math.round(amount).toLocaleString("pt-BR",
      amount >= 1e9 ? { notation: "compact", maximumSignificantDigits: 3 } : {});
  }

  // O jogo arredonda EXP/min antes de exibir. O bônus ao lado
  // do valor já foi aplicado e não deve entrar outra vez na conta.
  function hourlyXp(rate) {
    if (/^medindo/i.test(rate)) return "Medindo…";
    const parts = rate.match(/^(\d{1,3}(?:\.\d{3})+|\d+)(?:,(\d+))?\s*([a-z]*)$/i);
    if (!parts) return "";
    const unit = ["", "k", "m", "b", "t", "qa", "qi", "sx", "sp", "oc", "no", "dc"]
      .indexOf(parts[3].toLowerCase());
    if (unit < 0) return "";
    const perMinute = Number(parts[1].replaceAll(".", "") + "." + (parts[2] || "0"));
    return hourly(perMinute * 1000 ** unit * 60);
  }

  function savedCampaign(save) {
    const stage = number(save?.prog?.cur);
    if (stage == null) return null;
    const difficulty = ["Normal", "Difícil", "Pesadelo", "Tormenta", "Inferno",
      "Eclipse", "Abismo", "Ruína", "Caos", "Vazio"][Math.floor(stage / 200)];
    if (!difficulty) return null;
    const world = Math.floor(stage % 200 / 10) + 1;
    const detail = difficulty + " · Mundo " + world + " · Fase " + (stage % 10 + 1) + "/10";
    const record = save.rend?.[stage];
    const history = value => Number.isFinite(record?.t) && record.t >= 30 && Number.isFinite(value)
      ? hourly(value * 3600 / record.t) : "";
    return { mode: "Campanha salva", detail, saved: true,
      xpHour: history(record?.x), goldHour: history(record?.g) };
  }

  function activity(save) {
    // O rótulo acessível da batalha acompanha a luta mesmo em outra aba do jogo.
    const stage = ($("#hudStageWrap")?.getAttribute("aria-label") || "").replace(/\s+/g, " ").trim().slice(0, 140);
    const mode = text($("#stageInfo .mode-tag"));
    const mini = text($("#stageInfo .mini-stage"));
    const rate = text($("#hudLive .xpm b"));
    if (mode) {
      if (/^PvP\b/i.test(mode)) return { mode };
      const level = mini.match(/Nível\s+\d+(?:\/10)?/i)?.[0];
      const description = stage.toLowerCase().startsWith(mode.toLowerCase() + " ") ? stage.slice(mode.length + 1) : stage;
      const detail = description.split(/\s*·\s*/).filter(part => part && part.toLowerCase() !== mode.toLowerCase());
      if (level) detail.push(level);
      return { mode, detail: detail.join(" · ") };
    }
    if (rate || /Mundo \d+.*Fase \d+/i.test(mini)) {
      const detail = /^Mundo \d+/i.test(stage) ? stage.replace(/^MUNDO /, "Mundo ") : mini;
      // goldRate é a média de ouro de combate por segundo calculada pelo jogo.
      const gold = save?.stats?.goldRate;
      return { mode: "Campanha", detail, xpHour: hourlyXp(rate),
        goldHour: Number.isFinite(gold) ? hourly(gold * 3600) : "" };
    }
    // A tela pode manter o banner de campanha mesmo sem batalha.
    if (stage && !/^Mundo \d+/i.test(stage)) return { mode: "Batalha", detail: stage };
    return savedCampaign(save);
  }

  // Mantém dados de combate separados da conta, dos cookies e do restante do save.
  function combatTeam(save) {
    if (!Array.isArray(save.heroes) || !Array.isArray(save.party) || !Array.isArray(save.items)) return null;
    const heroes = save.party.filter(Boolean).map(id => save.heroes.find(hero => hero.id === id));
    if (!heroes.length || heroes.some(h => !h)) return null;
    const gear = new Set(heroes.flatMap(hero => Object.values(hero.eq || {})));
    const pets = {};
    for (const h of heroes) if (typeof h.pt === "string" && save.pets?.[h.pt]) pets[h.pt] = save.pets[h.pt];
    const party = heroes.map(h => h.id);
    return { party, items: save.items.filter(item => gear.has(item.id)), pets,
      heroes: heroes.map(({ id, a, r, lv, b, ab, eq, pt }) => ({ id, a, r, lv, b, ab, eq, pt })),
      set: { nums: false }, stats: {}, gold: 0, prog: { cur: save.prog.cur, max: save.prog.max, firsts: {} },
      play: 0, cd: {} };
  }

  function bonuses(save) {
    const now = Date.now();
    const banner = document.querySelector("#hudEvt");
    const evt = { xp: 1, gold: 1 };
    if (banner?.textContent.includes("Bônus global")) {
      const label = banner.querySelector("b")?.textContent || "";
      let factor = 1;
      for (const part of label.split("·")) {
        const percent = part.match(/\+(\d+)%/)?.[1];
        if (percent) factor = 1 + Number(percent) / 100;
        if (/EXP/i.test(part)) evt.xp = factor;
        if (/ouro/i.test(part)) evt.gold = factor;
      }
    }
    return { bst: { xp: save.bst?.xp > now, gold: save.bst?.gold > now },
      vip: save.vipEnd > now, bls: Boolean(banner?.textContent.includes("Bênção")), evt };
  }

  // Só os módulos do motor já carregado vão para o processo de simulação.
  // Não rode o código coletado aqui, na página em jogo ou no processo principal.
  function combatSource(source) {
    const lines = source.split("\n");
    const starts = ["const $=", "const STATS=", "const RAR_ALL=", "const GZERO=", "let S=null;",
      "const RF=", "let B=null;", "const BIOMES=", "const PVP={W:", "const DBF=", "const SUP_ON=", "const CXR=",
      "const SUMMON=", "const HK=", "const NJ=", "const ZK=", "const EL=", "const BK=",
      "const DB_KITS=", "const EPX=", "function invHeroes(", "const TP_HPK=", "const ST={V:", "const XPF=", "const PET={LIVE:"];
    const blocks = starts.map(prefix => lines.find(line => line.startsWith(prefix)));
    if (blocks.some(line => !line || line.length > 200000 || line.includes("data:audio"))) return null;
    // Parâmetros da versão carregada, sem imagens, áudio ou scripts de inicialização.
    const step = source.match(/const STEP=[.\d]+;/)?.[0];
    const floor = source.match(/const LANE_H=\d+,GROUND_Y=\d+,FEET_Y=\d+,BGW=\d+;/)?.[0];
    const bonuses = ["BOOST_MUL", "VIP", "BLESS"].map(key =>
      source.match(new RegExp("\\b" + key + "=\\{[^{};]{1,300}\\}"))?.[0]);
    if (!step || !floor || bonuses.some(b => !b)) return null;
    blocks.push(floor, "const " + bonuses.join(",") + ";");
    const enemies = {};
    for (const m of source.matchAll(/^\s*(\w+): Object\.assign\((\{"cell":[^\n]{1,650}?\}), \{ strip:/gm)) {
      const { hit, topY, footY, fly } = JSON.parse(m[2]);
      enemies[m[1]] = { hit, topY, footY, fly };
    }
    if (!enemies.boss_w01) return null;
    blocks.push("const ENEMY_ART=" + JSON.stringify(enemies));
    return blocks.join("\n;\n") + "\n;" + step;
  }

  let version = 0, previousTeam, engine;
  function farmData(save, currentActivity) {
    if (!save?.prog || currentActivity?.mode !== "Campanha") return null;
    const here = $('[data-act="goStage"].here[data-s]');
    const current = here ? Number(here.dataset.s) : save.prog.cur;
    const max = number(save.prog.max);
    const auto = $('input[data-chg="auto"]')?.checked ?? save.prog.auto;
    if (number(current) == null || max == null || current > max) return null;
    const team = combatTeam(save);
    if (!team) return null;
    const rewards = bonuses(save);
    const key = JSON.stringify([save.prof.nick, team.heroes, team.items, team.pets, rewards, max]);
    if (previousTeam?.key !== key) version++;
    team.prog.cur = current;
    previousTeam = { key, profile: team, rewards };
    return { current, max, auto, version };
  }

  ipcRenderer.on("hub:prepare", (_event, id) => {
    let result = null;
    try {
      const info = snapshot();
      if (info?.farm && !info.saved) {
        if (!engine) {
          for (const script of document.scripts) {
            if (script.src) continue;
            const source = script.textContent;
            if (source.includes("function campSim(")) {
              engine = combatSource(source);
              break;
            }
          }
        }
        if (engine) result = { source: engine, profile: previousTeam.profile, rewards: previousTeam.rewards,
          version: info.farm.version, nick: info.nick };
      }
    } catch { /* Cliente incompatível ou jogo recarregando. */ }
    ipcRenderer.send("hub:prepared", id, result);
  });

  // Um clique do usuário, uma única mudança pelo mapa do jogo. Sem editar
  // o save, fechar janelas alheias ou iniciar outras tentativas em segundo plano.
  async function goFarm({ stage, nick, from, version: expected }) {
    const info = snapshot();
    if (!info || info.saved) return "offline";
    if (info.nick !== nick || info.farm?.version !== expected || info.farm.current !== from ||
        !Number.isInteger(stage) || stage < 0 || stage > info.farm.max) return "stale";
    const busy = () => visible($("#modal:not(.hidden)")) || visible($("#title")) ||
      Boolean(text($("#stageInfo .mode-tag")));
    const find = async selector => {
      for (let i = 0; i < 15 && !busy(); i++) {
        const node = $(selector);
        if (visible(node) && !node.matches(':disabled,[aria-disabled="true"],.locked')) return node;
        await new Promise(resolve => setTimeout(resolve, 60));
      }
    };
    if (busy()) return "busy";
    const play = await find('.nv[data-tab="jogar"]');
    if (!play) return "unavailable";
    if (!play.classList.contains("on")) play.click();
    const tier = await find('[data-act="mapTier"][data-v="' + Math.floor(stage / 200) + '"]');
    if (!tier) return "unavailable";
    if (!tier.classList.contains("on")) tier.click();
    const world = await find('[data-act="mapWorld"][data-v="' + Math.floor(stage % 200 / 10) + '"]');
    if (!world) return "unavailable";
    if (!world.classList.contains("on")) world.click();
    const selector = '[data-act="goStage"][data-s="' + stage + '"]';
    const target = await find(selector);
    if (!target || busy()) return "unavailable";
    const check = snapshot();
    if (check?.nick !== nick || check.farm?.version !== expected || check.farm.current !== from || stage > check.farm.max) return "stale";
    if (stage !== from && !target.classList.contains("here")) target.click();
    if (!await find(selector + ".here")) return "unknown";
    const advance = await find('input[data-chg="auto"]');
    if (!advance) return "partial";
    if (advance.checked) advance.click();
    if (!$(selector + ".here") || $('input[data-chg="auto"]')?.checked !== false) return "partial";
    return "success";
  }
  ipcRenderer.on("hub:farm", async (_event, id, data) => {
    let result = "unknown";
    try { result = await goFarm(data); } catch { /* A tela mudou durante a troca. */ }
    if (result === "success" || result === "partial") publish();
    ipcRenderer.send("hub:farmed", id, result);
  });

  function visible(element) {
    return element?.checkVisibility({ opacityProperty: true, visibilityProperty: true }) &&
      element.getClientRects().length > 0;
  }

  // A sessão é restaurada pelo próprio jogo. Só avance pela tela inicial uma vez.
  let entryPending = true;
  function enterSavedSession() {
    if (!entryPending) return;
    if (visible($('[data-tab="jogar"]'))) {
      entryPending = false;
      return;
    }
    const enter = $('#title [data-ti="enter"]');
    if (!visible(enter) || enter.matches(':disabled, [aria-disabled="true"]') ||
        enter.closest("form, .ti-pop, [inert]") || visible($("#title .ti-pop"))) return;
    entryPending = false;
    enter.click();
  }

  function snapshot() {
    const onTitle = visible($("#title"));
    const nick = onTitle ? "" : text($("#acctChip:not([hidden]) .ac-n"));
    const power = text($("#pbPow"));
    const cards = onTitle ? [] : [...document.querySelectorAll("#partyBar .pcard:not(.empty)")].slice(0, 5);
    const live = !onTitle && Boolean((power && visible($("#pbPow"))) || cards.some(visible) ||
      (nick && text($("#wallet .gold")) && visible($("#wallet"))));
    if (live) entryPending = false;
    const save = savedGame(nick, cards.map(card => card.dataset.pid).filter(Boolean));
    if (!live && !save) return null;
    if (live) readFigures();
    const inventory = save && number(save.invCap) != null ? save.items.length + "/" + save.invCap : "";
    if (!live) {
      const boxes = save.chests && Object.values(save.chests);
      return {
        saved: true, nick: String(save.prof.nick).slice(0, 32), inventory, king: kingLevel(save),
        gold: fmt(save.gold), frag: fmt(save.frag), dia: fmt(save.dia),
        chests: boxes?.every(n => number(n) != null) ?
          boxes.reduce((total, n) => total + n, save.dchests?.length || 0) : null,
        party: savedParty(save), activity: savedCampaign(save),
      };
    }
    const tray = $("#hudTray");
    const boxes = tray && [...tray.querySelectorAll('[data-act="trayOpen"],[data-act="trayOpenD"]')].map(trayCount);
    const common = text($(".pt-egg.comum .pt-have u")) || trayCount(tray?.querySelector(".tr-egg"));
    const rare = text($(".pt-egg.raro .pt-have u"));
    const incubating = document.querySelectorAll(".pt-inc:not(.empty)").length;
    const eggs = common ?? (tray && $('.nv[data-tab="pets"]') ? 0 : null);
    const currentActivity = activity(save);
    return {
      nick, power, king: kingLevel(save), party: cards.map(hero), activity: currentActivity,
      farm: farmData(save, currentActivity),
      gold: text($("#wallet .gold")), dia: text($("#wallet .dia")), frag: text($("#wallet .frag")),
      inventory: text($('[data-act="invTab"][data-v="inv"] small')) || inventory,
      chests: boxes && !boxes.includes(null) ? boxes.reduce((sum, n) => sum + n, 0) : null,
      eggs: rare && eggs != null ? Number(eggs) + Number(rare) + incubating : eggs,
      eggHint: rare ? "Comuns " + eggs + " · Raros " + rare + " · Incubando " + incubating :
        "Ovos comuns da bandeja. Abra Pets para incluir os raros e as incubadoras.",
    };
  }

  // Só uma nova mensagem do jogo pode confirmar um resgate.
  function redemptionResult(message) {
    if (/^código aceito\b/i.test(message)) return "success";
    if (/já (usou|resgatou) (esse |este |o )?código|código já (usado|resgatado)/i.test(message)) return "used";
    if (/código inválido/i.test(message)) return "invalid";
    if (/código (já )?(venceu|expirou|expirado)/i.test(message)) return "expired";
    if (/código já foi usado por todo mundo/i.test(message)) return "exhausted";
    if (/muitos códigos errados/i.test(message)) return "blocked";
    if (/correio (liga|indisponível)/i.test(message)) return "unavailable";
  }

  function submitCode(button, toasts) {
    return new Promise(resolve => {
      const observer = new MutationObserver(changes => {
        for (const change of changes) {
          for (const node of change.addedNodes) {
            if (!node.matches?.(".toast")) continue;
            const result = redemptionResult(text(node));
            if (result) return finish(result);
          }
        }
      });
      const timeout = setTimeout(() => finish("unknown"), 10000);
      function finish(result) {
        observer.disconnect();
        clearTimeout(timeout);
        resolve(result);
      }
      observer.observe(toasts, { childList: true });
      button.click();
    });
  }

  let redeeming = false;
  async function redeem(code) {
    if (!/^[A-Z0-9]{4,24}$/.test(code)) return "invalid";
    const info = snapshot();
    if (!info || info.saved) return "offline";
    const mailbox = () => $("#modal:not(.hidden) #modalBox.m-post");
    const open = $("#postBtn"), toasts = $("#toasts");
    if (!toasts || !visible(open)) return "unavailable";
    if (visible($("#modal:not(.hidden)")) && !mailbox()) return "busy";
    const openedHere = !mailbox();
    if (openedHere) open.click();
    try {
      // O Correio pode recriar o formulário enquanto carrega.
      for (let i = 0; i < 40; i++) {
        if (visible($("#title"))) return "offline";
        const box = mailbox();
        const field = box?.querySelector("#postCodeIn");
        const button = box?.querySelector('[data-act="postCode"]');
        if (visible(field) && visible(button) && !button.disabled && !field.disabled) {
          if (field.value.trim()) return "busy";
          field.value = code;
          field.dispatchEvent(new Event("input", { bubbles: true }));
          return await submitCode(button, toasts);
        }
        await new Promise(resolve => setTimeout(resolve, 100));
      }
      return "unavailable";
    } finally {
      if (openedHere) mailbox()?.querySelector('[data-act="closeModal"]')?.click();
    }
  }
  ipcRenderer.on("hub:redeem", async (_event, id, code) => {
    if (redeeming) return ipcRenderer.send("hub:redeemed", id, "busy");
    redeeming = true;
    let result = "unknown";
    try { result = await redeem(code); } catch { /* O jogo pode ter trocado de tela. */ }
    finally { redeeming = false; }
    ipcRenderer.send("hub:redeemed", id, result);
  });

  let previous;
  function publish() {
    enterSavedSession();
    let info;
    try { info = snapshot(); } catch { info = null; }
    const key = JSON.stringify(info);
    if (key === previous) return;
    previous = key;
    ipcRenderer.send("hub:info", info);
  }
  window.addEventListener("DOMContentLoaded", () => {
    setTimeout(publish, 100);
    setInterval(publish, 2000);
  }, { once: true });
}
