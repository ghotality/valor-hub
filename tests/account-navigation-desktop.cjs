const assert = require("node:assert/strict");
const { once } = require("node:events");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

if (!process.versions.electron) {
  const { spawnSync } = require("node:child_process");
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), "vi-navigation-"));
  try {
    const child = spawnSync(require("../app/node_modules/electron"),
      ["--user-data-dir=" + profile, __filename],
      { windowsHide: true, timeout: 15000, encoding: "utf8" });
    assert.equal(child.status, 0, child.error?.message || child.stderr + child.stdout);
    assert.match(child.stdout, /ACCOUNT_NAVIGATION_OK/);
    console.log("Navegação das contas OK");
  } finally {
    fs.rmSync(profile, { recursive: true, force: true, maxRetries: 5 });
  }
} else {
  const { app, BrowserWindow, session } = require("electron");
  const { restrictAccountNavigation } = require("../app/account-navigation.cjs");
  const game = "https://valoridle.com.br/";
  const firebase = "https://valor-idle.firebaseapp.com/__/auth/handler";
  const google = "https://accounts.google.com/";
  const googleReturn = google + "oauth-return";
  const firebaseReturn = firebase + "?test=return";
  const external = "https://example.invalid/";
  const blockedRedirect = game + "redirect-external";

  app.whenReady().then(async () => {
    const partition = "navigation-test";
    const ses = session.fromPartition(partition);
    const requests = [];
    ses.protocol.handle("https", request => {
      const url = request.url;
      requests.push(url);
      if (url === firebase) return Response.redirect(google);
      if (url === googleReturn) return Response.redirect(firebaseReturn);
      if (url === blockedRedirect) return Response.redirect(external);
      return new Response("<title>Navigation test</title>", {
        headers: { "Content-Type": "text/html" },
      });
    });
    const options = { show: false, webPreferences: { partition } };
    const window = new BrowserWindow(options);
    const contents = window.webContents;
    restrictAccountNavigation(contents, options);
    await contents.loadURL(game);

    const open = (source, url) => source.executeJavaScript(
      `window.open(${JSON.stringify(url)}) !== null`, true);
    for (const url of [external, "http://valoridle.com.br/", "https://valoridle.com.br:444/"]) {
      assert.equal(await open(contents, url), false);
    }
    assert.equal(BrowserWindow.getAllWindows().length, 1);

    const popupCreated = once(contents, "did-create-window");
    assert.equal(await open(contents, firebase), true);
    const [popup] = await popupCreated;
    const login = popup.webContents;
    if (login.getURL() !== google || login.isLoading()) await once(login, "did-finish-load");
    assert.equal(login.getURL(), google);
    assert.equal(login.session, ses);
    assert.deepEqual(requests.filter(url => !url.endsWith("/favicon.ico")), [game, firebase, google]);
    assert.equal(await open(login, external), false);

    for (const [source, current] of [[contents, game], [login, google]]) {
      const navigate = url => source.executeJavaScript(
        `setTimeout(() => location.href = ${JSON.stringify(url)}, 0)`);
      const navigation = once(source, "will-navigate");
      await navigate(external);
      const [event] = await navigation;
      assert.equal(event.defaultPrevented, true);
      assert.equal(source.getURL(), current);

      const redirect = once(source, "will-redirect");
      await navigate(blockedRedirect);
      const [redirectEvent] = await redirect;
      assert.equal(redirectEvent.url, external);
      assert.equal(redirectEvent.defaultPrevented, true);
      assert.equal(source.getURL(), current);
    }
    assert.ok(!requests.includes(external));
    const finished = once(login, "did-finish-load");
    await login.executeJavaScript(`setTimeout(() => location.href = ${JSON.stringify(googleReturn)}, 0)`);
    await finished;
    assert.equal(login.getURL(), firebaseReturn);
    console.log("ACCOUNT_NAVIGATION_OK");
    app.exit();
  }).catch(error => {
    console.error(error);
    app.exit(1);
  });
}
