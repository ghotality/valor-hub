const fs = require("node:fs");
const path = require("node:path");
const { createHash } = require("node:crypto");
const { spawn } = require("node:child_process");
const { pipeline } = require("node:stream/promises");

const repo = "ghotality/valor-hub";
const latest = "https://api.github.com/repos/" + repo + "/releases/latest";
const assetName = "Valor-HUB-Windows-x64.zip";
const interval = 30 * 60 * 1000;

function releaseInfo(release, current) {
  const tag = release.tag_name;
  const version = /^v?(\d{1,8}\.\d{1,8}\.\d{1,8})$/.exec(tag)?.[1];
  if (!version || release.draft || release.prerelease) throw Error("Release inválida");
  const installed = current.split(".").map(Number);
  const difference = version.split(".").map((n, i) => Number(n) - installed[i]).find(n => n !== 0);
  if (!(difference > 0)) return null;
  const asset = release.assets.find(a => a.name === assetName && a.state === "uploaded");
  const url = "https://github.com/" + repo + "/releases/download/" + tag + "/" + assetName;
  if (!asset || asset.browser_download_url !== url || !Number.isSafeInteger(asset.size) ||
      asset.size <= 0 || asset.size > 512 * 1024 * 1024 || !/^sha256:[a-f0-9]{64}$/.test(asset.digest)) {
    throw Error("Pacote inválido ou indisponível");
  }
  return { version, url, size: asset.size, hash: asset.digest.slice(7) };
}

async function download(request, release, file, signal, progress) {
  const existing = await fs.promises.stat(file).catch(() => null);
  if (existing?.size === release.size) {
    const hash = createHash("sha256");
    for await (const chunk of fs.createReadStream(file, { signal })) hash.update(chunk);
    if (hash.digest("hex") === release.hash) return;
  }

  // O ZIP só fica disponível depois de conferir o tamanho e o SHA-256 da release.
  const response = await request(release.url, { signal });
  if (!response.ok || !response.body) throw Error("Download indisponível");
  const hash = createHash("sha256");
  const temp = file + ".part";
  let bytes = 0;
  await fs.promises.rm(temp, { force: true });
  const output = fs.createWriteStream(temp, { flags: "wx" });
  const closed = new Promise(resolve => output.once("close", resolve));
  try {
    await pipeline(response.body, async function* (chunks) {
      for await (const chunk of chunks) {
        bytes += chunk.length;
        if (bytes > release.size) throw Error("Tamanho inesperado");
        hash.update(chunk);
        progress(Math.floor(100 * bytes / release.size));
        yield chunk;
      }
    }, output, { signal });
    if (bytes !== release.size || hash.digest("hex") !== release.hash) throw Error("Arquivo incorreto");
    await fs.promises.rename(temp, file);
  } finally {
    output.destroy();
    await closed;
    await fs.promises.rm(temp, { force: true }).catch(() => {});
  }
}

// Não encerrar o HUB se o auxiliar não conseguir validar e extrair o arquivo.
function prepare(helper, target, zip, hash) {
  return new Promise((resolve, reject) => {
    const child = spawn(helper, [target, zip, hash, String(process.pid)], {
      windowsHide: true, detached: true, stdio: ["pipe", "pipe", "ignore"],
    });
    const timer = setTimeout(fail, 90000);
    function fail() {
      clearTimeout(timer);
      child.stdin.destroy();
      reject(Error("Falha ao preparar a instalação"));
    }
    child.once("error", fail);
    child.stdin.once("error", fail);
    child.once("exit", fail);
    let line = "";
    child.stdout.on("data", data => {
      line += data.toString();
      if (!line.includes("\n")) return;
      if (line.trim() !== "READY") return fail();
      child.stdin.end("APPLY\n", () => {
        clearTimeout(timer);
        child.unref();
        child.stdout.destroy();
        resolve();
      });
    });
  });
}

function createUpdater({ current, folder, portable, notify, quit, request = fetch, install = prepare }) {
  const settings = path.join(folder, "updates.json");
  const zip = path.join(folder, assetName);
  let auto = true;
  try { auto = JSON.parse(fs.readFileSync(settings, "utf8")).auto !== false; } catch {}
  let state = { current, auto, phase: "idle" };
  let pending, task, timer;
  function emit(phase, fields = {}) {
    state = { current, auto, phase, version: pending?.version, ...fields };
    notify(state);
  }

  async function check(manual = false, forceDownload = false) {
    if (task || state.phase === "installing" || (!manual && (!auto || !portable))) return;
    const controller = new AbortController();
    task = controller;
    const { signal } = controller;
    const previous = pending;
    const wasReady = state.phase === "ready";
    if (!wasReady) emit("checking");
    try {
      const response = await request(latest, {
        headers: { Accept: "application/vnd.github+json", "User-Agent": "Valor-HUB/" + current },
        signal: AbortSignal.any([signal, AbortSignal.timeout(20000)]),
      });
      if (!response.ok) throw Error("Release indisponível");
      const next = releaseInfo(await response.json(), current);
      signal.throwIfAborted();
      if (wasReady && next?.hash === previous.hash && next.version === previous.version) return;
      if (!next) {
        pending = null;
        if (portable) await fs.promises.rm(zip, { force: true }).catch(() => {});
        emit("current");
        return;
      }
      pending = next;
      if (!portable) return emit("development");
      if (!auto && !forceDownload) return emit("available");
      emit("downloading", { percent: 0 });
      await fs.promises.mkdir(folder, { recursive: true });
      await download(request, pending, zip, AbortSignal.any([signal, AbortSignal.timeout(900000)]),
        percent => { if (state.percent !== percent) emit("downloading", { percent }); });
      signal.throwIfAborted();
      emit("ready");
    } catch {
      if (wasReady && pending === previous) return;
      pending = null;
      emit(signal.aborted ? "idle" : "error");
    } finally {
      task = null;
    }
  }

  async function action(command, value) {
    if (state.phase === "installing") return;
    if (command === "auto" && typeof value === "boolean") {
      try {
        fs.mkdirSync(folder, { recursive: true });
        fs.writeFileSync(settings + ".tmp", JSON.stringify({ auto: value }));
        fs.renameSync(settings + ".tmp", settings);
      } catch {
        return notify({ ...state, settingError: true });
      }
      auto = value;
      if (!auto) task?.abort();
      emit(state.phase, { percent: state.percent });
      if (auto) await check();
    } else if (command === "check") {
      await check(true);
    } else if (command === "download" && state.phase === "available") {
      await check(true, true);
    } else if (command === "install" && portable && pending && state.phase === "ready" && value === pending.version) {
      // Unicamente o clique em "Reiniciar e atualizar" chega aqui.
      // Uma consulta periódica pode estar em andamento com o ZIP já pronto.
      task?.abort();
      emit("installing");
      try {
        await install(portable.helper, portable.target, zip, pending.hash);
        quit();
      } catch {
        pending = null;
        await fs.promises.rm(zip, { force: true }).catch(() => {});
        emit("installError");
      }
    }
  }
  return {
    start() {
      notify(state);
      if (!portable || timer) return;
      timer = setInterval(() => check(), interval);
      timer.unref();
      return check();
    },
    action,
    stop() { clearInterval(timer); task?.abort(); },
  };
}

module.exports = { createUpdater, releaseInfo, prepare };
