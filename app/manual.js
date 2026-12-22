// Cada conta usa um perfil isolado.
const { app, BrowserWindow, WebContentsView, session, ipcMain, screen, shell, dialog, safeStorage } = require("electron");
const fs = require("node:fs");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const { createUpdater } = require("./updates");
const { restrictAccountNavigation } = require("./account-navigation.cjs");
const { createRelay, deviceStore } = require("./discord-client.cjs");
const { readAccounts } = require("./discord-snapshot.cjs");

const GAME = "https://valoridle.com.br/";
const DISCORD = "https://discord.gg/Vjaws9aVH2";
const HOME = pathToFileURL(path.join(__dirname, "manual.html")).href;
const HEADER_HEIGHT = 54;
const SLOTS = [1, 2, 3, 4];
// A escolha da pasta de perfis pertence ao usuário desta máquina.
const profileFile = path.join(app.getPath("appData"), "Valor HUB", "profile-directory.txt");
if (!app.commandLine.hasSwitch("user-data-dir") && fs.existsSync(profileFile)) {
  const folder = fs.readFileSync(profileFile, "utf8").trim();
  if (!/^[a-z0-9][a-z0-9_-]{0,80}$/i.test(folder)) throw Error("Nome de perfil inválido.");
  const profile = path.join(app.getPath("appData"), folder);
  if (fs.existsSync(path.join(profile, "Partitions"))) {
    app.setPath("userData", profile);
    app.setPath("sessionData", profile);
  }
}
app.commandLine.appendSwitch("disable-background-timer-throttling");
app.commandLine.appendSwitch("disable-renderer-backgrounding");
app.commandLine.appendSwitch("disable-backgrounding-occluded-windows");

