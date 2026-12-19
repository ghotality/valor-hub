// Smoke offline do Valor HUB manual. --preview salva a lista com e sem os perfis fictícios.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { setTimeout: delay } = require("node:timers/promises");
const { isDeepStrictEqual } = require("node:util");

if (!process.versions.electron) {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), "vi-manual-"));
  const flag = process.argv.indexOf("--preview");
  const preview = flag >= 0 ? fs.mkdtempSync(path.join(os.tmpdir(), "vi-preview-")) : "";
  try {
    const child = require("node:child_process").spawnSync(require("../app/node_modules/electron"),
      ["--user-data-dir=" + profile, __filename, "--hidden"], {
        windowsHide: true, timeout: 45000, encoding: "utf8",
        env: { ...process.env, HUB_TEST_PROFILE: profile, HUB_TEST_PREVIEW: preview },
      });
    assert.equal(child.status, 0, child.error?.message || child.stderr + child.stdout);
    assert.match(child.stdout, /MANUAL_OK/);
    console.log("Valor HUB manual OK", preview);
  } finally {
    fs.rmSync(profile, { recursive: true, force: true, maxRetries: 5 });
  }
} else {
  const { app, BrowserWindow, nativeImage, session, shell } = require("electron");
  const links = [];
  shell.openExternal = async url => { links.push(url); };
  assert.equal(app.getPath("userData"), process.env.HUB_TEST_PROFILE);
  assert.ok(process.argv.includes("--hidden"));
  const entry = require("../app/package.json").main;
  assert.equal(entry, "manual.js");
  const slots = [1, 2, 3, 4], loads = [0, 0, 0, 0], game = "https://valoridle.com.br/";
  const sessions = new Map();
  const profiles = ["Lua Rubra", "Guardião", "Névoa Azul", "Flor do Vale"].map((nick, i) => ({
    nick, members: i === 3 ? 2 : 5, power: `${34 + i * 9},2K`, gold: `${12 + i * 7},4K`, dia: String(480 + i * 67),
    frag: `${3 + i},1K`, inventory: "2/200", chests: "105", eggs: "7",
  }));
  const battles = [
    ["MUNDO 3 Oásis Rubro · Difícil · Fase 8/10", "", "1,24K"],
    ["MUNDO 12 Vila dos Teleféricos · Pesadelo · Fase 10/10", "", "1,6K"],
    ["MUNDO 8 Jardim de Pérolas · Tormenta · Fase 6/10", "", "2,15K"],
    ["MUNDO 5 Cidadela de Bronze · Normal · Fase 3/10", "", "825"],
  ];
  function portraitFor(portraits, slot, index) {
    return portraits[((slot - 1) * 5 + index) % portraits.length];
  }
  function gamePage(n, portraits) {
    const { nick, members, power, gold, dia, frag } = profiles[n - 1];
    const party = Array.from({ length: members }, (_, i) => i + 1);
    const cards = party.map((pid, i) => {
      const hero = portraitFor(portraits, n, i);
      return `<div class="pcard r${(i + n) % 5 + 2}" data-pid="${pid}" data-lv="${34 + 4 * n - i}" title="Poder 6,2K · Vida 120">
        <span class="pc-port"><img src="${hero.name === "Isa" ? portraits[1].src : hero.src}"></span>
        <span class="pc-name">${hero.name}</span>${i === 1 && n === 1 ? "" : '<span class="ppwn">' + (4+n+i) + ',2K</span>'}</div>`;
    });
    const [stage, mode, rate] = battles[n - 1];
    return `<!doctype html><meta charset="utf-8"><title>Perfil ${n}</title><link rel="icon" href="data:,">
      <div id="title" ${loads[n - 1] === 1 ? "" : "hidden"}>
        <button data-ti="enter" disabled onclick="window.entries++">Entrar no jogo</button>
        <form><button type="button" data-ti="google" onclick="window.entries++">Google</button></form>
      </div>
      <div id="hudStageWrap" aria-label="${stage}"></div>
      <div id="stageInfo"><span class="mode-tag">${mode}</span></div>
      <div id="hudLive">${rate ? '<span class="xpm">EXP/min <b>' + rate + '</b><em>+25%</em></span>' : ""}</div>
      <div id="acctChip"><span class="ac-n">${nick}</span></div>
      ${n === 1 ? '<div class="top-rei"><span class="tr-port"><b>41</b></span></div>' : ""}
      ${n === 2 ? '<div id="hudRei"><span class="hr-tx"><b>Nv 27</b></span></div>' : ""}
      <div id="wallet"><span class="cur gold">${gold}</span><span class="cur dia">${dia}</span>
        <span class="cur frag">${frag}</span></div>
      <style>#title:not([hidden]) ~ .nv { display:none }</style>
      <button class="nv on" data-tab="jogar">Jogar</button>
      <button class="on" data-act="mapTier" data-v="1">Difícil</button>
      <button class="on" data-act="mapWorld" data-v="2" title="Mundo 3 · Oásis Rubro · 10/10 fases"
        onclick="document.querySelector('[data-s=&quot;225&quot;]').hidden=false;this.className='on'">3</button>
      <input type="checkbox" data-chg="auto" checked>
      <button data-act="goStage" data-s="225">6</button>
      <button class="here" data-act="goStage" data-s="227">8</button>
      <button id="postBtn">Correio</button>
      <div id="toasts"><div class="toast">Código aceito!</div></div>
      <div id="modal" class="hidden" hidden><div id="modalBox"></div></div>
      <b id="pbPow">${power}</b><div id="partyBar">${cards.join("")}<div class="pcard empty"></div></div>
      <div id="hudTray"><button data-act="trayOpen" title="Baú: 103 para abrir"></button>
        <button data-act="trayOpenD" title="Baús de masmorra: 2 para abrir"></button>
        <button class="tr-egg" title="Ovo Comum: 7 para abrir."></button></div>
      <script type="text/plain">
const $=null;function mulberry32(){return () => .5}
const STATS=null;
const RAR_ALL=null;
const GZERO=null;
let S=null;
const RF=null;
let B=null;
const BIOMES=null;
const PVP={W:1};
const DBF=null;
const SUP_ON=null;
const CXR=null;
const SUMMON=null;
const HK=null;
const NJ=null;
const ZK=null;
const EL=null;
const BK=null;
const DB_KITS=null;
const EPX=null;
function invHeroes(){}
const TP_HPK=1;
const ST={V:1};
const XPF=null;
const PET={LIVE:true};function rebuildMaps(){}function partyHeroes(){return S.heroes}function partyPower(){return 100}function formationOrder(h){return h}function tpSnap(h){return {aid:h.id,max:10}}function campRwMul(){return 1}function xpFrontMul(){return 1}function stageInfo(){return {wd:{n:"Oásis Rubro"}}}function campDropEnd(t,r){t.chests={a:(t.chests?.a||0)+(r.s===228?48:36)}}function campSim(h,seed,id){return {win:1,d:3600,x:id===(h.length===2?226:225)?90768:74400,g:id===226?56250:45000,km:[1,1,0]}}
const STEP=.05;
const LANE_H=112,GROUND_Y=86,FEET_Y=101,BGW=480;
const BOOST_MUL={xp:1,gold:1},VIP={XP:1},BLESS={PCT:1};
boss_w01: Object.assign({"cell":[1,1],"hit":1}, { strip: "" })
      </script>
      <script>
        // O card da Isa traz um rosto diferente da figura de corpo inteiro.
        const CUSTOM_ART = {
          lotus: { portrait: '${portraits[0].src}' },
          ramos: { portrait: 'https://invalid.example/ignorar.png' },
        };
        localStorage.setItem('valor-idle-save-v1:teste', JSON.stringify({
          prog: {cur:227, max:229, auto:true},
          heroes: ${JSON.stringify(party.map(id=>({ id, lv: 10, eq: {} })))},
          stats:{ xpRate: 9999, goldRate: ${n * 12.5} }, rei:{lv:${n + 17}},
          prof:{nick:${JSON.stringify(nick)}}, items:[{},{}], invCap:200, party:${JSON.stringify(party)}
        }));
        window.moves = 0;
        document.querySelector('[data-s="225"]').onclick = event => {
          window.moves++;
          document.querySelector('[data-s="227"]').className = '';
          event.target.className = 'here';
          const save = JSON.parse(localStorage.getItem('valor-idle-save-v1:teste'));
          save.prog.cur = 225;
          localStorage.setItem('valor-idle-save-v1:teste', JSON.stringify(save));
        };
        window.entries = 0;
        window.codes = [];
        document.querySelector("#postBtn").onclick = () => {
          const modal = document.querySelector("#modal"), box = document.querySelector("#modalBox");
          modal.hidden = false;
          modal.className = "";
          box.className = "m-post";
          box.innerHTML = '<input id="postCodeIn"><button data-act="postCode" disabled>Resgatar</button>' +
            '<button data-act="closeModal">Fechar</button>';
          box.lastChild.onclick = () => { modal.className = "hidden"; modal.hidden = true; };
          const button = box.querySelector('[data-act="postCode"]');
          setTimeout(() => button.disabled = false, 100);
          button.onclick = () => {
            window.codes.push(box.firstChild.value);
            const toast = document.createElement("div");
            toast.className = "toast";
            toast.textContent = ["Código aceito! O prêmio chegou no seu Correio.", "Você já usou esse código.",
              "Código inválido.", "Esse código já venceu."][${n - 1}];
            setTimeout(() => document.querySelector("#toasts").append(toast), 60);
          };
        };
        window.ticks = 0;
        setInterval(() => window.ticks++, 100);
      </script>`;
  }
  async function wait(label, check, timeout = 8000) {
    const deadline = Date.now() + timeout;
    while (Date.now() < deadline) {
      if (await check()) return;
      await delay(50);
    }
    assert.fail("Tempo esgotado aguardando " + label);
  }

  app.whenReady().then(async () => {
    global.fetch = () => assert.fail("Requisição de rede no processo principal");
    require("node:net").Server.prototype.listen = () => assert.fail("Servidor local inesperado");
    const blockNetwork = s => s.webRequest.onBeforeRequest((req, done) =>
      done({ cancel: /^(https?|wss?):/.test(req.url) }));
    blockNetwork(session.defaultSession);
    app.on("session-created", blockNetwork);
    // A folha de personagens do próprio Hub fornece retratos para os perfis fictícios.
    const sheet = nativeImage.createFromPath(path.join(__dirname, "../icons/launch-party.png"));
    const portraits = ["Isa", "Feiticeira", "Arqueira", "Mirelle"].map((name, i) => ({
      name, src: sheet.crop({ x: [40, 580, 1120, 1650][i], y: 65, width: 480, height: 480 })
        .resize({ width: 48, height: 48 }).toDataURL(),
    }));
    for (const n of slots) {
      const s = session.fromPartition("persist:conta-" + n);
      sessions.set(n, s);
      s.webRequest.onBeforeRequest((req, done) => done({ cancel: req.url !== game && !req.url.startsWith("data:image/") }));
      s.protocol.handle("https", req => {
        if (req.url !== game || req.method !== "GET") return new Response(null, { status: 403 });
        loads[n - 1]++;
        return new Response(gamePage(n, portraits), {
          headers: { "Content-Type": "text/html", "Cache-Control": "no-store" },
        });
      });
    }
    require("../app/" + entry);
    await wait("janela do hub", () => BrowserWindow.getAllWindows().length === 1);
    const win = BrowserWindow.getAllWindows()[0];
    const run = js => win.webContents.executeJavaScript(js);
    const click = selector => run(`document.querySelector('${selector}').click()`);
    const mode = name => wait(name, () => run(`document.body?.dataset.mode === '${name}'`));
    const farmReady = () => wait("simulação da equipe selecionada", () =>
      run("document.querySelector('#farm').open && !document.querySelector('#farm-result').hidden"), 14000);
    const view = n => win.contentView.children.find(v => v.webContents?.session === sessions.get(n));
    const loaded = n => view(n)?.webContents.getURL() === game && !view(n).webContents.isLoading();
    const row = (n, action) => `#workspace > section[data-slot="${n}"] [data-action="${action}"]`;
    const idle = () => slots.every(n => loaded(n) && !view(n).getVisible());
    async function checkConnected(expected) {
      await wait("contas em jogo " + expected.length, () => run(
        `document.querySelector('#count').textContent === '${expected.length} / 4'`));
      assert.ok(win.getTitle().endsWith(expected.length + "/4"));
      for (const selector of ["#tabs [data-slot]", "#workspace section"]) {
        const online = await run(`Array.from(document.querySelectorAll('${selector}[data-connected]'),
          el => Number(el.dataset.slot))`);
        assert.deepEqual(online, expected);
      }
    }
    const activity = n => run(`Array.from(document.querySelectorAll('#workspace > section[data-slot="${n}"] .activity :is(.mode,.stage,b)'), el => el.textContent)`);
    const ticks = () => Promise.all(slots.map(n => view(n).webContents.executeJavaScript("window.ticks")));
    const indicators = () => run(`Array.from(document.querySelectorAll('#workspace > section[data-slot]'), row => ({
      nick: row.querySelector('h2').textContent.trim(),
      members: row.querySelectorAll('.party .member').length,
      ...Object.fromEntries(Array.from(row.querySelectorAll('[data-stat]'), e => [e.dataset.stat, e.textContent.trim()]))
    }))`);
    async function checkIndicators() {
      const deadline = Date.now() + 3000;
      let actual = await indicators();
      while (!isDeepStrictEqual(actual, profiles) && Date.now() < deadline) {
        await delay(50);
        actual = await indicators();
      }
      assert.deepEqual(actual, profiles);
    }
    async function preview(name) {
      if (!process.env.HUB_TEST_PREVIEW) return;
      await run("Promise.all([document.fonts.ready, ...Array.from(document.images, i => i.decode())]).then(() => true)");
      await delay(200);
      const image = await win.webContents.capturePage();
      assert.ok(!image.isEmpty());
      fs.writeFileSync(path.join(process.env.HUB_TEST_PREVIEW, name), image.toPNG());
    }

    await mode("hub");
    assert.equal(win.isVisible(), false);
    assert.doesNotMatch(await run("document.body.textContent"), /modo manual|por herói/i);
    assert.equal(await run("document.querySelector('#hub').textContent.trim()"), "HUB");
    assert.ok(await run(`!document.querySelector('#grid,#home,#cards,#all,#fill,[data-action="all"]') &&
      !Array.from(document.querySelectorAll('button')).some(b => /abrir (as )?(todas|4 contas)/i.test(b.textContent))`));
    await wait("abertura automática das quatro contas em segundo plano", idle);
    assert.deepEqual(links, []);
    await click("#discord");
    await wait("convite da comunidade", () => links.length > 0);
    assert.deepEqual(links, ["https://discord.gg/Vjaws9aVH2"]);
    assert.ok(idle());
    assert.deepEqual(loads, [1, 1, 1, 1]);
    await click("#open-menu");
    await click("#open-updates");
    assert.ok(await run("document.querySelector('#updates').open && document.querySelector('#auto-update').checked"));
    await click("#auto-update");
    const prefs = path.join(process.env.HUB_TEST_PROFILE, "hub-updates", "updates.json");
    await wait("desativar atualização automática", () => fs.existsSync(prefs) && !JSON.parse(fs.readFileSync(prefs)).auto);
    await click("#auto-update");
    await wait("reativar atualização automática", () => JSON.parse(fs.readFileSync(prefs)).auto);
    await click("#updates-close");
    const contents = slots.map(n => view(n).webContents);
    const eachPage = code => Promise.all(contents.map(wc => wc.executeJavaScript(code)));
    const fillCode = value => run(`{
      const field = document.querySelector('#code');
      field.value = ${JSON.stringify(value)};
      field.dispatchEvent(new Event('input', { bubbles: true }));
    }`);
    await wait("perfis salvos fora do jogo", () => run(
      `[...document.querySelectorAll('[role=status]')].every(e => e.textContent.includes("Save local"))`));
    await checkConnected([]);
    await click("#codes");
    await fillCode("TESTE1");
    assert.ok(await run("document.querySelector('#redeem-all').disabled"));
    await click("#dismiss");
    assert.deepEqual(await eachPage("window.entries"), [0, 0, 0, 0]);
    await eachPage(`{
      const enter = document.querySelector('[data-ti="enter"]');
      enter.disabled = false;
      if (document.title === 'Perfil 2') enter.hidden = true;
      if (document.title === 'Perfil 3') document.querySelector('form').append(enter);
      if (document.title === 'Perfil 4') enter.setAttribute('aria-disabled','true');
    }`);
    await wait("entrada da sessão liberada", () => contents[0].executeJavaScript("window.entries > 0"));
    await delay(2150);
    assert.deepEqual(await eachPage("window.entries"), [1, 0, 0, 0]);
    await checkConnected([]);
    await eachPage(`{
      const enter = document.querySelector('[data-ti="enter"]');
      enter.hidden = false;
      enter.removeAttribute('aria-disabled');
      document.querySelector('#title').append(enter);
    }`);
    await wait("entrada nas outras sessões", async () => (await eachPage("window.entries")).every(n => n === 1));
    await eachPage("document.querySelector('#title').hidden = true");
    await checkConnected(slots);
    await click("#codes");
    await fillCode("CODIGO1, CODIGO2");
    assert.ok(await run("document.querySelector('#redeem-all').disabled"));
    assert.ok(await run(`(() => {
      const data = new DataTransfer();
      data.setData('text/plain', 'TESTE1\\nTESTE2');
      return !document.querySelector('#code').dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, cancelable: true }));
    })()`));
    assert.ok(await run("document.querySelector('#redeem-all').disabled"));
    await fillCode(" teste1 ");
    await run("document.querySelector('#redeem-all').click(); document.querySelector('#redeem-all').click()");
    await wait("resultados dos resgates", () => run("!document.querySelector('#code').disabled"));
    assert.deepEqual(await eachPage("window.codes"), slots.map(() => ["TESTE1"]));
    assert.deepEqual(await eachPage("document.querySelector('#modal').hidden"), slots.map(() => true));
    assert.deepEqual(await run("Array.from(document.querySelectorAll('#code-results span'), e => e.textContent)"),
      ["Aceito · Confira o Correio", "Já resgatado", "Código inválido", "Código expirado"]);
    await click("#dismiss");
    for (const n of slots) {
      const wc = contents[n - 1];
      assert.equal(wc.getBackgroundThrottling(), false);
      assert.ok(await wc.executeJavaScript(`document.title === 'Perfil ${n}' &&
        !('require' in window) && !('process' in window)`));
      await wc.executeJavaScript(`localStorage.perfil = '${n}'`);
    }
    const read = n => view(n).webContents.executeJavaScript("localStorage.perfil");
    assert.deepEqual(await Promise.all(slots.map(read)), ["1", "2", "3", "4"]);
    for (const [width, height] of [[850, 501], [1360, 820]]) {
      win.setContentSize(width, height);
      await wait("lista em " + width + "x" + height, () => run(`innerWidth === ${width} && innerHeight === ${height}`));
      assert.ok(await run(`(() => {
        const button = document.querySelector('#discord').getBoundingClientRect();
        return button.width > 0 && button.left > document.querySelector('#tabs').getBoundingClientRect().right
          && button.right <= innerWidth && button.bottom <= 54 && !document.querySelector('#close').offsetWidth;
      })()`));
      await checkIndicators();
      assert.deepEqual(await activity(1), ["Campanha", "Mundo 3 Oásis Rubro · Difícil · Fase 8/10", "≈ 74.400", "≈ 45.000"]);
      assert.deepEqual((await activity(2)).slice(2), ["≈ 96.000", "≈ 90.000"]);
      assert.deepEqual((await activity(3)).slice(2), ["≈ 129.000", "≈ 135.000"]);
      assert.deepEqual((await activity(4)).slice(2), ["≈ 49.500", "≈ 180.000"]);
      assert.deepEqual(await run("Array.from(document.querySelectorAll('.king span'), e => e.textContent)"), ["41","27","20","21"]);
      assert.deepEqual(await run("Array.from(document.querySelectorAll('section:first-child .hero-power'), e => e.textContent)"),
        ["5,2K","6,2K","7,2K","8,2K","9,2K"]);
      assert.equal(await run(`document.querySelectorAll('.member .hero-power use[href="#power"]').length`), 17);
      assert.ok(await run(`Array.from(document.querySelectorAll('.stage,.member small')).every(e => e.scrollWidth <= e.clientWidth)`));
      await preview("hub-" + width + ".png");
      if (width === 1360) {
        await click("#open-menu");
        await click("#open-farm");
        await farmReady();
        await preview("farm-light.png");
        await click("#farm-close");
      }
      await click("#theme");
      assert.ok(await run("document.body.classList.contains('dark') && localStorage.getItem('hub-theme') === 'dark'"));
      assert.ok(await run("Array.from(document.querySelectorAll('.member,.identity')).every(e => e.scrollHeight <= e.clientHeight)"));
      await preview("escuro-" + width + ".png");
      await click("#open-menu");
      assert.ok(await run(`(() => {
        const codes = document.querySelector('#codes').getBoundingClientRect();
        const menu = document.querySelector('#open-menu').getBoundingClientRect();
        return codes.width > 0 && menu.left > document.querySelector('#tabs').getBoundingClientRect().right &&
          codes.right <= innerWidth && codes.top > 54;
      })()`));
      await preview("menu-" + width + ".png");
      await click("#open-farm");
      await farmReady();
      assert.equal(await run("document.querySelector('#farm-go span').textContent"), "Farmar na fase 3-6");
      assert.ok(await run("document.querySelector('#farm').scrollWidth <= document.querySelector('#farm').clientWidth"));
      await preview("farm-" + width + ".png");
      await click('#farm-accounts button[data-slot="4"]');
      await farmReady();
      assert.equal(await run("document.querySelector('#farm-go span').textContent"), "Farmar na fase 3-7");
      assert.equal(await run("document.querySelector('#farm tbody td:nth-child(4)').textContent"), "+16.368");
      assert.match(await run("document.querySelector('#farm-source').textContent"), /230 fases simuladas/);
      await click('#farm-accounts button[data-slot="1"]');
      await click("#farm-choices button:nth-child(2)");
      assert.equal(await run("document.querySelector('#farm-go span').textContent"), "Farmar na fase 3-7");
      await click("#farm-choices button:nth-child(3)");
      assert.equal(await run("document.querySelector('#farm-go span').textContent"), "Farmar na fase 3-9");
      await click("#farm-close");
      await click("#open-menu");
      await click("#open-updates");
      await preview("updates-" + width + ".png");
      await click("#updates-close");
      const current = require("../app/package.json").version;
      const version = current.replace(/\d+$/, patch => String(Number(patch) + 1));
      const simulated = { auto: true, current, phase: "ready", version };
      win.webContents.send("hub:update-state", simulated);
      await wait("aviso da versão pronta", () => run("!document.querySelector('#update-ready').hidden"));
      assert.ok(await run(`(() => {
        const tabs = document.querySelector("#tabs").getBoundingClientRect();
        const notice = document.querySelector("#update-ready").getBoundingClientRect();
        return notice.left > tabs.right && notice.bottom <= 54;
      })()`));
      await click("#update-ready");
      assert.equal(await run("document.querySelector('#update-action').textContent.trim()"), "Reiniciar e atualizar");
      await preview("pronta-" + width + ".png");
      await click("#updates-close");
      await click("#theme");
      assert.ok(await run("!document.body.classList.contains('dark') && localStorage.getItem('hub-theme') === 'light'"));
      assert.ok(idle());
      win.webContents.send("hub:update-state", { ...simulated, phase: "current" });
      await click("#open-menu");
      await click("#codes");
      assert.ok(await run("document.querySelector('#redeem').open"));
      await preview("codigos-" + width + ".png");
      await fillCode("TESTE2026");
      await preview("resgatar-" + width + ".png");
      await click("#dismiss");
      assert.ok(await run("document.documentElement.scrollWidth <= innerWidth && document.body.scrollWidth <= innerWidth"));
      const rows = await run(`Array.from(document.querySelectorAll('#workspace > section[data-slot]'),
        e => ({ slot: Number(e.dataset.slot), fits: e.scrollWidth <= e.clientWidth, ...e.getBoundingClientRect().toJSON() }))`);
      assert.deepEqual(rows.map(r => r.slot), slots);
      for (const [i, r] of rows.entries()) {
        assert.ok(r.fits && r.height > 0 && r.width > 0 && r.left >= 0 && r.right <= width && r.bottom <= height,
          "Linha fora dos limites em " + width + "x" + height + " " + JSON.stringify(r));
        assert.ok(r.top >= (i ? rows[i - 1].bottom : 54), "A lista deve ser vertical e sem sobreposição");
      }
      const next = loads[1] + 1;
      await click(row(2, "reload"));
      await wait("recarga em segundo plano", () => loads[1] === next && idle());
      assert.deepEqual(loads, [1, next, 1, 1]);
      const before = await ticks();
      await wait("atividade das quatro páginas ocultas", async () => (await ticks()).every((t, i) => t > before[i]));
      await click(row(2, "focus"));
      await mode("focus");
      await wait("foco da segunda conta", () => view(2).getVisible());
      assert.ok(await run("!document.querySelector('#discord').offsetWidth && document.querySelector('#close').offsetWidth > 0"));
      assert.deepEqual(slots.map(n => view(n).getVisible()), [false, true, false, false]);
      assert.deepEqual(view(2).getBounds(), { x: 0, y: 54, width, height: height - 54 });
      await click("#hub");
      await mode("hub");
      await wait("retorno à lista", idle);
    }
    await checkIndicators();
    await click("#open-menu");
    await click("#open-farm");
    await wait("diálogo de farm", () => run("document.querySelector('#farm').open"));
    await click('#farm-accounts button[data-slot="3"]');
    await farmReady();
    await contents[2].executeJavaScript(`{
      const save = JSON.parse(localStorage.getItem('valor-idle-save-v1:teste'));
      save.heroes[0].lv++;
      localStorage.setItem('valor-idle-save-v1:teste', JSON.stringify(save));
    }`);
    await wait("invalidar a equipe anterior", () => run(
      "document.querySelector('#farm-empty').textContent.includes('mudaram') && document.querySelector('#farm-go').disabled"));
    await click("#farm-refresh");
    await farmReady();
    await contents[2].executeJavaScript(`
      document.querySelector('[data-act=mapWorld]').className = '';
      document.querySelector('[data-s="225"]').hidden = true;
    `);
    const point = await run(`(() => {
      const r = document.querySelector('#farm-go').getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    })()`);
    const debug = win.webContents.debugger;
    debug.attach("1.3");
    try {
      for (const type of ["mousePressed", "mouseReleased"]) {
        await debug.sendCommand("Input.dispatchMouseEvent", { type, ...point, button: "left", clickCount: 1 });
      }
      await wait("farm confirmado", () => run("document.querySelector('#farm-status').textContent.includes('confirmado')"));
    } finally { debug.detach(); }
    await wait("fase fixada", () => run("document.querySelector('#farm-go').disabled"));
    assert.match(await run("document.querySelector('#farm-current').textContent"), /2ª melhor/);
    assert.deepEqual(await eachPage("window.moves"), [0, 0, 1, 0]);
    assert.deepEqual(await eachPage("document.querySelector('[data-chg=auto]').checked"), [true, true, false, true]);
    await click("#farm-close");
    await contents[2].executeJavaScript("document.querySelector('#wallet .gold').textContent = '98,7K'");
    profiles[2].gold = "98,7K";
    await checkIndicators();
    const displayed = await run(`Array.from(document.querySelectorAll('.party .member'), member => ({
      name: member.querySelector('strong').textContent, src: member.querySelector('img')?.src
    }))`);
    const expected = profiles.flatMap((profile, i) =>
      Array.from({ length: profile.members }, (_, j) => portraitFor(portraits, i + 1, j)));
    assert.ok(isDeepStrictEqual(displayed, expected), "Confira nomes e bonecos da equipe no HUB");
    await preview("hub.png");
    await contents[2].executeJavaScript(`document.querySelector(".mode-tag").textContent = "PvP · Arena";
      document.querySelector("#hudStageWrap").setAttribute("aria-label", "ARENA PVP · Arena")`);
    await contents[3].executeJavaScript(`document.querySelector(".mode-tag").textContent = "Masmorra";
      document.querySelector("#stageInfo").insertAdjacentHTML("beforeend", '<button class="mini-stage">Masmorra Nível 7</button>');
      document.querySelector("#hudStageWrap").setAttribute("aria-label", "FORJA · Masmorra · Guardião")`);
    await contents[1].executeJavaScript(`document.querySelector(".xpm b").textContent = "medindo"`);
    await wait("medição inicial do XP", async () => (await activity(2))[2] === "Medindo…");
    await wait("troca de combate", async () => (await activity(3))[0] === "PvP · Arena" && (await activity(4))[0] === "Masmorra");
    assert.deepEqual(await activity(3), ["PvP · Arena", "", "—", "—"]);
    assert.deepEqual(await activity(4), ["Masmorra", "FORJA · Guardião · Nível 7", "—", "—"]);
    await contents[0].executeJavaScript(`document.body.insertAdjacentHTML("beforeend",
      '<div class="pt-egg raro"><i class="pt-have"><u>3</u></i></div>' +
      '<div class="pt-inc ok"></div><div class="pt-inc"></div><div class="pt-inc empty"></div>')`);
    await contents[0].executeJavaScript(`document.querySelector(".mode-tag").textContent = "Torre do Infinito";
      document.querySelector("#hudStageWrap").setAttribute("aria-label", "TORRE DO INFINITO Titã · Andar 14")`);
    profiles[0].eggs = "12";
    await checkIndicators();
    const tower = await activity(1);
    assert.equal(tower[0], "Torre do Infinito");
    assert.match(tower[1], /Andar 14/);
    assert.deepEqual(tower.slice(2), ["—", "—"]);
    await click('#tabs [data-slot="2"]');
    await mode("focus");
    assert.deepEqual(loads, [1, 3, 1, 1]);
    await click("#reload");
    await wait("recarga da segunda conta", () => loads[1] === 4 && loaded(2) && view(2).getVisible());
    assert.deepEqual(loads, [1, 4, 1, 1]);
    await click("#close");
    await wait("fechamento da segunda conta", () => contents[1].isDestroyed() && !view(2));
    await mode("hub");
    await click(row(2, "reopen"));
    await wait("reabertura da segunda conta", idle);
    assert.equal(await read(2), "2");
    await checkIndicators();
    view(2).webContents.emit("did-fail-load", {}, -106, "net::ERR_INTERNET_DISCONNECTED", game, true);
    await wait("erro na segunda conta", () => run(`document.querySelector('#tabs [data-slot="2"]').dataset.state === 'error'`));
    await checkConnected([1, 3, 4]);
    await wait("limpeza dos indicadores após falha", async () => {
      const data = (await indicators())[1];
      return data.members === 0 && Object.keys(profiles[1]).every(key => data[key] !== profiles[1][key]);
    }, 3000);
    await click(row(2, "reload"));
    await wait("recuperação da segunda conta", () => loads[1] === 6 && idle() &&
      run(`document.querySelector('#tabs [data-slot="2"]').dataset.state === 'open'`));
    await checkIndicators();
    for (const n of [1, 3, 4]) {
      assert.equal(view(n).webContents, contents[n - 1]);
      assert.equal(await read(n), String(n));
    }
    // Antes do login, um único save pode fornecer parte dos dados. Dois saves
    // sem perfil ativo deixam a linha sem valores, sem inferir qual conta é a certa.
    await contents[3].executeJavaScript(`{
      const title = document.querySelector('#title');
      title.hidden = false;
      document.body.replaceChildren(title);
      const game = JSON.parse(localStorage.getItem("valor-idle-save-v1:teste"));
      game.heroes = [{id:1,a:0,lv:5,r:1},{id:2,a:1,lv:6,r:2}];
      game.gold = 42;
      game.prog = {cur: 209, max: 355};
      game.rend = {209: {t: 120, x: 2100, g: 324}};
      game.frag = 0;
      game.chests = {branco:5,azul:2};
      game.dchests = [{}];
      localStorage.setItem("valor-idle-save-v1:teste", JSON.stringify(game));
    }`);
    Object.assign(profiles[3], { power: "—", gold: "42", dia: "—", frag: "0", chests: "8", eggs: "—" });
    await checkIndicators();
    await checkConnected([1, 2, 3]);
    assert.equal(await contents[3].executeJavaScript("window.entries"), 1, "Não entrar novamente após sair");
    await contents[0].executeJavaScript("document.querySelector('#modal').hidden=false;document.querySelector('#modal').className='';document.querySelector('#modalBox').className='outra-janela'");
    await click("#codes");
    await fillCode("TESTE2");
    await click("#redeem-all");
    await wait("resgate parcial", () => run("!document.querySelector('#code').disabled"));
    assert.deepEqual(await run("Array.from(document.querySelectorAll('#code-results span'), e => e.textContent)"),
      ["Feche a janela no jogo", "Já resgatado", "Código inválido", "Fora do jogo"]);
    assert.deepEqual(await contents[0].executeJavaScript("window.codes"), ["TESTE1"]);
    assert.deepEqual(await contents[3].executeJavaScript("window.codes"), ["TESTE1"]);
    await click("#dismiss");
    assert.match(await run("document.querySelector('#workspace section:last-child [role=status]').textContent"), /Save local/);
    assert.deepEqual(await activity(4), ["Campanha salva", "Difícil · Mundo 1 · Fase 10/10", "≈ 63.000", "≈ 9.720"]);
    await contents[3].executeJavaScript(`localStorage.setItem('valor-idle-save-v1:outro',
      localStorage.getItem('valor-idle-save-v1:teste'))`);
    Object.assign(profiles[3], { nick: "Conta #4", members: 0, gold: "—", frag: "—", inventory: "—", chests: "—" });
    await checkIndicators();
    await checkConnected([1, 2, 3]);
    assert.ok(await run("document.querySelector('section:last-child .activity').hidden"));
    assert.equal(await run("document.querySelector('section:last-child [role=status]').textContent"), "Fora do jogo");
    for (const n of slots) {
      await click(row(n, "close"));
      await wait("fechamento da conta " + n, () => !view(n));
    }
    await wait("quatro opções individuais na lista", () => run(`document.querySelectorAll(
      '#workspace > section[data-state="closed"] [data-action="reopen"]:not([hidden])').length === 4`));
    await mode("hub");
    await checkConnected([]);
    await preview("fechadas.png");
    assert.deepEqual(loads, [1, 6, 1, 1]);
    assert.equal(app.commandLine.hasSwitch("remote-debugging-port"), false);
    assert.equal(win.isVisible(), false);
    console.log("MANUAL_OK");
    app.quit();
  }).catch(error => { console.error(error); app.exit(1); });
}
