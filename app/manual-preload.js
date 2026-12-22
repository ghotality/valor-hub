// Executado somente na janela local. A página do jogo não tem acesso ao IPC.
const { ipcRenderer } = require("electron");

window.addEventListener("DOMContentLoaded", () => {
  const $ = selector => document.querySelector(selector);
  const theme = $("#theme");
  function applyTheme(dark) {
    document.body.classList.toggle("dark", dark);
    theme.title = dark ? "Ativar modo claro" : "Ativar modo escuro";
    theme.setAttribute("aria-label", theme.title);
  }
  try { applyTheme(localStorage.getItem("hub-theme") === "dark"); } catch { applyTheme(false); }
  theme.addEventListener("click", () => {
    const dark = !document.body.classList.contains("dark");
    applyTheme(dark);
    try { localStorage.setItem("hub-theme", dark ? "dark" : "light"); } catch { /* Armazenamento indisponível. */ }
  });
  const labels = {
    closed: "Página fechada", loading: "Carregando…", open: "Fora do jogo", error: "Falha ao carregar",
  };
  const stats = { power: "Poder", gold: "Ouro", dia: "Diamantes", frag: "Fragmentos",
    inventory: "Inventário", chests: "Baús", eggs: "Ovos" };
  // A taxa de XP muda com frequência. Preserve os nós de texto e os
  // atributos de todos os outros campos durante essas atualizações.
  function write(element, value, key = "textContent") {
    const next = String(value);
    if (element[key] !== next) element[key] = next;
  }
  function showInfo(entry, info) {
    const { row, slot } = entry;
    entry.flags = info?.automations;
    entry.nick = info?.nick;
    const name = row.querySelector("h2");
    write(name, info?.nick || "Conta #" + slot);
    write(name, name.textContent, "title");
    const state = row.dataset.state;
    write(row.querySelector("[role=status]"), !info ? labels[state] :
      "#" + slot + (info.saved ? " · Save local" : " · Em jogo"));
    const activity = info?.activity;
    if (row.hasAttribute("data-profile") !== !!info || entry.partyKey === undefined) {
      row.querySelector(".activity").hidden = !info;
      row.querySelector(".king").hidden = !info;
    }
    write(row.querySelector(".king span"), info?.king ?? "—");
    write(row.querySelector(".mode span"), activity?.mode || "Aguardando batalha");
    const stage = row.querySelector(".stage");
    write(stage, activity?.detail || "");
    write(stage, stage.textContent, "title");
    const xp = row.querySelector(".xp");
    const gold = row.querySelector(".gold-rate");
    write(xp.querySelector("b"), activity?.xpHour || "—");
    write(gold.querySelector("b"), activity?.goldHour || "—");
    const history = "Média histórica da fase salva, disponível a partir de 30 segundos de registro.";
    write(xp, activity?.measured ? "XP ganho no farm atual, incluindo o tempo entre lutas." :
      activity?.saved ? history : "Média de EXP/min da campanha × 60.", "title");
    write(gold, activity?.saved ? history : "Média de ouro de combate por segundo registrada pelo jogo × 3.600.", "title");
    for (const value of row.querySelectorAll("[data-stat]")) {
      const key = value.dataset.stat;
      const amount = info?.[key];
      write(value, amount == null || amount === "" ? "—" : amount);
      write(value.parentElement, key === "eggs" && info?.eggHint ? info.eggHint :
        stats[key] + " · " + value.textContent, "title");
    }
    const party = row.querySelector(".party");
    const key = info ? JSON.stringify(info.party || []) : "";
    if (!info) entry.icons = [];
    if (info?.icons) entry.icons = info.icons;
    if (!info?.icons && key === entry.partyKey) return;
    entry.partyKey = key;
    row.toggleAttribute("data-profile", !!info);
    party.replaceChildren();
    for (const [index, hero] of (info?.party || []).entries()) {
      const member = document.createElement("div");
      member.className = "member";
      member.dataset.rarity = hero.rarity ?? 0;
      if (entry.icons?.[index]) {
        const icon = document.createElement("img");
        icon.alt = "";
        icon.src = entry.icons[index];
        member.append(icon);
      }
      const title = document.createElement("strong");
      title.textContent = hero.name;
      const details = document.createElement("small");
      const power = document.createElement("span");
      power.className = "hero-power";
      power.title = "Poder de " + hero.name;
      power.setAttribute("aria-label", "Poder " + (hero.power ?? "indisponível"));
      power.innerHTML = '<svg aria-hidden="true"><use href="#power"/></svg>';
      power.append(hero.power ?? "—");
      details.append("Nv. " + (hero.lv ?? "—"), power);
      member.append(title, details);
      party.append(member);
    }
    if (!party.childElementCount && info) party.textContent = "Aguardando a equipe no jogo";
  }
  const rows = [1, 2, 3, 4].map(slot => {
    const name = "Conta " + slot;
    const tab = document.createElement("button");
    const row = $("#row").content.firstElementChild.cloneNode(true);
    tab.dataset.slot = row.dataset.slot = slot;
    tab.dataset.action = "focus";
    tab.append(document.createElement("i"), name);
    // Apenas os rótulos locais entram neste template. Todo texto do jogo usa textContent.
    row.querySelector("dl").innerHTML = Object.entries(stats).map(([key, title]) =>
      '<div><dt><svg><use href="#' + key + '"/></svg>' + title + '</dt><dd data-stat="' + key + '">—</dd></div>'
    ).join("");
    for (const button of row.querySelectorAll("button[title]")) {
      button.title += " " + name;
      button.setAttribute("aria-label", button.title);
    }
    $("#tabs").append(tab);
    $("#workspace").append(row);
    return { slot, tab, row };
  });

  let selection = "hub";
  const lite = $("#ultra-light");
  lite.append($("#pixel-switch").content.cloneNode(true));
  function setLite(enabled) {
    lite.setAttribute("aria-checked", enabled);
    $("#lite-description").textContent = enabled ? "Ativo · Campanha sem animações" : "Equipe e inimigos com barras de vida";
    ipcRenderer.send("hub:lite", enabled);
  }
  try { setLite(localStorage.getItem("hub-lite") === "on"); } catch { setLite(false); }
  lite.addEventListener("click", () => {
    const enabled = lite.getAttribute("aria-checked") !== "true";
    setLite(enabled);
    try { localStorage.setItem("hub-lite", enabled ? "on" : "off"); } catch { /* Apenas nesta sessão. */ }
  });
  const menu = $("#hub-menu"), updates = $("#updates"), auto = $("#auto-update");
  const updateAction = $("#update-action"), ready = $("#update-ready");
  let updateState;
  menu.addEventListener("toggle", () => {
    const label = menu.matches(":popover-open") ? "Fechar" : "Menu";
    $("#open-menu span").textContent = label;
    $("#open-menu").setAttribute("aria-label", label);
  });
  function showUpdates() {
    menu.hidePopover();
    updates.showModal();
  }
  $("#open-updates").addEventListener("click", showUpdates);
  ready.addEventListener("click", showUpdates);
  $("#updates-close").addEventListener("click", () => updates.close());
  const linkDialog = $("#discord-link"), linkAction = $("#link-action"), linkCode = $("#link-code");
  const hideNicks = $("#hide-nicks");
  hideNicks.append($("#pixel-switch").content.cloneNode(true));
  function setHiddenNames(hidden) {
    hideNicks.setAttribute("aria-checked", String(hidden));
    ipcRenderer.send("hub:discord-hide-nicks", hidden);
  }
  // Exibir os nicks publicamente exige uma escolha explícita neste HUB.
  try { setHiddenNames(localStorage.getItem("hub-discord-hide-nicks") !== "off"); }
  catch { setHiddenNames(true); }
  hideNicks.addEventListener("click", () => {
    const hidden = hideNicks.getAttribute("aria-checked") !== "true";
    setHiddenNames(hidden);
    try { localStorage.setItem("hub-discord-hide-nicks", hidden ? "on" : "off"); }
    catch { /* Na próxima inicialização, volte a ocultar. */ }
  });
  let linkTimer, linkRevision = 0;
  async function refreshLink(op = "status") {
    const revision = ++linkRevision;
    clearTimeout(linkTimer);
    if (op !== "status") linkAction.disabled = true;
    let state;
    try { state = await ipcRenderer.invoke("hub:discord", op); } catch { /* Falha local. */ }
    if (!linkDialog.open || revision !== linkRevision) return;
    const { linked, name, code, expires, online, phase } = state || {};
    const seconds = Math.max(0, Math.ceil((expires - Date.now()) / 1000));
    const valid = online && !linked && code && seconds > 0;
    const connecting = phase === "connecting";
    write($("#link-status"), linked ? "Vinculado a @" + name :
      online ? (valid ? "Use /conectar no Discord" : "Discord não vinculado") :
      connecting ? "Conectando…" : phase === "storage" ? "Não foi possível proteger o vínculo neste PC." :
      "Não foi possível acessar o serviço do HUB.");
    $("#link-help").hidden = Boolean(linked || valid);
    linkCode.hidden = !valid;
    write($("#link-code code"), valid ? code : "");
    write($("#link-code small"), valid ?
      "Não compartilhe o código. Expira em " + Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0") : "");
    linkAction.disabled = connecting;
    linkAction.dataset.op = !online ? "retry" : linked ? "unlink" : "issue";
    write(linkAction, !online ? "Tentar novamente" : linked ? "Desvincular Discord" :
      valid ? "Gerar outro código" : "Gerar código");
    if (online || connecting) linkTimer = setTimeout(() => refreshLink(), op === "issue" ? 200 : 1000);
  }
  $("#open-link").addEventListener("click", () => {
    menu.hidePopover();
    linkAction.disabled = true;
    $("#link-status").textContent = "Conectando…";
    linkDialog.showModal();
    void refreshLink();
  });
  linkAction.addEventListener("click", () => void refreshLink(linkAction.dataset.op));
  $("#link-close").addEventListener("click", () => linkDialog.close());
  linkDialog.addEventListener("close", () => {
    clearTimeout(linkTimer);
    ++linkRevision;
    linkCode.hidden = true;
    $("#link-code code").textContent = "";
    $("#link-status").textContent = "";
  });
  auto.addEventListener("change", () => ipcRenderer.send("hub:update", "auto", auto.checked));
  updateAction.addEventListener("click", event => {
    if (!updateState || updateAction.disabled) return;
    const { phase, version } = updateState;
    if (phase === "ready" && (!event.isTrusted || event.detail > 1 || !updates.open)) return;
    updateAction.disabled = true;
    ipcRenderer.send("hub:update", phase === "ready" ? "install" :
      phase === "available" ? "download" : "check", version);
  });
  ipcRenderer.on("hub:update-state", (_event, state) => {
    updateState = state;
    const { current, phase, version, percent } = state;
    const pending = phase === "ready";
    auto.checked = state.auto;
    auto.disabled = phase === "installing";
    ready.hidden = !pending;
    if (pending) ready.textContent = "v" + version + " pronta";
    $("#installed").textContent = "v" + current;
    $("#menu-version").textContent = pending ? "v" + version + " pronta para instalar" :
      "v" + current + " · Atualização automática " + (state.auto ? "ativada" : "desativada");
    const messages = {
      idle: "Verifique se há uma nova versão.",
      checking: "Procurando atualizações…",
      current: "Seu HUB está atualizado.",
      available: "A versão " + version + " está disponível.",
      development: "A versão " + version + " está disponível no ZIP para Windows.",
      downloading: "Baixando v" + version + " · " + percent + "%",
      ready: "A versão " + version + " está pronta para instalar.",
      installing: "Preparando a instalação…",
      error: "Não foi possível verificar ou baixar a atualização. Tente novamente.",
      installError: "Não foi possível instalar. Verifique o espaço e a permissão de escrita na pasta do HUB.",
    };
    $("#update-message").textContent = state.settingError ?
      "Não foi possível salvar a preferência." : messages[phase];
    $("#download-progress").hidden = phase !== "downloading";
    $("#download-progress").value = percent || 0;
    updateAction.disabled = ["installing", "downloading", "checking"].includes(phase);
    updateAction.querySelector("span").textContent = ({
      ready: "Reiniciar e atualizar", installing: "Preparando…", checking: "Verificando…",
      available: "Baixar atualização", downloading: "Baixando…",
    })[phase] || "Verificar atualizações";
  });
  const automations = $("#automations");
  const options = [...automations.querySelectorAll("[data-option]")];
  const chestDescription = $("#chests-desc");
  const chestHelp = chestDescription.textContent;
  const hint = automations.querySelector("[role=alert]");
  const openSale = $("#open-sale"), editor = $("#sale-editor");
  const rarityLabels = new Map([
    ["comum", "Comum"], ["incomum", "Incomum"], ["raro", "Raro"],
    ["epico", "Épico"], ["lendario", "Lendário"], ["mitico", "Mítico"],
    ["supremo", "Supremo"], ["celestial", "Celestial"], ["divino", "Divino"],
  ]);
  let editingNick = null;
  let selected = rows[0];
  for (const entry of rows) {
    const tab = document.createElement("button");
    tab.dataset.slot = entry.slot;
    const avatar = document.createElement("i");
    avatar.className = "hero";
    tab.append(avatar, "Conta #" + entry.slot);
    tab.addEventListener("click", () => {
      selected = entry;
      renderOptions();
    });
    automations.querySelector(".accounts").append(tab);
    entry.optionTab = tab;
  }
  function editSale(open) {
    editingNick = open ? selected.nick : null;
    editor.hidden = !open;
    for (const button of options) button.hidden = open;
    for (const entry of rows) entry.optionTab.disabled = open;
    $("#automation-title").textContent = open ? "Venda automática" : "Automações";
    if (!open) return;
    for (const group of editor.querySelectorAll(".rarities")) {
      const saved = selected.flags.sale[group.dataset.kind];
      group.replaceChildren();
      for (const key of selected.flags.rarities) {
        const label = rarityLabels.get(key);
        if (!label) continue;
        const choice = document.createElement("button");
        choice.dataset.rarity = key;
        choice.textContent = label;
        choice.setAttribute("aria-pressed", saved.includes(key));
        choice.addEventListener("click", () => choice.setAttribute("aria-pressed", choice.ariaPressed !== "true"));
        group.append(choice);
      }
    }
  }
  const reserves = $("#reserves"), reserveList = $("#reserve-list");
  let lastReport, lastProfile;
  function renderReserves(report) {
    reserves.hidden = !report || !!editingNick;
    const profile = JSON.stringify([selected.slot, selected.nick]);
    if (lastProfile !== profile || !report) {
      reserves.open = false;
      lastProfile = profile;
      lastReport = null;
      reserveList.replaceChildren();
    }
    if (!report) return;
    const key = JSON.stringify(report);
    if (lastReport === key) return;
    lastReport = key;
    write($("#reserve-count"), report.rows.length + "/" + report.total);
    const list = report.rows.map(row => {
      const p = document.createElement("p"), title = document.createElement("strong");
      const detail = document.createElement("small");
      title.textContent = row.hero + " (Nv. " + row.from + ") × " + row.holder + " (Nv. " + row.current + ")";
      const result = row.level == null ? "Sem vantagem até o Nv. " + row.limit :
        row.level === row.from ? "Já supera o titular" : "Supera no Nv. " + row.level + " (estimativa)";
      detail.textContent = result + " · Ambos no Nv. " + row.ref + (row.sameLevel ? " — reserva superior" : " — sem vantagem");
      p.append(title, detail);
      return p;
    });
    if (report.rows.length < report.total) list.push("Simulando em segundo plano…");
    reserveList.replaceChildren(...list);
  }
  function renderOptions() {
    const { vip, sale, rarities } = selected.flags || {};
    const available = vip && rarities?.length && rarities.every(k => rarityLabels.has(k));
    if (editingNick && (!available || selected.nick !== editingNick)) editSale(false);
    renderReserves(selected.flags?.reserves);
    openSale.hidden = !available || !!editingNick;
    openSale.disabled = !!selected.pending;
    if (available) {
      const count = sale.items.length + sale.heroes.length;
      write($("#sale-status"), count ? count === 1 ? "1 seleção" : count + " seleções" : "Desligada");
    }
    if (editingNick) {
      for (const button of editor.querySelectorAll("button")) button.disabled = !!selected.pending;
    }
    for (const entry of rows) entry.optionTab.setAttribute("aria-pressed", entry === selected);
    write(chestDescription, selected.flags && !selected.flags.vip
      ? "Requer VIP ativo nesta conta para abrir todos os baús comuns e de masmorra de uma vez." : chestHelp);
    for (const button of options) {
      const locked = button.dataset.option === "chests" && !selected.flags?.vip;
      button.disabled = !selected.flags || !!selected.pending || locked;
      button.setAttribute("aria-checked", selected.flags?.[button.dataset.option] === true);
    }
    hint.textContent = selected.flags ? "" : selected.row.hasAttribute("data-connected")
      ? "Aguardando os dados da campanha nesta conta." : "Entre no jogo com esta conta para ativar as automações.";
  }
  async function configure(key, value) {
    const entry = selected, nick = entry.nick;
    if (!automations.open || !entry.flags || entry.pending) return;
    entry.pending = true;
    renderOptions();
    const result = await ipcRenderer.invoke("hub:automation", entry.slot, nick, key, value).catch(() => null);
    entry.pending = false;
    if (!entry.flags || entry.nick !== nick) return renderOptions();
    const ok = key === "sale" ? JSON.stringify(result?.sale) === JSON.stringify(value) : result?.[key] === value;
    if (ok) entry.flags = result;
    if (ok && key === "sale" && selected === entry) editSale(false);
    renderOptions();
    if (selected === entry && !ok) hint.textContent = "Não foi possível alterar a opção. Tente novamente.";
    if (ok && key === "sale" && selected === entry) openSale.focus();
  }
  for (const button of options) {
    button.append($("#pixel-switch").content.cloneNode(true));
    button.addEventListener("click", event => {
      if (!event.isTrusted || button.disabled || !selected.flags) return;
      const key = button.dataset.option;
      void configure(key, !selected.flags[key]);
    });
  }
  openSale.addEventListener("click", () => {
    if (!selected.flags?.vip || selected.pending) return;
    editSale(true);
    renderOptions();
    editor.querySelector("button").focus();
  });
  $("#cancel-sale").addEventListener("click", () => {
    editSale(false);
    renderOptions();
    openSale.focus();
  });
  $("#clear-sale").addEventListener("click", () => {
    for (const choice of editor.querySelectorAll("[data-rarity]")) choice.setAttribute("aria-pressed", "false");
  });
  $("#save-sale").addEventListener("click", event => {
    if (!event.isTrusted || !editingNick || selected.nick !== editingNick || !selected.flags?.vip) return;
    const marked = kind => [...editor.querySelectorAll('[data-kind="' + kind + '"] [aria-pressed=true]')]
      .map(choice => choice.dataset.rarity);
    void configure("sale", { items: marked("items"), heroes: marked("heroes") });
  });
  $("#open-automations").addEventListener("click", () => {
    menu.hidePopover();
    editSale(false);
    renderOptions();
    automations.showModal();
  });
  automations.querySelector(".close").addEventListener("click", () => automations.close());

  const dialog = $("#redeem"), input = $("#code"), submit = $("#redeem-all");
  const replies = {
    success: "Aceito · Confira o Correio", used: "Já resgatado", invalid: "Código inválido",
    expired: "Código expirado", exhausted: "Limite atingido", blocked: "Aguarde para tentar de novo",
    busy: "Feche a janela no jogo", offline: "Fora do jogo", unavailable: "Correio indisponível",
    unknown: "Sem confirmação · Veja o Correio",
  };
  let redeeming = false, completed = false;
  const codeValue = () => input.value.trim().toUpperCase();
  function setResult(output, message, kind) {
    output.textContent = message;
    output.dataset.result = kind;
  }
  function validateCode() {
    if (redeeming || !dialog.open) return;
    const online = rows.some(({ row }) => row.hasAttribute("data-connected"));
    const value = input.value.trim();
    const invalid = /[^a-zA-Z0-9]/.test(value) || value.length > 24;
    submit.disabled = completed || invalid || value.length < 4 || !online;
    $("#code-error").textContent = !online ? "Entre em uma conta para resgatar." :
      invalid ? "Digite um único código com 4 a 24 letras ou números." : "";
  }
  function prepareRedemption() {
    if (redeeming || completed || !dialog.open) return;
    validateCode();
    const list = $("#code-results");
    list.replaceChildren();
    for (const entry of rows) {
      const li = document.createElement("li");
      li.dataset.slot = entry.slot;
      li.innerHTML = '<i class="hero" aria-hidden="true"></i><b></b><div><span></span></div>';
      li.querySelector("b").textContent = entry.row.querySelector("h2").textContent;
      const online = entry.row.hasAttribute("data-connected");
      setResult(li.querySelector("span"), online ? "Em jogo" : "Fora do jogo", online ? "ready" : "");
      list.append(li);
    }
  }
  $("#codes").addEventListener("click", () => {
    menu.hidePopover();
    input.value = "";
    completed = false;
    dialog.showModal();
    prepareRedemption();
  });
  $("#dismiss").addEventListener("click", () => dialog.close());
  dialog.addEventListener("cancel", event => { if (redeeming) event.preventDefault(); });
  input.addEventListener("input", () => {
    if (!completed) return validateCode();
    completed = false;
    prepareRedemption();
  });
  // Um campo de linha única descartaria as quebras e juntaria códigos diferentes.
  input.addEventListener("paste", event => {
    if (/[\r\n]/.test(event.clipboardData.getData("text").trim())) {
      event.preventDefault();
      input.value = "";
      completed = false;
      prepareRedemption();
      $("#code-error").textContent = "Cole apenas um código por vez.";
      submit.disabled = true;
    }
  });
  $("#redeem-form").addEventListener("submit", async event => {
    event.preventDefault();
    if (redeeming || completed || !dialog.open || submit.disabled) return;
    const code = codeValue();
    if (!/^[A-Z0-9]{4,24}$/.test(code)) return;
    const outputs = [...dialog.querySelectorAll('[data-result="ready"]')];
    redeeming = input.disabled = submit.disabled = $("#dismiss").disabled = true;
    submit.textContent = "Resgatando…";
    try {
      await Promise.all(outputs.map(async output => {
        const slot = Number(output.closest("li").dataset.slot);
        setResult(output, "Resgatando…", "pending");
        const result = await ipcRenderer.invoke("hub:redeem", slot, code).catch(() => "unknown");
        const message = Object.hasOwn(replies, result) ? replies[result] : replies.unknown;
        setResult(output, message, result === "success" ? "success" : result === "used" ? "used" : "warning");
      }));
    } finally {
      redeeming = input.disabled = $("#dismiss").disabled = false;
      completed = true;
      submit.textContent = "Resgatar";
      input.focus();
      input.select();
    }
  });
  document.addEventListener("click", event => {
    const button = event.target.closest("button[data-action]") || event.target.closest("section")?.querySelector(".primary");
    if (!button || button.hidden) return;
    const slot = button.closest("[data-slot]")?.dataset.slot ?? selection;
    ipcRenderer.send("hub:action", button.dataset.action, Number(slot));
  });
  ipcRenderer.on("hub:info", (_event, slot, info) => {
    const entry = rows[slot - 1];
    if (entry.row.dataset.state === "open") showInfo(entry, info);
    if (automations.open) renderOptions();
    if (dialog.open && !redeeming && !completed) {
      const label = dialog.querySelector('[data-slot="' + slot + '"] b');
      if (label) label.textContent = entry.row.querySelector("h2").textContent;
    }
  });
  ipcRenderer.on("hub:state", (_event, data) => {
    selection = data.selection;
    if (selection !== "hub") menu.hidePopover();
    const count = data.connected.length;
    document.body.dataset.mode = selection === "hub" ? "hub" : "focus";
    $("#hub").setAttribute("aria-pressed", selection === "hub");
    $("#count").textContent = count + " / 4";
    $("#count").title = count === 1 ? "1 conta em jogo" : count + " contas em jogo";
    for (const entry of rows) {
      const { slot, tab, row } = entry;
      const state = data.states[slot - 1];
      const closed = state === "closed";
      const inGame = data.connected.includes(slot);
      const changed = row.dataset.state !== state;
      tab.dataset.state = row.dataset.state = state;
      tab.toggleAttribute("data-connected", inGame);
      row.toggleAttribute("data-connected", inGame);
      tab.setAttribute("aria-pressed", selection === slot);
      tab.title = "Conta " + slot + " · " + (inGame ? "Em jogo" : labels[state]);
      row.hidden = selection !== "hub" && selection !== slot;
      if (changed) showInfo(entry, null);
      for (const button of row.querySelectorAll("button[title]")) button.hidden = closed;
      const action = row.querySelector(".primary");
      action.dataset.action = closed ? "reopen" : state === "error" ? "reload" : "focus";
      action.querySelector("b").textContent = closed ? "Reabrir conta" :
        state === "error" ? "Tentar novamente" : state === "open" && !inGame ? "Entrar" : "Ver conta";
      action.setAttribute("aria-label", action.textContent + " " + slot);
      action.hidden = selection === slot && state !== "error";
    }
    if (automations.open) renderOptions();
    prepareRedemption();
  });
});
