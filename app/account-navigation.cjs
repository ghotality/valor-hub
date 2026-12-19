const allowedOrigins = new Set([
  "https://valoridle.com.br",
  "https://valor-idle.firebaseapp.com",
  "https://accounts.google.com",
]);

function isAllowed(url) {
  const target = URL.parse(url);
  return target?.protocol === "https:" && !target.username && !target.password &&
    allowedOrigins.has(target.origin);
}

function restrictAccountNavigation(contents, popupOptions) {
  contents.setWindowOpenHandler(({ url }) => isAllowed(url)
    ? { action: "allow", overrideBrowserWindowOptions: popupOptions }
    : { action: "deny" });

  contents.on("will-navigate", event => {
    if (!isAllowed(event.url)) event.preventDefault();
  });
  contents.on("will-redirect", event => {
    if (event.isMainFrame && !isAllowed(event.url)) event.preventDefault();
  });
  contents.on("did-create-window", popup => {
    restrictAccountNavigation(popup.webContents, popupOptions);
  });
}

module.exports = { restrictAccountNavigation };
