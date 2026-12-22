"use strict";

let sequence = 0;

// Uma consulta independente dos pedidos de resgate e automação. Uma aba
// travada ou em recarga não deve bloquear o cartão das demais contas.
async function readAccounts(accounts, game) {
  const rows = await Promise.all([1, 2, 3, 4].map(async slot => {
    const account = accounts.get(slot);
    if (!account?.inGame || account.state !== "open" || !account.nick) return;
    const { nick, view } = account;
    const wc = view.webContents;
    if (wc.isDestroyed() || !wc.getURL().startsWith(game)) return;
    const frame = wc.mainFrame, ipc = wc.ipc;
    const current = () => accounts.get(slot) === account && account.inGame &&
      account.state === "open" && account.nick === nick && !wc.isDestroyed() &&
      wc.mainFrame === frame && wc.getURL().startsWith(game);
    const info = await new Promise(resolve => {
      const id = ++sequence;
      const timer = setTimeout(cancel, 2000);
      function finish(value) {
        clearTimeout(timer);
        ipc.removeListener("hub:discord-result", receive);
        wc.removeListener("destroyed", cancel);
        wc.removeListener("did-navigate", cancel);
        resolve(value);
      }
      function cancel() { finish(null); }
      function receive(event, reply, value) {
        if (reply === id && event.senderFrame === frame) finish(value);
      }
      wc.once("destroyed", cancel);
      wc.once("did-navigate", cancel);
      ipc.on("hub:discord-result", receive);
      try { wc.send("hub:discord-read", id); } catch { cancel(); }
    });
    if (info?.nick === nick && !info.saved) return { slot, info, current };
  }));
  // Confira de novo depois da última resposta. Nesse intervalo uma conta
  // mais rápida já pode ter saído do jogo ou trocado de usuário.
  return new Map(rows.filter(row => row?.current()).map(({ slot, info }) => [slot, info]));
}

module.exports = { readAccounts };
