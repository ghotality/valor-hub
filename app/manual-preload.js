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
  function showInfo(entry, info) {
    const { row, slot } = entry;
    entry.report = info?.farm;
    const name = row.querySelector("h2");
    name.textContent = info?.nick || "Conta #" + slot;
    name.title = name.textContent;
    const state = row.dataset.state;
    row.querySelector("[role=status]").textContent = !info ? labels[state] :
      "#" + slot + (info.saved ? " · Save local" : " · Em jogo");
    const activity = info?.activity;
    row.querySelector(".activity").hidden = !info;
    row.querySelector(".king").hidden = !info;
    row.querySelector(".king span").textContent = info?.king ?? "—";
    row.querySelector(".mode span").textContent = activity?.mode || "Aguardando batalha";
    const stage = row.querySelector(".stage");
    stage.title = stage.textContent = activity?.detail || "";
    const xp = row.querySelector(".xp");
    const gold = row.querySelector(".gold-rate");
    xp.querySelector("b").textContent = activity?.xpHour || "—";
    gold.querySelector("b").textContent = activity?.goldHour || "—";
    const history = "Média histórica da fase salva, disponível a partir de 30 segundos de registro.";
    xp.title = activity?.saved ? history : "Média de EXP/min da campanha × 60.";
    gold.title = activity?.saved ? history : "Média de ouro de combate por segundo registrada pelo jogo × 3.600.";
    for (const value of row.querySelectorAll("[data-stat]")) {
      const key = value.dataset.stat;
      const amount = info?.[key];
      value.textContent = amount == null || amount === "" ? "—" : amount;
      value.parentElement.title = key === "eggs" && info?.eggHint ? info.eggHint :
        stats[key] + " · " + value.textContent;
    }
    const party = row.querySelector(".party");
    const key = info ? JSON.stringify(info.party || []) : "";
    if (key === entry.partyKey) return;
    entry.partyKey = key;
    row.toggleAttribute("data-profile", !!info);
    party.replaceChildren();
    for (const hero of info?.party || []) {
      const member = document.createElement("div");
      member.className = "member";
      member.dataset.rarity = hero.rarity ?? 0;
      if (hero.icon) {
        const icon = document.createElement("img");
        icon.alt = "";
        icon.src = hero.icon;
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
  const farm = $("#farm"), go = $("#farm-go"), status = $("#farm-status");
  const metrics = ["XP", "Ouro", "Baús"];
  const format = value => value == null ? "—" : value.toLocaleString("pt-BR", { maximumFractionDigits: 1 });
  const unit = (index, value) => format(value) + [" XP", " de ouro", " baús"][index];
  let selected = 0, metric = 0, changing = false;
  function pick(parent, markup, onClick) {
    const button = document.createElement("button");
    button.innerHTML = markup;
    button.addEventListener("click", () => {
      if (changing) return;
      status.textContent = "";
      onClick();
      renderFarm();
    });
    $(parent).append(button);
    return button;
  }
  const accounts = rows.map(({ slot }, i) => {
    const button = pick("#farm-accounts", '<i class="hero"></i><span></span>', () => { selected = i; });
    button.dataset.slot = slot;
    return button;
  });
  const choices = metrics.map((label, i) => {
    const icon = ["farm-xp", "gold", "chests"][i];
    const content = '<svg aria-hidden="true"><use href="#' + icon + '"/></svg>' + label;
    const row = $("#farm tbody").insertRow();
    row.insertCell().innerHTML = "<b>" + content + "</b>";
    for (let j = 0; j < 3; j++) row.insertCell();
    return pick("#farm-choices", content, () => { metric = i; });
  });
  function renderFarm() {
    accounts.forEach((button, i) => {
      const entry = rows[i];
      const nick = entry.row.querySelector("h2").textContent;
      button.title = "#" + entry.slot + " · " + nick;
      button.querySelector("span").textContent = nick;
      button.classList.toggle("offline", !entry.row.hasAttribute("data-connected"));
      button.setAttribute("aria-pressed", i === selected);
      button.disabled = changing;
    });
    choices.forEach((button, i) => {
      button.setAttribute("aria-pressed", i === metric);
      button.disabled = changing;
    });
    const { row, report } = rows[selected];
    const top = report?.best?.[metric];
    const progress = $("#farm-progress");
    const simulating = Number.isInteger(report?.done);
    progress.hidden = !simulating;
    if (simulating) {
      progress.max = report.total;
      progress.value = report.done;
    }
    $("#farm-refresh").disabled = changing || simulating || !report;
    $("#farm-result").hidden = !top;
    $("#farm-empty").hidden = Boolean(top);
    if (!top) {
      go.disabled = true;
      $("#farm-empty").textContent = !row.hasAttribute("data-connected") ? "Entre no jogo com esta conta para simular." :
        !report ? "Abra a campanha e aguarde os dados da equipe." :
        report.failed ? "Simulação indisponível. Confira a campanha e clique em Recalcular." :
        report.stale ? "A equipe, os bônus ou as fases mudaram. Clique em Recalcular." :
        report.pending ? "Aguardando a simulação desta conta…" :
        simulating ? (report.confirming ? "Conferindo as melhores fases…" :
          "Simulando " + report.done + " de " + report.total + " fases com sua equipe…") :
        metric === 2 ? "Nenhum baú previsto nas fases vencidas pela equipe." :
        "Nenhuma fase vencida com ganho desse recurso.";
      return;
    }
    const { base, auto } = report;
    const here = top.id === base.id;
    const other = here ? report.alternatives[metric] : null;
    const reference = other || base;
    const a = reference.values[metric], b = top.values[metric];
    const change = b - a;
    const label = metrics[metric];
    $(".farm-place").dataset.tone = (top.world + 1) % 4;
    $("#farm-badge").textContent = "Melhor para " + label + " · Simulação";
    $("#farm-world").textContent = top.name;
    $("#farm-stage").textContent = "Mundo " + top.world + " · Fase " + top.phase + "/10 · " + top.difficulty;
    $("#farm-rate").textContent = !here && a > 0 && change > 0
      ? "↗  +" + format(change * 100 / a) + "% de " + label + " por hora"
      : unit(metric, b) + " por hora";
    go.disabled = changing || (here && !auto);
    go.querySelector("span").textContent = changing ? "Mudando de fase…" :
      here && !auto ? "Farmando em " + top.code :
      (here ? "Manter na fase " : "Farmar na fase ") + top.code;
    $("#farm-current").textContent = (other ? "2ª melhor · " : "Atual · ") + reference.code;
    $("#farm-suggested").textContent = (here ? "Atual · " : "Sugerida · ") + top.code;
    $("#farm-current").title = reference.difficulty;
    $("#farm-suggested").title = top.difficulty;
    $("#farm-source").textContent = report.count + (report.count === 1 ? " fase simulada" : " fases simuladas");
    const losses = [];
    metrics.forEach((_, i) => {
      const line = $("#farm tbody").rows[i];
      const x = reference.values[i], y = top.values[i];
      const diff = x == null || y == null ? null : y - x;
      line.classList.toggle("chosen", i === metric);
      line.cells[1].textContent = format(x);
      line.cells[2].textContent = format(y);
      line.cells[3].className = diff > 0 ? "plus" : diff < 0 ? "minus" : "";
      line.cells[3].textContent = (diff > 0 ? "+" : "") + format(diff);
      if (diff < 0) losses.push(unit(i, -diff));
    });
    $("#farm-summary").textContent = here ? "A fase atual é a recomendada para " + label + "." :
      change > 0 ? "Na fase " + top.code + ", a previsão é de mais " + unit(metric, change) + " por hora." :
      "A fase " + top.code + " oferece uma chance maior de vitória.";
    const confidence = top.wins + "/" + top.runs + " vitórias · " + format(top.seconds) + " s por luta";
    $("#farm-trade").textContent = confidence + (losses.length && !here
      ? " · Menos " + losses.join(" e ") + " por hora." : ".");
    $("#farm-note").textContent = report.preview ? "Prévia · A troca é simulada e não altera o jogo." :
      auto ? "Ao farmar, o HUB desmarca “Avançar sozinho” nesta conta." :
      "Estimativa para a equipe atual, sem recompensas de primeira vitória.";
    $("#farm-source").title = "Todas as fases liberadas · Prioridade para 80% ou mais de vitórias. " +
      "O cálculo inclui derrotas e respeita os intervalos dos baús.";
  }
  ipcRenderer.on("hub:farm-report", (_event, slot, report) => {
    rows[slot - 1].report = report;
    if (farm.open && selected === slot - 1 && !changing) renderFarm();
  });
  $("#farm-refresh").addEventListener("click", () => {
    status.textContent = "";
    ipcRenderer.send("hub:simulate", selected + 1, true);
  });
  farm.addEventListener("close", () => ipcRenderer.send("hub:stop-simulation"));
  $("#open-farm").addEventListener("click", () => {
    menu.hidePopover();
    selected = Math.max(0, rows.findIndex(entry => entry.report));
    metric = 0;
    status.textContent = "";
    renderFarm();
    farm.showModal();
    ipcRenderer.send("hub:simulate", selected + 1, false);
  });
  $("#farm-close").addEventListener("click", () => farm.close());
  farm.addEventListener("cancel", event => { if (changing) event.preventDefault(); });
  go.addEventListener("click", async event => {
    const { report, slot, row } = rows[selected];
    const top = report?.best?.[metric];
    if (!event.isTrusted || !farm.open || changing || !top || go.disabled) return;
    const messages = {
      success: "Farm confirmado na fase " + top.code + ".",
      preview: "Simulação concluída na fase " + top.code + ".",
      busy: "Feche a janela aberta no jogo ou aguarde a batalha terminar.",
      stale: "A campanha mudou. Confira a nova recomendação.",
      partial: "Confira a fase e desmarque “Avançar sozinho” no mapa.",
      offline: "Esta conta saiu do jogo.",
      unavailable: "Não foi possível acessar a fase. Confira o mapa desta conta.",
    };
    changing = true;
    $("#farm-close").disabled = true;
    status.textContent = "";
    renderFarm();
    const result = await ipcRenderer.invoke("hub:farm", slot, metric, top.id,
      row.querySelector("h2").textContent, report.base.id).catch(() => "unknown");
    changing = false;
    $("#farm-close").disabled = false;
    status.textContent = messages[result] || "O jogo não confirmou a troca. Confira a conta.";
    renderFarm();
  });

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
    if (farm.open && !changing) renderFarm();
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
    if (farm.open && !changing) renderFarm();
    prepareRedemption();
  });
});
