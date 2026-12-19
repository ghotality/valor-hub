// Uma instância por página de jogo. Sem Node, IPC ou acesso a outras contas.
function createCampaign(c) {
  "use strict";
  const minute = 60000;
  const modifiers = { goldGain: 1, xpGain: 1, petGold: 1, petXp: 1, petMs: 1 };
  // Pares de campanha e alternativas de chefe da v1, por identificador do agente.
  const BIS_SKILLS_PUSH = {
    lotus: [1, 3],
    ramos: [4, 3],
    brisa: [3, 2],
    vespera: [2, 0],
    faisca: [1, 2],
    bastiao: [0, 1],
    abalo: [0, 1],
    mare: [2, 1],
    vigia: [0, 1],
    torque: [0, 1],
    corrupt: [1, 3],
    karen: [4, 0],
    koda: [4, 2],
    naja: [4, 3],
    ellie: [1, 0],
    zora: [0, 2],
  };
  const BOSS_SKILLS = { ...BIS_SKILLS_PUSH, ramos: [4, 1], karen: [1, 2] };
  const BOSS_ALTERNATIVES = {
    karen: [[1, 3], [4, 0]], ramos: [[4, 3], [1, 3]], lotus: [[1, 2]],
    naja: [[4, 1]], brisa: [[0, 3]], vespera: [[3, 2]], abalo: [[0, 4]],
    vigia: [[2, 3], [0, 2]], mare: [[1, 2]], koda: [[0, 4]],
    ellie: [[1, 2], [1, 3], [1, 4]], zora: [[4, 2], [0, 1], [0, 3]],
  };
  const agent = h => c.AGENTS[h.a];
  const role = h => agent(h).role;
  const power = h => c.heroCalc(h).power;
  const clone = h => ({ ...h, eq: { ...h.eq }, ab: [...h.ab] });
  const preset = (team, pairs) => team.map(h => ({ ...h, ab: pairs[agent(h).id] || h.ab }));
  const signature = team => JSON.stringify(team.map(h => [h.id, h.a, h.ab, h.eq, h.pt, h.r]));
  const snapshot = team => c.formationOrder(team).map(h => c.tpSnap(h, 1, modifiers));
  const idKey = team => team.map(h => h.id).sort().join(",");
  const wait = () => new Promise(resolve => setTimeout(resolve, 12));

  // Duas passadas para considerar os bônus de conjunto. Em cada slot, distribua
  // cada item uma única vez. A máscara representa os heróis já atendidos.
  function equipPlan(state, team) {
    const items = c.itemMap();
    const owners = new Map();
    for (const hero of state.heroes) {
      for (const id of Object.values(hero.eq || {})) if (id) owners.set(id, hero);
    }
    for (let pass = 0; pass < 2; pass++) {
      for (const slot of c.SLOTS) {
        const free = team.filter(h => !items.get(h.eq[slot])?.pn);
        if (!free.length) continue;
        const pool = state.items.filter(it => it.s === slot && !it.pn && !owners.get(it.id)?.ex);
        if (!pool.length) continue;
        const bare = free.map(h => {
          const eq = { ...h.eq };
          delete eq[slot];
          return power({ ...h, eq });
        });
        const current = free.reduce((total, h, i) => total + power(h) - bare[i], 0);
        const plans = Array(1 << free.length);
        plans[0] = { gain: 0, ids: [] };
        for (const it of pool) {
          const gains = free.map((h, i) => power({ ...h, eq: { ...h.eq, [slot]: it.id } }) - bare[i]);
          // Máscaras em ordem decrescente evitam reusar o item nesta rodada.
          for (let mask = plans.length - 1; mask >= 0; mask--) {
            const plan = plans[mask];
            if (!plan) continue;
            for (let i = 0; i < free.length; i++) {
              const next = mask | (1 << i);
              if (next === mask || gains[i] <= 0) continue;
              const gain = plan.gain + gains[i];
              if (plans[next]?.gain >= gain) continue;
              const ids = plan.ids.slice();
              ids[i] = it.id;
              plans[next] = { gain, ids };
            }
          }
        }
        const best = plans.reduce((a, b) => a.gain >= b.gain ? a : b);
        if (best.gain <= current + .5) continue;
        free.forEach((h, i) => {
          if (best.ids[i]) h.eq[slot] = best.ids[i];
          else if (best.ids.includes(h.eq[slot])) delete h.eq[slot];
        });
      }
    }
    return team;
  }

  function lineups(state, party) {
    const ref = Math.max(...state.heroes.map(h => h.lv));
    const average = party.reduce((n, h) => n + h.lv, 0) / party.length;
    const roster = state.heroes.filter(h => !h.ex && agent(h) && !agent(h).pre).map(h => {
      const behind = !state.party.includes(h.id) && average >= 15 && h.lv <= average - 10;
      return { h, score: power({ ...h, eq: {}, lv: ref }) / (behind ? 1.15 : 1) };
    }).sort((a, b) => b.score - a.score || b.h.r - a.h.r || b.h.lv - a.h.lv).map(x => x.h);
    const distinct = roster.filter((h, i) => roster.findIndex(x => x.a === h.a) === i);
    const size = Math.min(5, roster.length);
    const pool = distinct.length >= size ? distinct : roster;
    const chosen = [];
    for (const target of ["tank", "healer", "dps"]) {
      const hero = pool.find(h => role(h) === target);
      if (hero) chosen.push(hero);
    }
    for (const h of pool) if (chosen.length < size && !chosen.includes(h)) chosen.push(h);
    const candidates = new Map();
    const add = team => {
      if (team.length === size && new Set(team.map(h => h.id)).size === size &&
          new Set(team.map(h => h.a)).size >= Math.min(size, distinct.length)) {
        candidates.set(idKey(team), team);
      }
    };
    add(party);
    add(chosen);
    add(pool.slice(0, size));
    for (const names of [
      ["lotus", "brisa", "abalo", "koda", "zora"],
      ["lotus", "vespera", "abalo", "koda", "zora"],
      ["vespera", "abalo", "mare", "koda", "zora"],
    ]) {
      const team = names.map(name => distinct.find(h => agent(h).id === name));
      if (team.every(Boolean)) add(team);
    }
    for (const next of roster) {
      if (party.includes(next)) continue;
      const same = party.find(h => h.a === next.a);
      const out = same || party.filter(h => role(h) === role(next)).sort((a, b) => power(a) - power(b))[0];
      if (out) add(party.map(h => h === out ? next : h));
      if (candidates.size >= 24) break;
    }
    return [...candidates.values()];
  }

  function keyOf(state) {
    return JSON.stringify([Math.floor(state.prog.max / 10), state.party,
      state.heroes.map(h => [h.id, h.a, h.r, h.ab, h.eq, h.pt, h.ex, h.b, state.party.includes(h.id) ? 0 : h.lv]),
      state.items.map(it => [it.id, it.s, it.eq, it.rf, it.pn])]);
  }

  // O motor do próprio jogo simula as cópias. Ceda tempo entre lotes e
  // descarte decisões se a conta, a equipe ou o modo de jogo mudar.
  const cancelledError = Error("Simulação cancelada");
  function trials(cancelled) {
    let last = performance.now();
    return async (team, stage, runs, seed) => {
      const snaps = snapshot(team);
      let wins = 0, time = 0, xp = 0, loss = 0;
      for (let i = 0; i < runs; i++) {
        if (performance.now() - last > 8) {
          await wait();
          last = performance.now();
        }
        if (cancelled()) throw cancelledError;
        const fight = c.campSim(snaps, seed + i * 7919, stage);
        const seconds = fight.d ?? fight.t;
        if (![0, 1, true, false].includes(fight.win) || !Number.isFinite(seconds) ||
            seconds <= 0 || !Number.isFinite(fight.x)) throw Error("Combate inválido");
        wins += Number(fight.win);
        time += seconds;
        xp += fight.x;
        if (!fight.win) loss += seconds;
      }
      return { team, stage, chance: wins / runs, seconds: time / runs,
        cost: wins ? time / wins : Infinity, loss: loss / Math.max(1, runs - wins), rate: xp * 3600 / time };
    };
  }

  async function chooseTeam(state, party, simulate, cancelled) {
    const stage = Math.floor(state.prog.max / 10) * 10 + 9;
    const options = new Map();
    const add = team => {
      const key = signature(team);
      if (!options.has(key)) options.set(key, team);
    };
    const current = party.map(clone);
    const groups = lineups(state, party);
    if (!groups.length) return null;
    if (party.length < 5) {
      const team = equipPlan(state, groups[0].map(clone));
      return { team: preset(team, BOSS_SKILLS), stage };
    }
    add(current);
    for (const lineup of groups) {
      // Evite travar o painel ao distribuir um inventário cheio entre várias formações.
      if (options.size > 1) await wait();
      if (cancelled()) throw cancelledError;
      const team = equipPlan(state, lineup.map(clone));
      const base = preset(team, BOSS_SKILLS);
      add(base);
      if (idKey(team) === idKey(party)) {
        add(team);
        add(preset(team, BIS_SKILLS_PUSH));
        for (const h of base) {
          const id = agent(h).id;
          for (const pair of BOSS_ALTERNATIVES[id] || []) add(preset(base, { [id]: pair }));
        }
      }
    }
    const order = (a, b) => b.chance - a.chance || a.cost - b.cost;
    const scores = [];
    for (const team of options.values()) scores.push(await simulate(team, stage, 3, 15313));
    const shortlist = scores.sort(order).slice(0, 5);
    const checked = new Map();
    function confirm(team) {
      const key = signature(team);
      if (!checked.has(key)) checked.set(key, simulate(team, stage, 20, 582771));
      return checked.get(key);
    }
    const original = await confirm(current);
    let best = original;
    for (const row of shortlist) {
      if (row.team === current) continue;
      const candidate = await confirm(row.team);
      if (candidate.chance > best.chance || candidate.cost < best.cost * .95 &&
          candidate.chance === best.chance) best = candidate;
    }
    // Sem diferença mensurável entre as formações, mantenha os titulares
    // e aplique os pares de campanha e a distribuição de itens disponíveis.
    if (best === original) {
      const equipped = equipPlan(state, current.map(clone));
      const base = preset(equipped, BOSS_SKILLS);
      for (const team of [base, equipped]) {
        if (signature(team) === signature(current)) continue;
        const check = await confirm(team);
        if (check.chance >= original.chance && check.cost <= original.cost * 1.05) return check;
      }
    }
    return best;
  }

  function applyTeam(state, team) {
    const heroes = team.map(h => state.heroes.find(x => x.id === h.id && x.a === h.a));
    if (heroes.some(h => !h || h.ex)) return;
    const items = c.itemMap();
    const moves = [];
    for (const [i, hero] of heroes.entries()) {
      for (const slot of c.SLOTS) {
        const id = team[i].eq[slot];
        if (!id || id === hero.eq[slot]) continue;
        const item = items.get(id);
        if (!item || item.pn || item.s !== slot || items.get(hero.eq[slot])?.pn) return;
        moves.push([hero, item]);
      }
    }
    const swap = idKey(c.partyHeroes()) !== idKey(heroes);
    if (!swap && !moves.length && heroes.every((h, i) => String(h.ab) === String(team[i].ab))) return;
    if (swap) state.party = Array.from({ length: 5 }, (_, i) => heroes[i]?.id ?? null);
    heroes.forEach((h, i) => { h.ab = team[i].ab.slice(); });
    for (const [hero, item] of moves) c.equipItem(hero, item);
    c.onPartyChanged();
    c.uiDirty("items");
    c.saveLocal();
    c.renderPartyBar();
    c.renderTop();
    c.renderPanel();
  }

  // Intervalos da v1. Uma simulação ruim sozinha nunca inicia o farm.
  function bossPlan(chance, seconds, zeros) {
    if (!Number.isFinite(chance)) return { attempts: 2, minutes: 15 };
    if (chance < .10) {
      return { attempts: 1, minutes: chance === 0 ? Math.min(60, 30 + 15 * zeros) : 25 };
    }
    const expensive = seconds > 180 && chance < .5;
    const attempts = expensive ? (chance < .25 ? 1 : 2) : (chance >= .25 && chance < .5 ? 4 : 3);
    const minutes = chance >= .8 ? 2 : chance >= .5 ? 6 : chance >= .25 ? 10 : 15;
    const limit = seconds > 0 ? Math.max(1, Math.floor(720 / seconds)) : attempts;
    return { attempts: Math.min(attempts, limit), minutes };
  }

  const eligible = stage => Number.isInteger(stage) && stage % 10 === 9 && c.bossWorthy(stage);
  function chestReady(state) {
    const until = state.cd?.dourado;
    if (!Number.isFinite(until)) return false;
    return until > 1e11 ? c.srvNow() >= until + c.CHESTS.dourado.cd * 1000 : state.play >= until;
  }

  async function chooseFarm(party, max, simulate) {
    const rows = [];
    const multiplier = c.campRwMul("xp", c.campRwOfGame());
    if (!(multiplier > 0 && Number.isFinite(multiplier))) throw Error("Bônus de XP inválido");
    async function sample(stage, count) {
      const result = await simulate(party, stage, count, 1000 + stage * 17);
      return { stage, count, chance: result.chance,
        rate: result.rate * multiplier * c.xpFrontMul(stage, max) };
    }
    for (let stage = 0; stage < max; stage++) rows.push(await sample(stage, 5));
    const order = (a, b) => Number(b.chance >= .8) - Number(a.chance >= .8) ||
      b.rate - a.rate || b.chance - a.chance;
    for (;;) {
      const ranked = rows.filter(r => r.chance && r.rate > 0).sort(order);
      const golden = ranked.find(r => r.chance >= .8 && eligible(r.stage));
      const leaders = new Set([...ranked.slice(0, 5), golden]);
      const pending = [...leaders].filter(r => r && r.count < 20);
      if (!pending.length) {
        if (!ranked.length) return null;
        const best = ranked[0];
        return { stage: best.stage, golden: golden?.stage,
          alternatives: ranked.slice(1, 5).filter(r => r.chance >= .8).map(r => r.stage) };
      }
      for (const row of pending) rows[row.stage] = await sample(row.stage, 20);
    }
  }

  function move(state, stage, advance) {
    if (!Number.isInteger(stage) || stage < 0 || stage > state.prog.max) return;
    const p = state.prog;
    if (p.cur === stage && !!p.auto === advance && !p.farm) return;
    p.cur = stage;
    p.auto = advance;
    p.farm = 0;
    c.xpmReset();
    c.campCmd();
    c.startBattle("campaign");
    c.renderPanel();
    c.renderTop();
  }

  let owner, flags, timer, busy = false, generation = 0, plan, retryAfter = 0;
  let progress;
  function reset(max, team) {
    progress = { max, party: signature(team), losses: 0, engaged: false, last: null, zeros: 0, farm: null };
  }
  function farmTick(state, battle, farm, now) {
    const p = state.prog;
    const ready = chestReady(state);
    const outcome = battle !== farm.last && battle.result;
    const fighting = !battle.result && battle.time > 8 && !p.farm;
    if (farm.hunt) {
      if (!ready || outcome || p.farm || now >= farm.hunt || !eligible(farm.golden)) {
        farm.hunt = 0;
        farm.nextChest = ready ? now + 5 * minute : 0;
        move(state, farm.stage, false);
      }
      return;
    }
    if (battle.s === farm.stage && outcome) {
      farm.last = battle;
      farm.losses = outcome === "lose" ? farm.losses + 1 : 0;
      if (farm.losses >= 2 && farm.alternatives.length) {
        if (farm.golden === farm.stage) farm.golden = null;
        farm.stage = farm.alternatives.shift();
        farm.losses = 0;
      }
    }
    if (fighting && battle === farm.waitFor && battle.time < (battle.limit || 600)) return;
    if (!fighting && ready && now >= farm.nextChest && !eligible(farm.stage) && eligible(farm.golden)) {
      farm.last = battle;
      farm.hunt = now + 11 * minute;
      move(state, farm.golden, false);
    } else move(state, farm.stage, false);
  }

  async function advance(state, battle, simulate, stale) {
    const { max, cur, auto, farm } = state.prog;
    const now = Date.now();
    const track = progress;
    if (track.farm) {
      const f = track.farm;
      if (now < f.retryAt && !(f.power > 0 && c.partyPower() >= f.power * 1.05)) {
        // O relógio e o resultado da luta são consultados continuamente.
        // Só refaça a varredura se ainda houver tempo útil antes da próxima tentativa.
        if (!f.hunt && now >= f.reviewAt && f.retryAt - now > minute &&
            !(chestReady(state) && eligible(f.golden) && !eligible(f.stage) && now >= f.nextChest)) {
          const updated = await chooseFarm(c.partyHeroes().map(clone), max, simulate);
          if (stale() || Date.now() >= f.retryAt) return;
          if (updated) Object.assign(f, updated, { losses: 0, waitFor: c.battle() });
          f.reviewAt = Date.now() + 5 * minute;
        }
        return farmTick(state, c.battle(), f, Date.now());
      }
      track.farm = null;
      track.losses = 0;
      track.engaged = false;
      track.last = battle;
      move(state, max, true);
      return;
    }

    const atMax = battle.s === max;
    if (atMax && battle.result === "win") {
      track.engaged = false;
      track.losses = 0;
      return;
    }
    if (battle !== track.last && ((atMax && battle.result === "lose") ||
        (track.engaged && (cur < max || farm > 0)))) {
      track.last = battle;
      track.engaged = false;
      track.losses++;
    }
    if (atMax && !battle.result && !farm) track.engaged = true;
    if (track.losses && max > 0) {
      const boss = max % 10 === 9;
      if (boss && !track.forecast) {
        track.forecast = plan?.stage === max && plan.chance != null ? plan :
          await simulate(c.partyHeroes(), max, 20, 582771);
      }
      if (stale()) return;
      const chance = track.forecast?.chance;
      const policy = boss ? bossPlan(chance, track.forecast.loss, track.zeros) :
        { attempts: 3, minutes: 8 };
      if (track.losses >= policy.attempts) {
        const result = await chooseFarm(c.partyHeroes().map(clone), max, simulate);
        if (stale() || c.battle()?.s === max && c.battle()?.result === "win") return;
        if (result) {
          track.zeros = chance === 0 ? track.zeros + 1 : 0;
          track.forecast = null;
          track.farm = { ...result, power: c.partyPower(), retryAt: Date.now() + policy.minutes * minute,
            reviewAt: Date.now() + 5 * minute, losses: 0, nextChest: 0, waitFor: c.battle(), last: c.battle() };
          farmTick(state, c.battle(), track.farm, Date.now());
          return;
        }
        track.losses = 0;
      }
    }
    // Aguardar a confirmação da próxima luta evita reiniciar o combate em loop.
    if (stale() || (auto && !farm && cur < max && battle.s === cur && !battle.result)) return;
    move(state, max, true);
  }

  function identity() {
    const s = c.state();
    if (!s || !c.ready() || !c.nick() || s.sleep || !s.prog || !s.heroes?.length) return null;
    return c.account() + ":" + c.nick();
  }
  const inCampaign = () => c.battle()?.mode === "campaign" && !c.battle().opt?.hold &&
    !c.paused() && identity() === owner;
  async function tick() {
    if (busy || !flags || (!flags.team && !flags.farm) || Date.now() < retryAfter) return;
    busy = true;
    try {
      if (!inCampaign()) return;
      const state = c.state(), party = c.partyHeroes(), max = state.prog.max;
      if (!party.length || party.some(h => h.ex) || !Number.isInteger(max) || max < 0 || max >= 2000) return;
      const version = generation;
      const key = flags.team ? keyOf(state) : signature(party);
      const cancelled = () => generation !== version || !inCampaign() || c.state() !== state || state.prog.max !== max;
      const stale = () => cancelled() || (flags.team ? keyOf(state) : signature(c.partyHeroes())) !== key;
      const simulate = trials(cancelled);
      if (progress?.max !== max) reset(max, party);
      if (progress.party !== signature(party)) {
        // Uma troca manual ou automática não reinicia a espera do chefe.
        if (progress.farm) {
          progress.party = signature(party);
          progress.farm.reviewAt = 0;
        } else reset(max, party);
      }
      const now = Date.now();
      if (flags.team && (plan?.key !== key || now - plan.at >= 10 * minute ||
          Math.abs(c.partyPower() - plan.power) >= Math.max(1, plan.power * .05))) {
        const result = await chooseTeam(state, party, simulate, cancelled);
        if (stale() || !result) return;
        const previous = signature(party);
        applyTeam(state, result.team);
        plan = { key: keyOf(state), power: c.partyPower(), at: Date.now(), stage: result.stage,
          chance: result.chance, loss: result.loss };
        if (previous !== signature(c.partyHeroes())) return;
      }
      if (flags.farm && !stale()) await advance(state, c.battle(), simulate, stale);
    } catch (error) {
      if (error !== cancelledError) {
        retryAfter = Date.now() + 30000;
        console.warn("Valor HUB: campanha indisponível, nova tentativa em 30 s.", error.message);
      }
    } finally { busy = false; }
  }

  function sync(nick, key, enabled) {
    const next = nick && nick === c.nick() ? identity() : null;
    if (owner !== next) {
      generation++;
      clearInterval(timer);
      timer = owner = flags = progress = plan = null;
      retryAfter = 0;
      if (!next) return null;
      owner = next;
      let saved;
      try { saved = JSON.parse(localStorage.getItem("valor-hub:campaign:" + owner)); } catch {}
      flags = { team: saved?.team === true, farm: saved?.farm === true };
    }
    if (!flags) return null;
    if ((key === "team" || key === "farm") && typeof enabled === "boolean" && flags[key] !== enabled) {
      generation++;
      flags[key] = enabled;
      if (key === "team") plan = null;
      else progress = null;
      retryAfter = 0;
      try { localStorage.setItem("valor-hub:campaign:" + owner, JSON.stringify(flags)); } catch {}
    }
    if (flags.team || flags.farm) {
      if (!timer) timer = setInterval(tick, 1000);
    } else if (timer) {
      clearInterval(timer);
      timer = null;
    }
    return { ...flags };
  }
  return { sync, tick };
}

