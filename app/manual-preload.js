// Executado somente na janela local. A página do jogo não tem acesso ao IPC.
const { ipcRenderer } = require("electron");

window.addEventListener("DOMContentLoaded", () => {
  const $ = selector => document.querySelector(selector);
  const labels = {
    closed: "Página fechada", loading: "Carregando…", open: "Fora do jogo", error: "Falha ao carregar",
  };
  const stats = { power: "Poder", gold: "Ouro", dia: "Diamantes", frag: "Fragmentos",
    inventory: "Inventário", chests: "Baús", eggs: "Ovos" };
  function showInfo({ row, slot }, info) {
    const name = row.querySelector("h2");
    name.textContent = info?.nick || "Conta #" + slot;
    name.title = name.textContent;
    const state = row.dataset.state;
    row.querySelector("[role=status]").textContent = !info ? labels[state] :
      "#" + slot + (info.saved ? " · Save local" : " · Em jogo");
    const activity = info?.activity;
    row.querySelector(".activity").hidden = !info;
    row.querySelector(".king span").textContent = info?.king ?? "—";
    row.querySelector(".mode").textContent = activity?.mode || "Aguardando batalha";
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
  document.addEventListener("click", event => {
    const button = event.target.closest("button[data-action]") || event.target.closest("section")?.querySelector(".primary");
    if (!button || button.hidden) return;
    const slot = button.closest("[data-slot]")?.dataset.slot ?? selection;
    ipcRenderer.send("hub:action", button.dataset.action, Number(slot));
  });
  ipcRenderer.on("hub:info", (_event, slot, info) => {
    const entry = rows[slot - 1];
    if (entry.row.dataset.state === "open") showInfo(entry, info);
  });
  ipcRenderer.on("hub:state", (_event, data) => {
    selection = data.selection;
    const count = data.connected.length;
    document.body.dataset.mode = selection === "hub" ? "hub" : "focus";
    $("#hub").setAttribute("aria-pressed", selection === "hub");
    $("#count").textContent = count + " / 4";
    $("#count").title = count === 1 ? "1 conta em jogo" : count + " contas em jogo";
    for (const { slot, tab, row } of rows) {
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
      if (changed) showInfo({ row, slot }, null);
      for (const button of row.querySelectorAll("button[title]")) button.hidden = closed;
      const action = row.querySelector(".primary");
      action.dataset.action = closed ? "reopen" : state === "error" ? "reload" : "focus";
      action.querySelector("b").textContent = closed ? "Reabrir conta" :
        state === "error" ? "Tentar novamente" : state === "open" && !inGame ? "Entrar" : "Ver conta";
      action.setAttribute("aria-label", action.textContent + " " + slot);
      action.hidden = selection === slot && state !== "error";
    }
  });
});
