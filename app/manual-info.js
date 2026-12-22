// Consulta a interface e o save local no contexto isolado do Electron.
if (window.top === window && location.origin === "https://valoridle.com.br") {
  const { ipcRenderer, contextBridge, webFrame } = require("electron");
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
  const heroNames = new Map([...artKeys].map(([name, id]) => [id, name]));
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
        // Uma substring pode manter o script inteiro em memória. Guarde só
        // os bytes do retrato, sem a referência ao catálogo original.
        if (src) figures.set(entries[i], new TextDecoder().decode(new TextEncoder().encode(src[1])));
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

  function automations(nick, key = null, value = null) {
    try {
      const result = contextBridge.executeInMainWorld({
        func: (name, option, value, delay, lane, report) => window.__valorHubCampaign?.(name, option, value, delay, lane, report),
        args: [nick, key, value, teamDelay, accountSlot, panelActive],
      });
      if (typeof result?.team === "boolean" && typeof result.farm === "boolean") {
        const vip = result.vip === true;
        const keys = list => Array.isArray(list) ? list.slice(0, 9).filter(k =>
          typeof k === "string" && /^[a-z]{3,12}$/.test(k)) : [];
        const rarities = vip ? keys(result.rarities) : [];
        const sale = { items: keys(result.sale?.items), heroes: keys(result.sale?.heroes) };
        const measuredXp = Number.isFinite(result.measuredXp) && result.measuredXp > 0 ? result.measuredXp : null;
        const settings = { team: result.team, farm: result.farm, vip, chests: vip && result.chests === true, rarities, sale, measuredXp };
        const report = result.reserves;
        if (result.team && number(report?.total) && Array.isArray(report.rows)) {
          const name = id => heroNames.get(id) || String(id).slice(0, 24);
          const rows = report.rows.slice(0, 250).filter(row => row &&
            [row.current, row.from, row.ref, row.limit].every(n => number(n)) &&
            (row.level === null || number(row.level))).map(row => ({
            hero: name(row.hero), holder: name(row.holder), current: row.current, from: row.from,
            ref: row.ref, sameLevel: row.sameLevel === true, level: row.level, limit: row.limit,
          }));
          settings.reserves = { total: Math.min(250, report.total), rows };
        }
        return settings;
      }
    } catch { /* O jogo ainda está carregando. */ }
    return null;
  }

  ipcRenderer.on("hub:automation", (_event, id, { nick, key, value }) => {
    const live = !visible($("#title")) && text($("#acctChip:not([hidden]) .ac-n")) === nick;
    const result = live ? automations(nick, key, value) : null;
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
    const settings = automations(nick);
    if (currentActivity?.mode === "Campanha" && settings?.measuredXp) {
      currentActivity.xpHour = hourly(settings.measuredXp);
      currentActivity.measured = true;
    }
    return {
      nick, power, king: kingLevel(save), party: cards.map(hero), activity: currentActivity,
      automations: settings,
      gold: text($("#wallet .gold")), dia: text($("#wallet .dia")), frag: text($("#wallet .frag")),
      inventory: text($('[data-act="invTab"][data-v="inv"] small')) || inventory,
      chests: boxes && !boxes.includes(null) ? boxes.reduce((sum, n) => sum + n, 0) : null,
      eggs: rare && eggs != null ? Number(eggs) + Number(rare) + incubating : eggs,
      eggHint: rare ? "Comuns " + eggs + " · Raros " + rare + " · Incubando " + incubating :
        "Ovos comuns da bandeja. Abra Pets para incluir os raros e as incubadoras.",
    };
  }

  // O painel pode estar congelado no modo ultra leve. Leia o jogo só no
  // pedido de /contas, sem mudar a aba, o cache do HUB ou a frequência do poll.
  ipcRenderer.on("hub:discord-read", (_event, id) => {
    let report = null;
    try {
      const current = snapshot();
      if (current && !current.saved && current.nick) {
        const { nick, king, power, party, activity, gold, dia, frag, inventory, chests } = current;
        report = { nick, king, power, party, activity, gold, dia, frag, inventory, chests };
      }
    } catch { /* Uma transição no jogo pode deixar a conta indisponível. */ }
    ipcRenderer.send("hub:discord-result", id, report);
  });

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

  let previous, timer, mode = "normal", panelActive = true, tabVisible = true, displayReady = false, teamDelay = 0;
  let accountSlot = 0;
  let nextMemoryCheck = 0, lastTrim = -Infinity, lowWater = Infinity, trimDelay = 0;
  // O cache de imagens da página é local ao renderizador. Não mexa no
  // armazenamento do perfil, nos cookies ou no cache de rede da sessão.
  async function trimIdlePage() {
    const now = performance.now();
    if (mode === "normal" || now < nextMemoryCheck || !displayReady || !previous?.nick ||
        previous.saved || redeeming || visible($("#title")) || visible($("#modal:not(.hidden)"))) return;
    if (!nextMemoryCheck) {
      // Comece a contar após o login, não durante a tela de carregamento.
      nextMemoryCheck = now + trimDelay;
      return;
    }
    nextMemoryCheck = now + 30000;
    const first = lastTrim === -Infinity;
    if (!first && mode !== "background") return;
    try {
      const { private: kib } = await process.getProcessMemoryInfo();
      if (mode === "normal" || (!first && mode !== "background") || redeeming || !previous?.nick) return;
      lowWater = Math.min(lowWater, kib);
      // Após liberar a cena, só repita se a aba oculta voltou a crescer
      // e passou de 320 MiB. Não limpe o cache em cada troca de aba.
      if (!first && (now - lastTrim < 90000 || kib < 320 * 1024 || kib < lowWater + 64 * 1024)) return;
      webFrame.clearCache();
      lastTrim = now;
      lowWater = Infinity;
    } catch { /* A página pode ter sido fechada durante a leitura. */ }
  }
  let icons = [];
  function syncDisplay() {
    try {
      displayReady = contextBridge.executeInMainWorld({
        func: (value, active, shown) => window.__valorHubDisplay?.(value, active, shown) === true,
        args: [mode, panelActive, tabVisible],
      });
    } catch { displayReady = false; }
  }
  ipcRenderer.on("hub:display", (_event, next, active, slot, shown = next !== "background") => {
    accountSlot = slot;
    if (mode === "normal" && next !== "normal") nextMemoryCheck = 0;
    trimDelay = 8000 + (slot - 1) * 1400;
    mode = next;
    panelActive = active;
    tabVisible = shown;
    teamDelay = mode === "normal" ? 0 : 1000 + (slot - 1) * 3000;
    syncDisplay();
    clearTimeout(timer);
    // Desencontre as consultas das quatro contas, inclusive ao restaurar o HUB.
    timer = setTimeout(poll, mode === "normal" ? 100 : 60 + (slot - 1) * 160);
  });

  function publish() {
    enterSavedSession();
    if (!displayReady && (mode !== "normal" || !tabVisible)) syncDisplay();
    // Mantenha a identificação da conta e das automações mesmo com o painel oculto.
    // Não desserialize o save nem reconstrua os cartões até a volta ao HUB.
    if (!panelActive && previous && !visible($("#title"))) {
      const nick = text($("#acctChip:not([hidden]) .ac-n"));
      if (nick && nick === previous.nick && !previous.saved) {
        automations(nick);
        return;
      }
    }
    let info;
    try { info = snapshot(); } catch { info = null; }
    if (!info || info.saved) automations(null);
    // Os retratos em base64 só atravessam o IPC quando mudam.
    const nextIcons = (info?.party || []).map(hero => {
      const icon = hero.icon || "";
      delete hero.icon;
      return icon;
    });
    const key = JSON.stringify(info);
    const changed = nextIcons.length !== icons.length || nextIcons.some((icon, i) => icon !== icons[i]);
    if (!changed && key === previous?.key) return;
    previous = { key, nick: info?.nick, saved: info?.saved };
    icons = nextIcons;
    if (info && changed) info.icons = icons;
    ipcRenderer.send("hub:info", info);
  }
  function poll() {
    timer = setTimeout(poll, panelActive && mode !== "normal" ? 4000 : 2000);
    publish();
    void trimIdlePage();
  }
  window.addEventListener("DOMContentLoaded", () => {
    clearTimeout(timer);
    timer = setTimeout(poll, 100);
  }, { once: true });
}