// O cliente carrega o jogo em uma função fechada. Instale o adaptador uma vez,
// no mesmo contexto do jogo, sem expor o save, as credenciais ou APIs do Electron.
function installCampaign(controller) {
  const original = Node.prototype.appendChild;
  function append(node) {
    if (node?.tagName === "SCRIPT" && !node.src) {
      const source = node.textContent;
      if (source.startsWith("(function () {") && source.includes("valor-idle-save-v1") &&
          source.includes("function campSim(") && source.trimEnd().endsWith("})();")) {
        Node.prototype.appendChild = original;
        const index = source.lastIndexOf("})();");
        const adapter = `
;try {
  const api = {
    state: () => S, battle: () => B, itemMap: () => itemMap,
    nick: () => S && profNick(), account: () => acctKey(),
    ready: () => GAME_READY() && !(typeof SESS !== "undefined" && SESS.dead),
    paused: () => UI.preview || modalOpen() || (typeof UPD !== "undefined" && !!UPD.want),
    AGENTS, SLOTS, CHESTS, partyHeroes, partyPower, heroCalc, formationOrder, tpSnap,
    campSim, campRwMul, campRwOfGame, xpFrontMul, equipItem, onPartyChanged: () => onPartyChanged(),
    saveLocal, uiDirty, renderPartyBar, renderTop, renderPanel, bossWorthy,
    srvNow, xpmReset, campCmd, startBattle
  };
  if (api.SLOTS.join(",") === "arma,habilidade,mouse,mousepad,teclado,idolo" &&
      api.AGENTS.every(a => a.id && a.role) && api.CHESTS.dourado.cd > 0) {
    const campaign = (${controller})(api);
    Object.defineProperty(window, "__valorHubCampaign", { value: campaign.sync });
  }
} catch { console.warn("Valor HUB: versão da campanha incompatível."); }
`;
        node.textContent = source.slice(0, index) + adapter + source.slice(index);
      }
    }
    return original.call(this, node);
  }
  Node.prototype.appendChild = append;
}

if (typeof window === "undefined") {
  module.exports = { createCampaign };
} else if (window.top === window && location.origin === "https://valoridle.com.br") {
  const { contextBridge } = require("electron");
  contextBridge.executeInMainWorld({ func: installCampaign, args: [createCampaign.toString()] });
}
