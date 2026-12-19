// Consulta a interface e o save local no contexto isolado do Electron.
if (window.top === window && location.origin === "https://valoridle.com.br") {
  const { ipcRenderer, contextBridge } = require("electron");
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

  function automations(nick, key = null, enabled = null) {
    try {
      const result = contextBridge.executeInMainWorld({
        func: (name, option, value) => window.__valorHubCampaign?.(name, option, value),
        args: [nick, key, enabled],
      });
      if (typeof result?.team === "boolean" && typeof result.farm === "boolean") {
        return { team: result.team, farm: result.farm };
      }
    } catch { /* O jogo ainda está carregando. */ }
    return null;
  }

  ipcRenderer.on("hub:automation", (_event, id, { nick, key, enabled }) => {
    const live = !visible($("#title")) && text($("#acctChip:not([hidden]) .ac-n")) === nick;
    const result = live ? automations(nick, key, enabled) : null;
    ipcRenderer.send("hub:configured", id, result);
    publish();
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
      automations: automations(nick),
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
    if (!info || info.saved) automations(null);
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