function createHub() {
  if (process.platform === "win32") app.setAppUserModelId("Valor HUB");
  const { width, height } = screen.getPrimaryDisplay().workAreaSize;
  const win = new BrowserWindow({
    width: Math.min(width, 1520), height: Math.min(height, 960),
    minWidth: 850, minHeight: 540, show: false,
    title: "Valor HUB", icon: path.join(__dirname, "../icons/valor-hub-red.png"),
    backgroundColor: "#c9e6ff", autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, "manual-preload.js"),
      sandbox: true, nodeIntegration: false, contextIsolation: true,
    },
  });
  win.removeMenu();
  const panel = win.webContents;
  panel.on("will-navigate", event => event.preventDefault());
  panel.setWindowOpenHandler(() => ({ action: "deny" }));
  const accounts = new Map();
  let selection = "hub";
  let lite = false, minimized = false;

  function syncDisplay(account) {
    const wc = account.view.webContents;
    if (wc.isDestroyed()) return;
    const visible = !minimized && selection === account.slot;
    const mode = !lite ? "normal" : visible ? "light" : "background";
    const panelActive = !lite || (!minimized && selection === "hub");
    if (account.mode === mode && account.panelActive === panelActive && account.visible === visible) return;
    account.mode = mode;
    account.panelActive = panelActive;
    account.visible = visible;
    wc.setAudioMuted(mode === "background");
    if (account.state === "open") wc.send("hub:display", mode, panelActive, account.slot, visible);
  }
  function syncDisplays() {
    for (const account of accounts.values()) syncDisplay(account);
  }
  win.on("minimize", () => { minimized = true; syncDisplays(); });
  win.on("restore", () => { minimized = false; syncDisplays(); });
  panel.ipc.on("hub:lite", (event, enabled) => {
    if (!fromPanel(event) || typeof enabled !== "boolean") return;
    lite = enabled;
    syncDisplays();
  });

  function layout() {
    const [width, height] = win.getContentSize();
    for (const [slot, { view, state }] of accounts) {
      // As quatro páginas têm o mesmo tamanho e continuam carregadas fora da aba ativa.
      view.setBounds({ x: 0, y: HEADER_HEIGHT, width, height: Math.max(1, height - HEADER_HEIGHT) });
      view.setVisible(selection === slot && state === "open");
    }
  }
  win.on("resize", layout);

  function update() {
    if (win.isDestroyed() || panel.isDestroyed()) return;
    const states = SLOTS.map(slot => accounts.get(slot)?.state ?? "closed");
    const connected = SLOTS.filter(slot => accounts.get(slot)?.inGame);
    const label = selection === "hub" ? "" : " — Conta " + selection;
    win.setTitle("Valor HUB" + label + " · " + connected.length + "/4");
    layout();
    syncDisplays();
    panel.send("hub:state", { selection, states, connected });
  }

  const registered = new Set();
  function open(slot) {
    if (accounts.has(slot)) return;
    const webPreferences = {
      partition: "persist:conta-" + slot, backgroundThrottling: false,
      sandbox: true, contextIsolation: true, nodeIntegration: false,
    };
    if (!registered.has(slot)) {
      session.fromPartition(webPreferences.partition).registerPreloadScript({
        type: "frame", filePath: path.join(__dirname, "campaign.js"),
      });
      registered.add(slot);
    }
    const view = new WebContentsView({
      webPreferences: { ...webPreferences, preload: path.join(__dirname, "manual-info.js") },
    });
    const wc = view.webContents;
    const account = { slot, view, state: "loading", inGame: false };
    accounts.set(slot, account);
    syncDisplay(account);
    view.setVisible(false);
    view.setBackgroundColor("#0c0d25");
    win.contentView.addChildView(view);
    // O provedor de login usa os mesmos cookies desta conta, inclusive em pop-ups.
    restrictAccountNavigation(wc, {
      parent: win, width: 540, height: 720, autoHideMenuBar: true, webPreferences,
    });
    // A origem da mensagem determina a conta.
    wc.ipc.on("hub:info", (event, info) => {
      if (event.senderFrame !== wc.mainFrame || !wc.getURL().startsWith(GAME) ||
          accounts.get(slot) !== account || account.state !== "open" || panel.isDestroyed()) return;
      const inGame = Boolean(info && !info.saved);
      if (account.inGame !== inGame) {
        account.inGame = inGame;
        update();
      }
      account.nick = info?.nick;
      panel.send("hub:info", slot, info);
    });
    function status(state) {
      if (accounts.get(slot) !== account || account.state === state) return;
      account.finishRequest?.("unknown");
      account.state = state;
      account.inGame = false;
      update();
    }
    // Uma navegação bloqueada deixa a página atual aberta.
    wc.on("did-navigate", () => status("loading"));
    wc.on("dom-ready", () => {
      account.mode = null;
      if (account.state !== "error") status("open");
      syncDisplay(account);
    });
    wc.on("did-fail-load", (_event, code, _message, _url, mainFrame) => {
      if (mainFrame && code !== -3) status("error");
    });
    wc.on("render-process-gone", () => status("error"));
    wc.once("destroyed", () => {
      if (accounts.get(slot) === account) close(slot);
    });
    load(account);
  }

  function load(account) {
    account.finishRequest?.("unknown");
    account.state = "loading";
    account.inGame = false;
    // did-fail-load trata falhas de rede. Um cancelamento pode ser um redirecionamento.
    account.view.webContents.loadURL(GAME).catch(() => {});
  }

  function close(slot) {
    const account = accounts.get(slot);
    if (!account) return;
    account.finishRequest?.("unknown");
    accounts.delete(slot);
    if (!win.isDestroyed()) win.contentView.removeChildView(account.view);
    if (!account.view.webContents.isDestroyed()) account.view.webContents.close();
    if (selection === slot) selection = "hub";
    update();
  }

  function fromPanel(event) {
    return event.sender === panel && event.senderFrame === panel.mainFrame && panel.getURL() === HOME;
  }
  let hideNicks = true;
  panel.ipc.on("hub:discord-hide-nicks", (event, hidden) => {
    if (fromPanel(event) && typeof hidden === "boolean") hideNicks = hidden;
  });
  const discord = createRelay({
    store: deviceStore(app.getPath("userData"), safeStorage),
    async render(profile) {
      const reports = await readAccounts(accounts, GAME);
      const { accountView, renderCard } = require("./discord-card.cjs");
      const hidden = hideNicks;
      const png = await renderCard(accountView(reports, { hideNicks: hidden }), profile);
      // Se a privacidade mudou durante a geração, descarte o cartão com nomes.
      if (!hidden && hideNicks) return renderCard(accountView(reports), profile);
      return png;
    },
  });
  ipcMain.handle("hub:discord", (event, op) => {
    if (!fromPanel(event) || selection !== "hub" ||
        !["status", "retry", "issue", "unlink"].includes(op)) return;
    return discord.control(op);
  });
  const target = process.env.PORTABLE_EXECUTABLE_FILE;
  const portable = app.isPackaged && process.platform === "win32" && process.arch === "x64" &&
    target && path.isAbsolute(target) && /\.exe$/i.test(target);
  const updater = createUpdater({
    current: require("./package.json").version,
    folder: path.join(app.getPath("userData"), "hub-updates"),
    portable: portable && { target, helper: path.join(process.resourcesPath, "ValorUpdate.exe") },
    notify: state => {
      if (!panel.isDestroyed()) panel.send("hub:update-state", state);
    },
    quit: () => app.quit(),
  });
  panel.ipc.on("hub:update", (event, command, value) => {
    if (fromPanel(event) && selection === "hub") updater.action(command, value);
  });
  panel.on("did-finish-load", () => updater.start());
  let requestId = 0;
  ipcMain.handle("hub:redeem", (event, slot, code) => {
    if (!fromPanel(event) || selection !== "hub" || typeof code !== "string" ||
        !/^[A-Z0-9]{4,24}$/.test(code)) return "invalid";
    return request(slot, "hub:redeem", "hub:redeemed", code);
  });
  ipcMain.handle("hub:automation", (event, slot, nick, key, value) => {
    if (!fromPanel(event) || selection !== "hub" || !SLOTS.includes(slot) ||
        !nick || accounts.get(slot)?.nick !== nick) return "invalid";
    if (key === "sale") {
      const valid = list => Array.isArray(list) && list.length <= 9 &&
        list.every(item => typeof item === "string" && /^[a-z]{3,12}$/.test(item));
      if (!valid(value?.items) || !valid(value?.heroes)) return "invalid";
      value = { items: value.items, heroes: value.heroes };
    } else if (!["team", "farm", "chests"].includes(key) || typeof value !== "boolean") return "invalid";
    return request(slot, "hub:automation", "hub:configured", { nick, key, value });
  });

  function request(slot, channel, response, data) {
    const account = accounts.get(slot);
    if (!account?.inGame || account.state !== "open") return "offline";
    const wc = account.view.webContents;
    if (wc.isDestroyed() || !wc.getURL().startsWith(GAME)) return "offline";
    if (account.finishRequest) return "busy";
    const id = ++requestId;
    return new Promise(resolve => {
      const timeout = setTimeout(() => finish("unknown"), 15000);
      function finish(result) {
        clearTimeout(timeout);
        if (!wc.isDestroyed()) wc.ipc.removeListener(response, receive);
        delete account.finishRequest;
        resolve(result);
      }
      function receive(reply, replyId, result) {
        if (replyId === id && reply.senderFrame === wc.mainFrame && wc.getURL().startsWith(GAME)) finish(result);
      }
      account.finishRequest = finish;
      wc.ipc.on(response, receive);
      try { wc.send(channel, id, data); } catch { finish("unknown"); }
    });
  }
  ipcMain.on("hub:action", (event, action, slot) => {
    if (!fromPanel(event)) return;
    if (action === "discord" && selection === "hub") {
      shell.openExternal(DISCORD).catch(() => {
        if (!win.isDestroyed()) dialog.showMessageBox(win, {
          type: "info", message: "Não foi possível abrir o Discord.",
          detail: "Abra este convite no navegador para entrar na comunidade do HUB.\n" + DISCORD,
        });
      });
      return;
    }
    if (action === "hub") selection = "hub";
    else if (SLOTS.includes(slot)) {
      if (action === "focus") {
        open(slot);
        selection = slot;
      } else if (action === "reopen") {
        open(slot);
      } else if (action === "close") return close(slot);
      else if (action === "reload" && accounts.has(slot)) load(accounts.get(slot));
    }
    update();
  });

  panel.once("did-finish-load", () => SLOTS.forEach(open));
  panel.on("did-finish-load", update);
  win.on("closed", () => {
    discord.stop();
    updater.stop();
    for (const slot of accounts.keys()) close(slot);
    app.quit();
  });
  app.on("second-instance", () => {
    if (win.isMinimized()) win.restore();
    win.show();
  });
  if (!process.argv.includes("--hidden")) {
    win.once("ready-to-show", () => {
      if (process.argv.includes("--start-inactive")) win.showInactive();
      else win.show();
    });
  }
  win.loadURL(HOME);
}

if (!app.requestSingleInstanceLock()) app.quit();
else app.whenReady().then(createHub);
