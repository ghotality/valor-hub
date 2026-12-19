const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { createHash } = require("node:crypto");
const { createUpdater, releaseInfo } = require("../app/updates");

const bytes = Buffer.from("pacote de teste");
const name = "Valor-HUB-Windows-x64.zip";
const digest = "sha256:" + createHash("sha256").update(bytes).digest("hex");
function release(tag = "v1.0.10") {
  return {
    tag_name: tag, draft: false, prerelease: false,
    assets: [{ name, digest, size: bytes.length, state: "uploaded",
      browser_download_url: "https://github.com/ghotality/valor-hub/releases/download/" + tag + "/" + name }],
  };
}

function fixture(t) {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "valor-updates-"));
  t.after(() => fs.rmSync(folder, { recursive: true, force: true }));
  const log = { states: [], downloads: 0, checks: 0, installs: 0, exits: 0, content: bytes };
  const options = {
    folder, current: "1.0.2", portable: { helper: "helper", target: "target" },
    request: async (url, opts) => {
      assert.ok(opts.signal);
      if (url === "https://api.github.com/repos/ghotality/valor-hub/releases/latest") {
        log.checks++;
        return Response.json(release());
      }
      assert.equal(url, release().assets[0].browser_download_url);
      log.downloads++;
      return new Response(log.content);
    },
    notify(state) { log.states.push(state); log.last = state; },
    async install(helper, target, file, hash) {
      log.installs++;
      assert.equal(hash, digest.slice(7));
      assert.deepEqual(fs.readFileSync(file), bytes);
    },
    quit() { log.exits++; },
  };
  return { options, log };
}

test("só aceita versões estáveis mais novas e o ZIP esperado com digest", () => {
  assert.equal(releaseInfo(release("v2.0.0"), "1.1.1").version, "2.0.0");
  assert.equal(releaseInfo(release("v2.0.0"), "2.0.0"), null);
  assert.equal(releaseInfo(release(), "1.0.2").version, "1.0.10");
  assert.equal(releaseInfo(release("1.2.0"), "1.10.0"), null);
  assert.equal(releaseInfo(release(), "1.0.10"), null);
  for (const bad of [{ draft: true }, { prerelease: true }, { tag_name: "v1.2.0-rc" }, { assets: [] }]) {
    assert.throws(() => releaseInfo({ ...release(), ...bad }, "1.0.2"));
  }
  for (const bad of [{ digest: null }, { size: 0 }, { browser_download_url: "https://example.org/app.zip" }]) {
    const r = release();
    Object.assign(r.assets[0], bad);
    assert.throws(() => releaseInfo(r, "1.0.2"));
  }
});

test("baixa por padrão e reutiliza o ZIP após fechar, sem instalar até o clique", async t => {
  const { options, log } = fixture(t);
  const first = createUpdater(options);
  await first.start();
  assert.equal(log.last.auto, true);
  assert.equal(log.last.phase, "ready");
  first.stop();
  const second = createUpdater(options);
  await second.start();
  assert.equal(log.downloads, 1);
  assert.equal(log.last.phase, "ready");
  await second.action("install", "outra versão");
  assert.equal(log.installs, 0);
  assert.equal(log.exits, 0);
  await Promise.all([second.action("install", "1.0.10"), second.action("install", "1.0.10")]);
  assert.equal(log.installs, 1);
  assert.equal(log.exits, 1);
  second.stop();
});

test("opção desligada persiste, verificação e download manuais funcionam", async t => {
  const { options, log } = fixture(t);
  await createUpdater(options).action("auto", false);
  const hub = createUpdater(options);
  await hub.start();
  assert.equal(log.last.auto, false);
  assert.equal(log.checks, 0);
  await hub.action("check");
  assert.equal(log.last.phase, "available");
  assert.equal(log.downloads, 0);
  await hub.action("download");
  assert.equal(log.last.phase, "ready");
  hub.stop();
  assert.equal(log.exits, 0);
});

test("interrompe ou rejeita arquivos inválidos e nunca fecha o HUB em caso de erro", async t => {
  const { options, log } = fixture(t);
  options.install = async () => { throw Error("sem permissão"); };
  const hub = createUpdater(options);
  for (const bad of [Buffer.alloc(bytes.length), bytes.subarray(1), Buffer.alloc(bytes.length + 1)]) {
    log.content = bad;
    await hub.action("check");
    assert.equal(log.last.phase, "error");
    assert.deepEqual(fs.readdirSync(options.folder), []);
    await hub.action("install", "1.0.10");
    assert.equal(log.last.phase, "error");
  }
  log.content = bytes;
  await hub.action("check");
  await hub.action("install", "1.0.10");
  assert.equal(log.last.phase, "installError");
  assert.equal(log.exits, 0);
  hub.stop();
});

test("desligar durante a consulta impede a transferência", async t => {
  const { options, log } = fixture(t);
  const hub = createUpdater(options);
  await Promise.all([hub.start(), hub.action("auto", false)]);
  assert.equal(log.last.auto, false);
  assert.equal(log.downloads, 0);
  assert.equal(log.exits, 0);
  hub.stop();
});
