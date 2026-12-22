// Uma instância por página de jogo. Sem Node, IPC ou acesso a outras contas.
function createCampaign(c) {
  "use strict";
  const minute = 60000;
  const teamInterval = 10 * minute;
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
  const preset = (team, pairs) => team.map(h => {
    const ab = pairs[agent(h).id];
    return ab && validPair(h, ab) ? { ...h, ab } : h;
  });
  const signature = team => JSON.stringify(team.map(h => [h.id, h.a, h.ab, h.eq, h.pt, h.r]));
  const snapshot = team => c.formationOrder(team).map(h => c.tpSnap(h, 1, modifiers));
  const idKey = team => team.map(h => h.id).sort().join(",");

  // Uma fatia por conta. O agendamento é cooperativo, inclusive com a aba oculta.
  // Um único combate do jogo é síncrono e pode ultrapassar a fatia.
  let lane = 0;
  const wait = () => {
    const delay = lane ? 8 + ((lane - 1) * 6 + 24 - (Date.now() + 8) % 24) % 24 : 12;
    return new Promise(resolve => setTimeout(resolve, delay));
  };
  function protectedItems(state) {
    const used = new Set();
    for (const table of [state.twEq, state.paEq, state.pdEq]) {
      for (const eq of Object.values(table || {})) for (const id of Object.values(eq || {})) if (id) used.add(id);
    }
    return used;
  }
  const usablePet = p => !!p && !p.pn && !c.petBad?.(p);
  // Alocação única por pet, com uma máscara de vagas. Só a maior linha de XP conta.
  async function petsFor(state, team, farm, cancelled, pause = wait) {
    if (!state.pets || !team.length || team.length > 5) return team;
    const reserved = new Set(state.heroes.filter(h => h.ex || !team.some(x => x.id === h.id)).map(h => h.pt));
    if (team.some(h => h.pt && !usablePet(state.pets[h.pt]))) return team;
    const pets = Object.entries(state.pets).filter(([id, p]) => !reserved.has(id) && usablePet(p));
    const xp = p => p.ln?.includes("xp") ? c.PET?.SC?.[p.r] ?? p.r + 1 : 0;
    const highest = farm ? Math.max(0, ...pets.map(([, p]) => xp(p))) : 0;
    if (!pets.length || (farm && !highest)) return team;
    const bonus = 1 << team.length;
    const base = team.map(h => Math.max(1, power({ ...h, pt: "" })));
    const dp = new Map([[0, { score: 0, ids: [] }]]);
    let last = performance.now();
    for (const [id, p] of pets) {
      if (performance.now() - last >= (pause === wait ? 4 : 2)) {
        await pause();
        if (cancelled()) throw cancelledError;
        last = performance.now();
      }
      const bit = highest && xp(p) === highest ? bonus : 0;
      const gain = team.map((h, i) => power({ ...h, pt: id }) / base[i] + (id === h.pt ? 1e-8 : 0));
      for (const [mask, row] of [...dp]) {
        for (let i = 0; i < team.length; i++) {
          if (mask & (1 << i)) continue;
          const next = mask | bit | (1 << i), score = row.score + gain[i];
          if (dp.get(next)?.score >= score) continue;
          const ids = row.ids.slice();
          ids[i] = id;
          dp.set(next, { score, ids });
        }
      }
    }
    let best;
    for (const [key, row] of dp) {
      if ((!highest || (key & bonus)) && (!best || row.score > best.score)) best = row;
    }
    return best ? team.map((h, i) => ({ ...h, pt: best.ids[i] })) : team;
  }

  // Separe as peças livres uma vez por análise. O relógio do farm não lê a mochila.
  const line = (it, stat) => it?.idl?.find(v => v.k === stat)?.v || 0;
  function spareGear(state) {
    const blocked = protectedItems(state);
    for (const h of state.heroes) for (const id of Object.values(h.eq || {})) blocked.add(id);
    const best = {};
    for (const it of state.items) {
      if (it.eq || it.pn || blocked.has(it.id) || it.s !== "idolo") continue;
      for (const stat of ["xpGain", "bossDmg"]) {
        if (line(it, stat) > (best[stat]?.value || 0)) best[stat] = { id: it.id, value: line(it, stat) };
      }
    }
    return best;
  }
  function ringOptions(team, stat) {
    const spare = gearPool?.[stat];
    if (!spare) return [];
    const items = c.itemMap(), it = items.get(spare.id);
    if (!it || it.eq || it.pn || line(it, stat) !== spare.value) return [];
    if (stat === "xpGain" && team.some(h => line(items.get(h.eq.idolo), stat) >= spare.value)) return [];
    return team.flatMap((h, i) => {
      const previous = items.get(h.eq.idolo);
      if (previous?.pn || (!previous && !c.unequip) || line(previous, stat) >= spare.value) return [];
      return [team.map((v, j) => i === j ? { ...v, eq: { ...v.eq, idolo: it.id } } : v)];
    });
  }

  function wavePreset(c, team) {
    const ids = new Set(team.map(h => c.AGENTS[h.a]?.id));
    if (["abalo","brisa","corrupt","lotus","zora"].every(id => ids.has(id)))
      return { brisa:[3,2], corrupt:[2,1], lotus:[3,2] };
    if (["abalo","vespera","koda","vigia","lotus"].every(id => ids.has(id)))
      return { abalo:[0,1], vespera:[3,2], koda:[0,4], vigia:[1,3], lotus:[1,3] };
  }

  // Candidatos encontrados em testes pareados. Verifique de novo com as
  // fichas atuais. Nenhum perfil fixa habilidades ou exige trocar um herói.
  function pairedSkills(c,team,mode,stage) {
    const ids=new Set(team.map(h=>c.AGENTS[h.a]?.id));
    const has=(...names)=>names.every(id=>ids.has(id));
    if(has("abalo","brisa","corrupt","lotus","zora")){
      // A variante de Raga para ondas perde lutas contra chefes de farm.
      if(mode==="farm")return [{corrupt:[2,1],lotus:[3,2]},
        ...(Number.isInteger(stage) && stage%10!==9 ? [wavePreset(c,team)] : [])];
      if(mode==="boss"){
        const core={abalo:[0,1],corrupt:[1,3],lotus:[1,2],zora:[0,2]};
        return [{...core,brisa:[1,4]},{...core,brisa:[3,1]}];
      }
    }
    if(has("abalo","vespera","koda","vigia","lotus")){
      // Com Rey e Isa, o par de Koda muda a sobrevivência da equipe.
      // Compare com a formação anterior também nas ondas de farm.
      const core=wavePreset(c,team);
      const alternate={...core,koda:[1,0]};
      if(mode!=="boss")return [core,alternate];
      const shield={...core,koda:[4,1],lotus:[3,2]};
      return [core,alternate,{...alternate,abalo:[0,4]},
        {...shield,vespera:[1,3]},{...shield,vespera:[0,3]}];
    }
    if(has("mare","brisa","torque","lotus")){
      const core={brisa:[3,2],torque:[4,1],lotus:[1,3]};
      if(has("vespera"))return mode==="boss" ?
        [{...core,mare:[2,0],vespera:[0,3]},{...core,mare:[0,2],vespera:[0,3]},
          {...core,mare:[0,2],vespera:[0,3],lotus:[3,2]}] :
        [
          {...core,mare:[2,1],vespera:[2,0]},
          // Contra chefes de farm mantenha Proteção Real. A variante sem
          // escudo só entra na comparação de ondas comuns.
          ...(mode === "farm" && Number.isInteger(stage)
            ? [{...core,mare:[0,2],vespera:[2,3],lotus:stage % 10 === 9 ? [3,2] : [0,2]}] : []),
        ];
      if(mode==="boss"){
        if(has("ellie"))return [{...core,mare:[0,2],ellie:[0,2]}];
        if(has("koda"))return [{...core,mare:[2,0],koda:[0,4]},{...core,mare:[0,2],koda:[4,2]}];
        for(const [id,pair] of Object.entries({karen:[1,3],naja:[3,0],vigia:[2,3]})){
          if(has(id))return [{...core,mare:[2,0],[id]:pair}];
        }
      }
    }
    if(has("abalo","vigia","brisa","karen","lotus")){
      return mode==="boss" ?
        [{abalo:[4,1],brisa:[3,1],karen:[1,3],vigia:[1,3],lotus:[3,2]},
         {abalo:[4,3],brisa:[3,2],karen:[1,3],vigia:[1,3],lotus:[1,3]}] :
        [{abalo:[4,3],brisa:[4,1],karen:[0,1],vigia:[2,1],lotus:[1,2]},
         {abalo:[0,4],brisa:[1,4],karen:[0,2],vigia:[2,1],lotus:[4,2]}];
    }
    if(has("abalo","vigia","naja","koda","ramos")){
      return mode==="boss" ?
        [{abalo:[0,4],naja:[1,3],koda:[1,0],vigia:[1,3],ramos:[1,3]},
         {abalo:[0,4],naja:[0,2],koda:[4,1],vigia:[1,3],ramos:[1,3]}] :
        [{abalo:[1,3],naja:[2,0],koda:[0,4],vigia:[2,1],ramos:[1,3]}];
    }
    return [];
  }

  // Duas passadas para considerar os bônus de conjunto. Em cada slot, distribua
  // cada item uma única vez. A máscara representa os heróis já atendidos.
  async function equipPlan(state, team, cancelled, pause = wait) {
    let last = performance.now();
    const items = c.itemMap();
    const locked = protectedItems(state);
    const owners = new Map();
    for (const hero of state.heroes) {
      for (const id of Object.values(hero.eq || {})) if (id) owners.set(id, hero);
    }
    for (let pass = 0; pass < 2; pass++) {
      for (const slot of c.SLOTS) {
        const free = team.filter(h => !items.get(h.eq[slot])?.pn && !locked.has(h.eq[slot]));
        if (!free.length) continue;
        const pool = state.items.filter(it => it.s === slot && !it.pn && !locked.has(it.id) && !owners.get(it.id)?.ex);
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
          // Uma única formação com inventário cheio já pode ocupar vários quadros.
          if (performance.now() - last >= (pause === wait ? 4 : 2)) {
            await pause();
            if (cancelled()) throw cancelledError;
            last = performance.now();
          }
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

  async function lineups(state, party, cancelled) {
    const ref = Math.max(...state.heroes.map(h => h.lv));
    const average = party.reduce((n, h) => n + h.lv, 0) / party.length;
    let last = performance.now();
    const scored = [];
    for (const h of state.heroes) {
      if (h.ex || !agent(h) || agent(h).pre) continue;
      if (performance.now() - last >= 4) {
        await wait();
        if (cancelled()) throw cancelledError;
        last = performance.now();
      }
      const behind = !state.party.includes(h.id) && average >= 15 && h.lv <= average - 10;
      scored.push({ h, score: power({ ...h, eq: {}, lv: ref, pt: "" }) / (behind ? 1.15 : 1) });
    }
    const roster = scored.sort((a,b) => b.score - a.score || b.h.r - a.h.r || b.h.lv - a.h.lv).map(x => x.h);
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
    const extra = pool.filter(h => !state.party.includes(h.id) && !party.some(v => v.a === h.a));
    const flexible = party.filter(h => ["dps", "buffer", "debuffer"].includes(role(h)))
      .sort((a,b) => power(a) - power(b));
    if (extra.length >= 2 && flexible.length >= 2) {
      add(party.map(h => extra[flexible.slice(0, 2).indexOf(h)] || h));
    }
    for (const next of roster) {
      if (party.includes(next)) continue;
      const same = party.find(h => h.a === next.a);
      const out = same || party.filter(h => role(h) === role(next)).sort((a, b) => power(a) - power(b))[0];
      if (out) add(party.map(h => h === out ? next : h));
      if (!same && flexible.length && ["dps", "buffer", "debuffer"].includes(role(next))) {
        add(party.map(h => h === flexible[0] ? next : h));
      }
      if (candidates.size >= 10) break;
    }
    return [...candidates.values()].filter(t => t === party || t.some(h => role(h) === "dps") ||
      !roster.some(h => role(h) === "dps"));
  }

  function keyOf(state) {
    return JSON.stringify([Math.floor(state.prog.max / 10), state.party,
      state.heroes.map(h => [h.id, h.a, h.r, h.ab, h.eq, h.pt, h.ex, h.b, state.party.includes(h.id) ? 0 : h.lv]),
      state.items.map(it => [it.id, it.s, it.eq, it.rf, it.pn]), state.pets, state.twEq, state.paEq, state.pdEq]);
  }

  // O motor do próprio jogo simula as cópias. Ceda tempo entre lotes e
  // descarte decisões se a conta, a equipe ou o modo de jogo mudar.
  const cancelledError = Error("Simulação cancelada");
  function trials(cancelled, background) {
    let last = performance.now(), burst = 0;
    return async (team, stage, runs, seed) => {
      const snaps = snapshot(team);
      let wins = 0, time = 0, xp = 0, loss = 0, kills = 0, deaths = 0;
      const halves = [0, 0];
      for (let i = 0; i < runs; i++) {
        if (performance.now() - last >= (background ? 2 : 4) || (background ? burst >= 6 : lane && burst >= 8)) {
          await (background || wait)();
          burst = 0;
          last = performance.now();
        }
        if (!background && cancelled()) throw cancelledError;
        const fight = c.campSim(snaps, seed + i * 7919, stage);
        burst++;
        const seconds = fight.d ?? fight.t;
        if (![0, 1, true, false].includes(fight.win) || !Number.isFinite(seconds) ||
            seconds <= 0 || !Number.isFinite(fight.x)) throw Error("Combate inválido");
        if (fight.win) { wins++; halves[i < runs / 2 ? 0 : 1]++; }
        else loss += seconds;
        kills += fight.k || 0;
        deaths += fight.deaths || 0;
        time += seconds;
        xp += fight.x;
      }
      return { team, stage, wins, halves, kills, deaths, chance: wins / runs, seconds: time / runs,
        cost: wins ? time / wins : Infinity, loss: loss / Math.max(1, runs - wins), rate: xp * 3600 / time };
    };
  }

  function skillChoices(team, mode, stage) {
    const variants = pairedSkills(c, team, mode, stage);
    if (mode === "farm") {
      variants.push(BIS_SKILLS_PUSH, { vigia: [1, 2] }, { vigia: [1, 3], karen: [1, 4], brisa: [1, 3] },
        { vigia: [1, 4], koda: [0, 4] }, { brisa: [1, 2] }, { vigia: [1, 3], lotus: [1, 2] });
    } else {
      variants.push(BOSS_SKILLS, BIS_SKILLS_PUSH);
      for (const h of team) {
        const id = agent(h).id;
        for (const pair of BOSS_ALTERNATIVES[id] || []) variants.push({ [id]: pair });
      }
    }
    return variants.map(spec => preset(team, spec));
  }

  const rankBoss = (a, b) => b.wins - a.wins || b.kills - a.kills ||
    a.deaths - b.deaths || (a.wins ? a.cost - b.cost : b.seconds - a.seconds);
  const consistent = (a, b) => a.halves.every((n, i) => n >= b.halves[i]);
  const pace = (boss, wave) => boss.cost + 9 * wave.seconds;

  async function chooseTeam(state, party, simulate, cancelled) {
    const stage = Math.floor(state.prog.max / 10) * 10 + 9;
    const current = party.map(clone);
    if (lane) await wait();
    if (cancelled()) throw cancelledError;
    const groups = await lineups(state, party, cancelled);
    if (!groups.length) return null;
    if (party.length < 5) {
      const team = await equipPlan(state, groups[0].map(clone), cancelled);
      return { team: preset(await petsFor(state, team, false, cancelled), BOSS_SKILLS), stage };
    }
    // A projeção só prioriza comparações. Recalcule equipamentos e teste
    // o chefe e a onda anterior nos níveis reais antes de efetivar uma troca.
    const picks = new Map();
    if (projection?.boss === stage && projection.party === idKey(party)) {
      const ready = projection.rows.filter(row => row.level != null)
        .sort((a,b) => b.wins - a.wins || Number(b.sameLevel) - Number(a.sameLevel));
      for (const row of ready) {
        const next = state.heroes.find(h => h.id === row.id && h.a === row.a);
        if (!next || next.ex || agent(next)?.pre || !agent(next) || next.lv < row.level ||
            !validPair(next, row.skills) || party.some(h => h.id !== row.out && h.a === next.a)) continue;
        const candidate = party.map(h => h.id === row.out ? next : h);
        const key = idKey(candidate);
        if (!groups.some(team => idKey(team) === key)) groups.push(candidate);
        picks.set(key, row);
        if (picks.size === 2) break;
      }
    }
    const options = new Map(), priority = new Set();
    const currentKey = signature(current);
    const add = (team, important = false) => {
      const key = signature(team);
      if (key === currentKey) return;
      if (!options.has(key)) options.set(key, team);
      if (important) priority.add(key);
    };
    let equipped;
    for (const lineup of groups) {
      if (options.size) await wait();
      if (cancelled()) throw cancelledError;
      const geared = await equipPlan(state, lineup.map(clone), cancelled);
      const team = await petsFor(state, geared, false, cancelled);
      const base = preset(team, BOSS_SKILLS);
      add(base);
      const pick = picks.get(idKey(team));
      if (pick) add(base.map(h => h.id === pick.id ? { ...h, ab: pick.skills.slice() } : h));
      if (idKey(team) === idKey(party)) {
        equipped = team;
        add(team);
        add(geared);
        for (const spec of pairedSkills(c, team, "boss")) add(preset(team, spec), true);
        for (const variant of skillChoices(base, "boss", stage)) add(variant);
      } else {
        for (const spec of pairedSkills(c, team, "boss").slice(0, 2)) add(preset(team, spec));
      }
    }
    // Triagem barata. Reavalie as sinergias mesmo se as primeiras lutas empatarem em zero.
    const scores = [];
    for (const team of options.values()) scores.push(await simulate(team, stage, 3, 15313));
    const finalists = new Map();
    const counts = new Map();
    for (const row of scores.sort(rankBoss)) {
      const id = idKey(row.team);
      if ((counts.get(id) || 0) >= 2) continue;
      counts.set(id, (counts.get(id) || 0) + 1);
      finalists.set(signature(row.team), row.team);
      if (finalists.size === 4) break;
    }
    for (const key of priority) finalists.set(key, options.get(key));
    const gearKey = equipped && signature(equipped);
    const presetKey = equipped && signature(preset(equipped, BOSS_SKILLS));
    if (equipped) {
      for (const team of [preset(equipped, BOSS_SKILLS), equipped]) {
        if (signature(team) !== currentKey) finalists.set(signature(team), team);
      }
    }

    const original = await simulate(current, stage, 40, 582771);
    const wave = await simulate(current, stage - 1, 12, 1923763);
    let best = original, bestPace = pace(original, wave), bestRate = wave.rate;
    let fallback;
    for (const [key, team] of finalists) {
      const check = await simulate(team, stage, 40, 582771);
      if (!consistent(check, original)) continue;
      const prev = await simulate(team, stage - 1, 12, 1923763);
      if (!prev.wins || prev.wins < wave.wins) continue;
      const time = pace(check, prev);
      const safe = prev.rate >= wave.rate * .98 && prev.seconds <= wave.seconds * 1.02;
      const better = check.wins >= original.wins + 2 ||
        (check.wins && prev.wins === 12 && time <= pace(original, wave) * .95) ||
        (check.wins === original.wins && prev.wins === 12 && time <= pace(original, wave) &&
          wave.rate > 0 && prev.rate >= wave.rate * 1.05);
      if (better && (check.wins > best.wins || (check.wins === best.wins &&
          (time < bestPace || (time === bestPace && prev.rate > bestRate))))) {
        best = check;
        bestPace = time;
        bestRate = prev.rate;
      }
      // No empate mantenha o quinteto. Nunca troque sobrevivência ou abates por poder.
      // Sem vitória, só sugira um par padrão para uma equipe ainda com as skills iniciais.
      const usePreset = key === presetKey && (check.wins || current.every(h => String(h.ab) === "0,1"));
      if ((key === gearKey || usePreset) && safe && check.wins === original.wins &&
          check.deaths <= original.deaths && check.kills >= original.kills &&
          (check.wins ? check.cost <= original.cost : check.seconds >= original.seconds)) {
        if (!fallback || usePreset) fallback = check;
      }
    }
    return best === original && fallback ? fallback : best;
  }

  function applyTeam(state, team, switching = false) {
    const heroes = team.map(h => state.heroes.find(x => x.id === h.id && x.a === h.a));
    if (heroes.some((h,i) => !h || h.ex || !validPair(h, team[i].ab))) return;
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
    if (!swap && !moves.length && heroes.every((h, i) =>
      String(h.ab) === String(team[i].ab) && h.pt === team[i].pt)) return;
    if (swap) state.party = Array.from({ length: 5 }, (_, i) => heroes[i]?.id ?? null);
    heroes.forEach((h, i) => {
      h.ab = team[i].ab.slice();
      if (team[i].pt) h.pt = team[i].pt;
      else delete h.pt;
    });
    for (const [hero, item] of moves) c.equipItem(hero, item);
    refresh(switching);
  }

  // Guarde apenas o que o HUB vai trocar. A devolução compara cada campo com
  // o valor aplicado para preservar edições do jogador e peças já transferidas.
  let temporary = null, recovery = false, gearPool = null;
  const kitKey = () => "valor-hub:kit:" + owner;
  function rememberKit(kit) {
    try {
      if (kit) localStorage.setItem(kitKey(), JSON.stringify(kit));
      else localStorage.removeItem(kitKey());
    } catch {
      if (kit && typeof window !== "undefined") return false;
    }
    temporary = kit;
    return true;
  }
  function loadKit() {
    temporary = null;
    try {
      const kit = JSON.parse(localStorage.getItem(kitKey()));
      if (kit?.owner === owner && Array.isArray(kit.changes) && kit.changes.length <= 5 &&
          Array.isArray(kit.before) && Array.isArray(kit.after) &&
          kit.before.length === 5 && kit.after.length === 5) temporary = kit;
    } catch { /* Perfil sem histórico. */ }
    recovery = !!temporary;
  }
  function refresh(switching = false) {
    c.ptFix?.();
    if (!switching) c.onPartyChanged();
    c.uiDirty("party");
    c.uiDirty("heroes");
    c.uiDirty("items");
    c.saveLocal();
    c.renderPartyBar();
    if (!switching) { c.renderTop(); c.renderPanel(); }
  }
  function validPair(h, ab) {
    return Array.isArray(ab) && ab.length === 2 && ab[0] !== ab[1] &&
      ab.every(i => Number.isInteger(i) && i >= 0 && i < 5 && (!agent(h).abil || agent(h).abil[i]));
  }
  function restoreKit(state, switching = false) {
    const kit = temporary;
    if (!kit || kit.owner !== owner || identity() !== owner) return;
    const get = id => state.heroes.find(h => h.id === id);
    let changed = false;
    const rows = kit.changes.map(row => ({ row, h: get(row.id) }))
      .filter(({ h, row }) => h && !h.ex && h.a === row.a);
    if (kit.before.join() !== kit.after.join() && state.party.join() === kit.after.join() &&
        new Set(kit.before).size === 5 && kit.before.every(id => get(id) && !get(id).ex)) {
      state.party = kit.before.slice();
      changed = true;
    }
    const pets = rows.filter(({row}) => row.pet);
    if (pets.length && pets.every(({ h, row }) => (h.pt || null) === row.pet.after &&
      (!row.pet.before || (usablePet(state.pets?.[row.pet.before]) &&
        !state.heroes.some(x => x.pt === row.pet.before && !pets.some(r => r.h === x)))))) {
      for (const { h, row } of pets) {
        if (row.pet.before) h.pt = row.pet.before;
        else delete h.pt;
      }
      changed = true;
    }
    for (const {h, row} of rows) {
      if (row.skills && validPair(h, row.skills.before) && String(h.ab) === String(row.skills.after)) {
        h.ab = row.skills.before.slice();
        changed = true;
      }
      if (row.ring && h.eq.idolo === row.ring.after && !c.itemMap().get(h.eq.idolo)?.pn) {
        const old = c.itemMap().get(row.ring.before);
        if (old && old.s === "idolo" && !old.eq && !old.pn &&
            !state.heroes.some(x => x.eq?.idolo === old.id) && !protectedItems(state).has(old.id)) {
          c.equipItem(h, old);
          changed = true;
        } else if (!row.ring.before && c.unequip) {
          c.unequip(h, "idolo");
          changed = true;
        }
      }
    }
    if (changed) refresh(switching);
    rememberKit(null);
    recovery = false;
  }

  function activateKit(state, base, target, kind, switching) {
    const live = c.partyHeroes();
    if (!flags.team || !flags.farm || temporary || !target || target.length !== 5 ||
        signature(live) !== signature(base) || signature(base) === signature(target)) return false;
    const after = target.map(h => h.id);
    if (new Set(after).size !== 5) return false;
    const changes = [], pets = new Set();
    for (const next of target) {
      const h = state.heroes.find(x => x.id === next.id && x.a === next.a);
      if (!h || h.ex || !validPair(h, next.ab) || !validPair(h, h.ab) || h.r !== next.r) return false;
      if (!state.party.includes(h.id)) return false;
      const row = { id: h.id, a: h.a };
      if (String(h.ab) !== String(next.ab)) row.skills = { before: h.ab.slice(), after: next.ab.slice() };
      if (next.pt) {
        if (pets.has(next.pt) || !usablePet(state.pets?.[next.pt]) ||
            state.heroes.some(x => x.pt === next.pt && !after.includes(x.id))) return false;
        pets.add(next.pt);
      }
      if (next.pt !== h.pt) row.pet = { before: h.pt || null, after: next.pt || null };
      if (next.eq.idolo !== h.eq.idolo) {
        const item = c.itemMap().get(next.eq.idolo);
        if (!item || item.eq || item.pn || item.s !== "idolo" || c.itemMap().get(h.eq.idolo)?.pn ||
            (!h.eq.idolo && !c.unequip) || protectedItems(state).has(item.id) ||
            state.heroes.some(x => x.eq?.idolo === item.id)) return false;
        row.ring = { before: h.eq.idolo || null, after: item.id };
      }
      if (row.pet || row.skills || row.ring) changes.push(row);
    }
    if (!rememberKit({ owner, kind, before: state.party.slice(), after, changes, applied: signature(target) })) return false;
    try {
      if (state.party.join() !== after.join()) state.party = after;
      for (const row of changes) {
        const h = state.heroes.find(x => x.id === row.id);
        if (row.skills) h.ab = row.skills.after.slice();
        if (row.pet) {
          if (row.pet.after) h.pt = row.pet.after;
          else delete h.pt;
        }
        if (row.ring) c.equipItem(h, c.itemMap().get(row.ring.after));
      }
      if (signature(c.partyHeroes()) !== temporary.applied) { restoreKit(state); return false; }
      refresh(switching);
      return true;
    } catch (error) {
      restoreKit(state);
      throw error;
    }
  }

  // Janela limitada por perfil, fase, formação e bônus. Descarte lacunas de
  // sincronização, XP offline e a primeira luta depois de uma troca.
  const history = new Map();
  let measurement;
  function observeXp(state, party, farm, now) {
    if (!farm || farm.hunt || state.prog.cur !== farm.stage || c.battle()?.s !== farm.stage ||
        state.prog.auto || state.prog.farm || party.some(h => !Number.isFinite(h.txp))) {
      measurement = null;
      return;
    }
    const mult = c.campRwMul("xp", c.campRwOfGame());
    const profile = signature(party);
    const key = JSON.stringify([profile, farm.stage, mult]);
    const xp = party.map(h => h.txp);
    const previous = measurement;
    if (!previous || previous.key !== key || now < previous.at || now - previous.at > 30000 ||
        xp.some((n, i) => n < previous.xp[i])) {
      measurement = { at: now, key, xp, gain: 0 };
      return;
    }
    previous.at = now;
    const gains = xp.map((v, i) => v - previous.xp[i]).sort((a, b) => a - b);
    previous.xp = xp;
    const gain = gains[Math.floor(gains.length / 2)];
    if (!gain) return;
    if (!previous.start) { previous.start = now; return; }
    previous.gain += gain;
    const elapsed = now - previous.start;
    if (elapsed < 5 * minute || !(farm.rate > 0)) return;
    const rate = previous.gain * 3600000 / elapsed;
    const ratio = rate / farm.rate;
    if (ratio < .25 || ratio > 1.5) { measurement = null; return; }
    previous.rate = Math.round(rate);
    history.set(key, { at: now, factor: Math.max(.7, Math.min(1.15, 1 + (ratio - 1) * .65)) });
    if (history.size > 32) history.delete(history.keys().next().value);
  }

  // A comparação nunca entrega uma formação ao jogo. Só chooseTeam, com os
  // níveis reais, pode propor uma substituição. Uma análise por conta e ciclo.
  let projection = null;
  function compareReserves(state, party) {
    const available = state.heroes.filter(h => !h.ex && agent(h) && !agent(h).pre &&
      Number.isSafeInteger(h.lv) && h.lv > 0 && !party.some(p => p.id === h.id));
    if (!available.length || party.length !== 5) { projection = null; return; }
    const boss = Math.floor(state.prog.max / 10) * 10 + 9;
    const key = JSON.stringify([keyOf(state), party.map(h => h.lv)]);
    if (projection?.key === key) return;
    const report = { boss, key, party: idKey(party), rows: [] };
    projection = report;
    const group = party.map(clone);
    const roster = available.map(clone);
    const ref = Math.max(...group.concat(roster).map(h => h.lv));
    const model = { ...state, heroes: state.heroes.map(h => ({...h, eq:{...h.eq}})), items: state.items.slice() };
    const live = c.state();
    const cancelled = () => projection !== report || !flags?.team || c.state() !== live ||
      !live?.prog || Math.floor(live.prog.max / 10) * 10 + 9 !== boss ||
      !group.every(h => live.party.includes(h.id)) || identity() !== owner;
    // Deixe o farm, a revanche e os baús passarem na frente. Não mantenha
    // tick() ocupado enquanto o motor testa a próxima cópia.
    async function pause() {
      if (lane) await wait();
      else await new Promise(resolve => setTimeout(resolve, 0));
      while (true) {
        if (cancelled()) throw cancelledError;
        if (!busy && inCampaign()) return;
        await new Promise(resolve => setTimeout(resolve, busy ? 100 : 1000));
      }
    }
    const simulate = trials(cancelled, pause);
    async function optimize(lineup, index) {
      const geared = await equipPlan(model, lineup.map(clone), cancelled, pause);
      const team = await petsFor(model, geared, false, cancelled, pause);
      const base = preset(team, BOSS_SKILLS);
      const options = [base, team, ...skillChoices(base, "boss", boss)];
      // Todos os pares válidos, inclusive quando a ordem das skills importa.
      const h = base[index];
      for (let a = 0; a < 5; a++) for (let b = 0; b < 5; b++) {
        if (validPair(h, [a,b])) options.push(base.map((v,i) => i === index ? {...v, ab:[a,b]} : v));
      }
      const seen = new Set(), scores = [];
      for (const option of options) {
        const id = signature(option);
        if (seen.has(id)) continue;
        seen.add(id);
        scores.push(await simulate(option, boss, 3, 19337));
      }
      const finalists = [];
      for (const row of scores.sort(rankBoss).slice(0, 2)) {
        finalists.push(await simulate(row.team, boss, 12, 80677));
      }
      return finalists.sort(rankBoss)[0];
    }
    const beats = (a, b) => a.wins > 0 && consistent(a,b) &&
      (a.wins > b.wins || (a.wins === b.wins && a.cost <= b.cost * .95));
    async function run() {
      await pause();
      const normalized = group.map(h => ({ ...h, lv: ref }));
      const replace = (team, index, who) => team.map((v,i) => i === index ? who : v);
      const baselines = new Map();
      const limit = ref + 20;
      for (const hero of roster) {
        await pause();
        // Uma cópia do mesmo agente só pode substituir o próprio agente.
        // Sem par de função, use uma vaga flexível e preserve tanque e cura.
        const same = group.find(h => h.a === hero.a);
        const peers = group.filter(h => role(h) === role(hero));
        const flexible = group.filter(h => !["tank","healer"].includes(role(h)));
        const old = same || (peers.length ? peers : flexible.length ? flexible : group.slice())
          .sort((a,b) => power(a) - power(b))[0];
        const index = group.indexOf(old);
        if (!baselines.has(index)) {
          const equal = await optimize(normalized, index);
          const actual = group.every(h => h.lv === ref) ? equal : await optimize(group, index);
          const quick = await simulate(actual.team, boss, 4, 80677);
          baselines.set(index, { equal, actual, quick });
        }
        const { equal, actual, quick } = baselines.get(index);
        const projected = await optimize(replace(normalized, index, {...hero, lv:ref}), index);
        const sameLevel = beats(projected, equal);
        const plan = group.every((h,i) => i === index || h.lv === ref) ? projected :
          await optimize(replace(group, index, {...hero, lv:ref}), index);
        let level = null;
        // A sinergia de habilidades não é monotônica. Percorra em ordem, sem
        // refazer a mochila em cada nível. Confirme o cruzamento com 12 lutas.
        for (let lv = hero.lv; lv <= limit; lv++) {
          const projectedTeam = replace(plan.team, index, { ...plan.team[index], lv });
          const sample = await simulate(projectedTeam, boss, 4, 80677);
          if (lv !== ref && !beats(sample, quick)) continue;
          const check = lv === ref ? plan : await simulate(projectedTeam, boss, 12, 80677);
          if (beats(check, actual)) { level = lv; break; }
        }
        if (cancelled()) throw cancelledError;
        report.rows.push({ id: hero.id, out: old.id, a: hero.a, skills: plan.team[index].ab.slice(),
          level, sameLevel, wins: projected.wins - equal.wins });
      }
    }
    run().catch(error => {
      if (projection === report) projection = null;
      if (error !== cancelledError) console.warn("Valor HUB: comparação de reservas indisponível.");
    });
  }

  // Triagem e confirmação usam amostras diferentes. Bons resultados precisam
  // se repetir contra a equipe de referência com as mesmas sementes.
  async function tuneFarm(state, base, farm, simulate, cancelled) {
    const team = await petsFor(state, base, true, cancelled);
    const stage = farm.stage;
    const seen = new Set([signature(base)]), finalists = [];
    async function probe(option) {
      const key = signature(option);
      if (seen.has(key)) return;
      seen.add(key);
      const row = await simulate(option, stage, 5, 712371);
      if (row.chance === 1) finalists.push(row);
    }
    for (const variant of [team, ...skillChoices(team, "farm", stage), ...ringOptions(team, "xpGain")]) {
      await probe(variant);
    }
    const fastest = finalists.sort((a,b) => b.rate - a.rate)[0]?.team;
    if (fastest) for (const variant of ringOptions(fastest, "xpGain")) await probe(variant);
    let best;
    if (finalists.length) {
      const original = await simulate(base, stage, 24, 3157311);
      for (const row of finalists.sort((a,b) => b.rate - a.rate).slice(0, 2)) {
        const check = await simulate(row.team, stage, 24, 3157311);
        if (check.chance === 1 && check.rate >= original.rate * 1.05 && (!best || check.rate > best.rate)) best = check;
      }
    }
    return best;
  }

  async function retryPlan(state, base, simulate, cancelled) {
    const stage = state.prog.max;
    const team = await petsFor(state, base, false, cancelled);
    const seen = new Set([signature(base)]), scores = [];
    const options = [team, ...skillChoices(team, "boss", stage), ...ringOptions(team, "bossDmg")];
    for (const option of options) {
      const key = signature(option);
      if (seen.has(key)) continue;
      seen.add(key);
      scores.push(await simulate(option, stage, 3, 731779));
    }
    const original = await simulate(base, stage, 60, 614413);
    let best = original;
    const leaders = scores.sort(rankBoss).slice(0, 2);
    if (leaders.length) {
      for (const variant of ringOptions(leaders[0].team, "bossDmg")) {
        if (!seen.has(signature(variant))) scores.push(await simulate(variant, stage, 3, 731779));
      }
    }
    for (const row of scores.sort(rankBoss).slice(0, 3)) {
      const test = await simulate(row.team, stage, 60, 614413);
      if (consistent(test, original) && test.wins >= original.wins + 3 && rankBoss(test, best) < 0) best = test;
    }
    return best;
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
    const rows = new Map();
    const multiplier = c.campRwMul("xp", c.campRwOfGame());
    if (!(multiplier > 0 && Number.isFinite(multiplier))) throw Error("Bônus de XP inválido");
    const profile = signature(party);
    async function sample(stage, count) {
      const result = await simulate(party, stage, count, (count === 5 ? 1000 : 235711) + stage * 17);
      const rate = result.rate * multiplier * c.xpFrontMul(stage, max);
      const record = history.get(JSON.stringify([profile, stage, multiplier]));
      const correction = record && Date.now() - record.at < 3600000 ? record.factor : 1;
      rows.set(stage, { stage, count, chance: result.chance, rate, score: rate * correction });
    }
    // Até 50 fases recentes e 10 chefes mais antigos, mesmo no fim da campanha.
    for (let stage = Math.max(0, max - 150); stage < max; stage++) {
      if (max - stage <= 50 || stage % 10 === 9) await sample(stage, 5);
    }
    const order = (a, b) => Number(b.chance >= .8) - Number(a.chance >= .8) ||
      b.score - a.score || b.chance - a.chance;
    for (;;) {
      const ranked = [...rows.values()].filter(r => r.chance && r.rate > 0).sort(order);
      const golden = ranked.find(r => r.chance >= .8 && eligible(r.stage));
      const leaders = new Set([...ranked.slice(0, 5), golden]);
      const pending = [...leaders].filter(r => r && r.count < 20);
      if (!pending.length) {
        if (!ranked.length) return null;
        const best = golden?.chance === 1 && golden.score >= ranked[0].score * .98 ? golden : ranked[0];
        return { stage: best.stage, rate: best.rate, golden: golden?.stage,
          alternatives: ranked.filter(r => r !== best && r.chance >= .8 && r.count === 20).slice(0, 4) };
      }
      for (const row of pending) await sample(row.stage, 20);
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

  let owner, flags, timer, busy = false, generation = 0, retryAfter = 0;
  let progress, plan, nextTeamAt = 0;
  const ongoing = b => b && !b.result && !b.opt?.hold && b.time > 8 && b.time < (b.limit || 600);
  function reset(max, team) {
    measurement = null;
    progress = { max, party: signature(team), losses: 0, engaged: false, last: null, zeros: 0, farm: null };
  }
  function fightingTeam(state, farm) {
    // Os níveis podem ter mudado enquanto o kit de XP estava ativo.
    return farm.base.map(h => {
      const current = state.heroes.find(x => x.id === h.id && x.a === h.a && !x.ex);
      return current && { ...current, ab: h.ab.slice(), eq: { ...h.eq }, pt: h.pt };
    }).filter(Boolean);
  }

  // Durante o farm, avalie os titulares em cópias. Guarde a proposta de
  // combate até a saída do farm, sem interromper a batalha nem mudar o XP/h.
  async function reviewDuringFarm(state, farm, simulate, cancelled) {
    const party = fightingTeam(state, farm);
    if (party.length !== 5 || farm.manual) return;
    const key = keyOf(state);
    const roster = new Map(party.map(h => [h.id, h]));
    const shadow = { items: state.items, pets: state.pets, prog: state.prog, party: party.map(h => h.id),
      twEq: state.twEq, paEq: state.paEq, pdEq: state.pdEq,
      heroes: state.heroes.map(h => roster.get(h.id) || h) };
    const result = await chooseTeam(shadow, party, simulate, cancelled);
    if (cancelled() || !result || key !== keyOf(state)) return;
    gearPool = spareGear(state);
    compareReserves(shadow, party);
    farm.proposal = { key, result };
    farm.base = party;
    if (!temporary) {
      farm.checked = farm.equipped = false;
      farm.tuned = null;
    }
  }
  function equipFarm(state, farm, switching) {
    const pick = farm.tuned;
    if (!pick || !activateKit(state, farm.base, pick.team, "farm", switching)) return;
    farm.rate = pick.rate * c.campRwMul("xp", c.campRwOfGame()) * c.xpFrontMul(farm.stage, state.prog.max);
    farm.power = c.partyPower();
    progress.party = signature(c.partyHeroes());
    measurement = null;
  }
  function endFarmKit(state, farm, switching) {
    if (temporary?.kind !== "farm") return;
    restoreKit(state, switching);
    progress.party = signature(c.partyHeroes());
    farm.rate = farm.originalRate;
    farm.power = c.partyPower();
    measurement = null;
  }
  function farmTick(state, battle, farm, now) {
    const p = state.prog;
    const ready = chestReady(state);
    const outcome = battle !== farm.last && battle.result;
    const fighting = ongoing(battle) && !p.farm;
    if (farm.hunt) {
      if ((!ready || outcome || p.farm || now >= farm.hunt || !eligible(farm.golden)) &&
          (!fighting || now >= farm.hunt)) {
        farm.hunt = 0;
        farm.nextChest = ready ? now + 5 * minute : 0;
        equipFarm(state, farm, true);
        move(state, farm.stage, false);
      }
      return;
    }
    if (battle.s === farm.stage && outcome) {
      farm.last = battle;
      farm.losses = outcome === "lose" ? farm.losses + 1 : 0;
      if (farm.losses && temporary?.kind === "farm") {
        endFarmKit(state, farm, false);
        farm.tuned = null;
        farm.losses = 0;
      }
      if (farm.losses >= 2 && farm.alternatives.length) {
        if (farm.golden === farm.stage) farm.golden = null;
        const next = farm.alternatives.shift();
        farm.stage = next.stage;
        farm.rate = farm.originalRate = next.rate;
        farm.tuned = null;
        farm.losses = 0;
      }
    }
    if (fighting && battle === farm.waitFor) return;
    if (!fighting && ready && now >= farm.nextChest && !eligible(farm.stage) && eligible(farm.golden)) {
      endFarmKit(state, farm, true);
      farm.last = battle;
      farm.hunt = now + 11 * minute;
      move(state, farm.golden, false);
    } else move(state, farm.stage, false);
  }

  async function farmCycle(state, battle, f, simulate, stale, now) {
    const track = progress, max = track.max;
    const boosted = !f.hunt && f.power > 0 && c.partyPower() >= f.power * 1.05;
    const due = now >= f.retryAt;
    const remaining = f.retryAt - now;
    const both = flags.team && flags.farm && !f.manual && f.base.length === 5;
    if (!due && !boosted && (f.hunt || state.prog.cur !== f.stage ||
        (chestReady(state) && now >= f.nextChest && eligible(f.golden) && !eligible(f.stage)))) {
      return farmTick(state, battle, f, now);
    }
    if (!due && !f.hunt && both && !f.checked && remaining >= 6 * minute && !boosted) {
      // Uma avaliação por recuo, separada da busca de fase. Não bloquear a próxima revanche.
      const choice = await tuneFarm(state, f.base, f, simulate, stale);
      if (stale() || Date.now() >= f.retryAt) return;
      f.checked = true;
      f.tuned = choice;
    }
    if (both && f.tuned && !temporary && !f.hunt && !boosted && !due && !f.equipped &&
        !ongoing(c.battle()) && state.prog.cur === f.stage) {
      f.equipped = true;
      equipFarm(state, f, false);
      return;
    }
    const inBoss = max % 10 === 9;
    if (!due && !f.hunt && inBoss && remaining > 15000 && (both || boosted) &&
        ((boosted && !f.boostChecked) || now >= f.checkBossAt)) {
      const ready = fightingTeam(state, f);
      const version = JSON.stringify(ready.map(h => [h.id, h.lv, h.r, h.b]));
      f.checkBossAt = now + 4 * minute;
      if (ready.length === f.base.length && (f.checkedVersion !== version || (boosted && !f.boostChecked))) {
        const prediction = both && !f.searched
          ? await retryPlan(state, ready, simulate, stale)
          : await simulate(f.retry?.team?.map((h, i) => ({ ...ready[i], eq: h.eq, ab: h.ab, pt: h.pt })) || ready,
            max, 40, 614413);
        if (stale() || Date.now() >= f.retryAt) return;
        f.searched = both;
        f.checkedVersion = version;
        f.boostChecked = boosted;
        f.retry = prediction;
        if (prediction.chance >= .5 || (boosted && prediction.chance >= .1)) {
          const delay = boosted ? 0 : bossPlan(prediction.chance, prediction.loss, 0).minutes * minute;
          f.retryAt = Math.min(f.retryAt, now + delay);
        }
      }
    }
    if (Date.now() >= f.retryAt || (boosted && (!inBoss || f.retry?.chance >= .1))) {
      // Finalize a luta que já começou. Não reinicie a contagem se o servidor demorar.
      if (ongoing(c.battle()) && !state.prog.farm && now - f.retryAt < 11 * minute) return;
      const next = both && f.proposal && f.proposal.key === keyOf(state) ? f.proposal.result : null;
      endFarmKit(state, f, true);
      if (next && next.chance >= (f.retry?.chance ?? 0) && signature(next.team) !== signature(f.base) &&
          signature(c.partyHeroes()) === signature(f.base)) {
        applyTeam(state, next.team, true);
      } else if (both && f.retry && signature(f.retry.team) !== signature(f.base)) {
        activateKit(state, f.base, f.retry.team, "boss", true);
      }
      track.party = signature(c.partyHeroes());
      track.forecast = f.retry && signature(f.retry.team) === track.party ? f.retry : null;
      track.farm = null;
      track.losses = 0;
      track.engaged = false;
      track.last = battle;
      measurement = null;
      move(state, max, true);
      return;
    }
    if (!f.hunt && now >= f.reviewAt && remaining > minute) {
      const live = c.partyHeroes().map(clone);
      const updated = await chooseFarm(live, max, simulate);
      if (stale() || Date.now() >= f.retryAt) return;
      if (updated) {
        if (updated.stage !== f.stage) {
          if (temporary && (updated.stage % 10 === 9) !== (f.stage % 10 === 9)) {
            // Uma configuração de ondas não vale como validação do chefe.
            f.reviewAt = Date.now() + 5 * minute;
            return;
          }
          f.waitFor = c.battle();
          f.originalRate = updated.rate;
          f.losses = 0;
          measurement = null;
        }
        Object.assign(f, updated);
      }
      f.reviewAt = Date.now() + 5 * minute;
    }
    farmTick(state, c.battle(), f, Date.now());
  }

  async function advance(state, battle, simulate, stale) {
    const { max, cur, auto, farm } = state.prog;
    const now = Date.now();
    const track = progress;
    if (track.farm) return farmCycle(state, battle, track.farm, simulate, stale, now);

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
        track.forecast = plan?.stage === max && plan.chance != null && plan.party === track.party &&
          plan.power === c.partyPower() ? plan :
          await simulate(c.partyHeroes(), max, 20, 582771);
      }
      if (stale()) return;
      const chance = track.forecast?.chance;
      const policy = boss ? bossPlan(chance, track.forecast.loss, track.zeros) :
        { attempts: 3, minutes: 8 };
      if (track.losses >= policy.attempts) {
        if (temporary?.kind === "boss") {
          restoreKit(state);
          track.party = signature(c.partyHeroes());
          return;
        }
        const base = c.partyHeroes().map(clone);
        const result = await chooseFarm(base, max, simulate);
        if (stale() || c.battle()?.s === max && c.battle()?.result === "win") return;
        if (result) {
          track.zeros = chance === 0 ? track.zeros + 1 : 0;
          track.forecast = null;
          track.farm = { ...result, base, originalRate: result.rate, checkBossAt: now, power: c.partyPower(),
            retryAt: Date.now() + policy.minutes * minute,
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

  // O lote VIP é indivisível. Se um dos tipos que ele tentaria abrir estiver
  // em espera, aguarde a liberação sem chamar a abertura individual.
  const chestTypes = ["vermelho", "dourado", "azul", "branco"];
  const chestInterval = 10000;
  let nextChestAt = 0, chestLimits = {};
  let sale = { items: [], heroes: [] };
  function saleKeys() {
    try { return c.saleKeys?.() || []; } catch { return []; }
  }
  function validSale(value, keys) {
    return [value?.items, value?.heroes].every(list => Array.isArray(list) &&
      list.length <= keys.length && new Set(list).size === list.length &&
      list.every(key => typeof key === "string" && keys.includes(key)));
  }
  function vipActive() {
    try { return c.vipOn?.() === true && typeof c.vipOpenAll === "function"; }
    catch { return false; }
  }
  function saveOptions() {
    try { localStorage.setItem("valor-hub:campaign:" + owner, JSON.stringify({ ...flags, chestLimits, sale })); } catch {}
  }
  function readLimits() {
    const limits = c.chestWaits();
    let changed = false;
    for (const type of chestTypes) {
      const wait = limits[type];
      if (!Number.isFinite(wait?.at) || !Number.isFinite(wait.min) || wait.min <= 0) continue;
      const until = wait.at + wait.min * minute;
      if (until > Date.now() && until > (chestLimits[type] || 0)) {
        chestLimits[type] = until;
        changed = true;
      }
    }
    if (changed) saveOptions();
  }
  function chestCount(state) {
    return chestTypes.reduce((sum, type) => sum + (state.chests[type] || 0), state.dchests.length);
  }
  async function openVipBatch(now) {
    nextChestAt = now + chestInterval;
    const profile = owner;
    try {
      if (identity() !== profile || !vipActive() || c.paused() || c.chestBusy()) return false;
      const state = c.state();
      if (!state.chests || !Array.isArray(state.dchests) || state.tut2?.gift === 1) return false;
      const before = chestCount(state);
      if (!before) return false;
      const regular = chestTypes.filter(type => state.chests[type] > 0);
      if (c.chestRoomMsg(!regular.length)) return false;
      // S.cd controla o próximo drop. CHQ_NEXT é o prazo de abertura do servidor.
      readLimits();
      if (regular.some(type => chestLimits[type] > now) ||
          state.dchests.some(chest => chestLimits[chest.c] > now)) return false;
      const rules = sale;
      const selling = (rules.items.length || rules.heroes.length) && validSale(rules, saleKeys());
      const batch = await c.vipOpenAll(!!selling);
      if (profile !== owner || state !== c.state() || identity() !== owner) return true;
      readLimits();
      if (chestCount(state) < before) {
        try {
          // Uma mudança de perfil, de seleção ou de VIP durante a abertura
          // cancela a venda. Nunca reutilize resultados da abertura anterior.
          if (batch && selling && flags.chests && rules === sale && vipActive()) {
            c.sellBatch(batch, rules);
          }
        } finally { c.closeChestResults(); }
        nextChestAt = Date.now() + chestInterval;
      } else nextChestAt = Date.now() + minute;
    } catch {
      if (profile === owner) nextChestAt = Date.now() + minute;
    }
    return true;
  }

  async function tick() {
    const now = Date.now();
    const reviewTeam = flags?.team && now >= nextTeamAt;
    const reviewChests = flags?.chests && now >= nextChestAt;
    if (busy || (!reviewTeam && !flags?.farm && !reviewChests && !recovery) || now < retryAfter) return;
    busy = true;
    try {
      if (recovery && inCampaign()) restoreKit(c.state());
      if (reviewChests && await openVipBatch(now)) return;
      if (!reviewTeam && !flags?.farm) return;
      if (!inCampaign()) { measurement = null; return; }
      const state = c.state(), max = state.prog.max;
      if (!Number.isInteger(max) || max < 0 || max >= 2000) return;
      if (temporary && (progress?.max !== max || !flags.farm || !flags.team)) restoreKit(state);
      const version = generation;
      const cancelled = () => generation !== version || !inCampaign() || c.state() !== state || state.prog.max !== max;
      const party = c.partyHeroes();
      if (!party.length || party.some(h => h.ex)) return;
      const partyKey = signature(party);
      if (temporary && temporary.applied !== partyKey) {
        restoreKit(state);
        if (progress?.farm) progress.farm.manual = true;
        return;
      }
      const farm = progress?.farm;
      if (reviewTeam && farm && !farm.hunt && farm.retryAt - now > minute &&
          !(chestReady(state) && eligible(farm.golden) && !eligible(farm.stage))) {
        nextTeamAt = now + teamInterval;
        const abort = () => cancelled() || progress?.farm !== farm || Date.now() >= farm.retryAt;
        await reviewDuringFarm(state, farm, trials(abort), abort);
        if (abort() || signature(c.partyHeroes()) !== partyKey) return;
      } else if (reviewTeam && !temporary && !farm) {
        nextTeamAt = now + teamInterval;
        plan = null;
        const key = keyOf(state);
        const result = await chooseTeam(state, party, trials(cancelled), cancelled);
        if (cancelled() || !result || keyOf(state) !== key) return;
        applyTeam(state, result.team);
        gearPool = spareGear(state);
        const active = c.partyHeroes();
        compareReserves(state, active);
        const applied = signature(active);
        plan = { party: applied, power: c.partyPower(), stage: result.stage,
          chance: result.chance, loss: result.loss };
        if (partyKey !== applied) return;
      }
      if (!flags.farm) return;
      if (progress?.max !== max) reset(max, party);
      if (progress.party !== partyKey) {
        if (progress.farm) {
          progress.party = partyKey;
          Object.assign(progress.farm, { base: party.map(clone), manual: true, reviewAt: 0,
            retry: null, tuned: null, power: c.partyPower() });
        } else reset(max, party);
      }
      const track = progress;
      observeXp(state, party, track.farm, now);
      const farmCancelled = () => progress !== track || cancelled();
      const stale = () => farmCancelled() || signature(c.partyHeroes()) !== partyKey;
      await advance(state, c.battle(), trials(farmCancelled), stale);
    } catch (error) {
      if (error !== cancelledError) {
        retryAfter = Date.now() + 30000;
        console.warn("Valor HUB: campanha indisponível, nova tentativa em 30 s.", error.message);
      }
    } finally { busy = false; }
  }

  // Só o farm precisa acompanhar cada combate. Com apenas a equipe ligada,
  // o temporizador dorme até a próxima análise.
  function schedule() {
    clearTimeout(timer);
    timer = null;
    const chests = flags?.chests && vipActive();
    if (!flags?.team && !flags?.farm && !chests && !recovery) return;
    const due = Math.min(flags.team ? nextTeamAt : Infinity, chests ? nextChestAt : Infinity);
    const delay = flags?.farm || recovery ? 1000 : Math.max(1000, due - Date.now());
    timer = setTimeout(async () => {
      await tick();
      schedule();
    }, delay);
  }

  function sync(nick, key, value, delay = 0, slot = 0) {
    if (Number.isInteger(slot) && slot >= 1 && slot <= 4) lane = slot;
    const next = nick && nick === c.nick() ? identity() : null;
    if (owner !== next) {
      generation++;
      clearTimeout(timer);
      timer = owner = flags = progress = plan = null;
      retryAfter = nextTeamAt = nextChestAt = 0;
      chestLimits = {};
      temporary = measurement = gearPool = projection = null;
      history.clear();
      recovery = false;
      if (!next) return null;
      owner = next;
      loadKit();
      let saved;
      try { saved = JSON.parse(localStorage.getItem("valor-hub:campaign:" + owner)); } catch {}
      flags = { team: saved?.team === true, farm: saved?.farm === true, chests: saved?.chests === true };
      sale = validSale(saved?.sale, saleKeys()) ? saved.sale : { items: [], heroes: [] };
      for (const type of chestTypes) {
        const until = saved?.chestLimits?.[type];
        if (Number.isFinite(until) && until > Date.now()) chestLimits[type] = until;
      }
      if (flags.team && delay > 0) nextTeamAt = Date.now() + delay;
    }
    if (!flags) return null;
    const vip = vipActive();
    const rarities = vip ? saleKeys() : [];
    if (key === "sale") {
      if (!rarities.length || !validSale(value, rarities)) return null;
      sale = { items: [...value.items], heroes: [...value.heroes] };
      saveOptions();
    }
    const valid = key === "team" || key === "farm" || (key === "chests" && (!value || vip));
    if (valid && typeof value === "boolean" && flags[key] !== value) {
      flags[key] = value;
      if (!value && key !== "chests") {
        measurement = null;
        if (temporary) {
          recovery = true;
          if (inCampaign()) restoreKit(c.state());
        }
      }
      if (key === "team") {
        generation++;
        projection = plan = null;
        nextTeamAt = 0;
      } else if (key === "farm") progress = null;
      retryAfter = 0;
      saveOptions();
      schedule();
    } else if (!timer && (recovery || flags.team || flags.farm || (flags.chests && vip))) schedule();
    const result = { ...flags, vip, chests: flags.chests && vip };
    if (flags.farm && measurement?.rate && Date.now() - measurement.at <= 30000) {
      result.measuredXp = measurement.rate;
    }
    if (rarities.length) {
      result.rarities = rarities;
      result.sale = { items: [...sale.items], heroes: [...sale.heroes] };
    }
    return result;
  }
  return { sync, tick, get projections() { return projection?.rows; } };
}

// Painel estático da campanha. Usa as figuras que o jogo já carregou, sem
// montar um segundo canvas ou agendar outro ciclo de animação.
function createLiteParty(wrap) {
  const host = document.createElement("div");
  host.className = "vh-party";
  const root = host.attachShadow({ mode: "open" });
  const style = document.createElement("style");
  style.textContent = `
    #laneWrap.vh-static ~ .boss-slot, #laneWrap.vh-static :is(#lane,#banner,#killFeed,#hudEco,#bossBar,#ecoBox,#hudTimer) { display:none!important }
    #laneWrap.vh-static .hud { z-index: 2 }
    #laneWrap.vh-static .hud *, #laneWrap.vh-static .hud *::before, #laneWrap.vh-static .hud *::after { animation:none!important; transition:none!important }
  `;
  host.append(style);
  root.innerHTML = `
  <style>
    :host{display:block;container-type:inline-size;line-height:1;pointer-events:none}
    *{box-sizing:border-box}
    .vault{height:clamp(274px,25cqw,332px);position:relative;overflow:hidden;
      background:radial-gradient(ellipse at 50% 112%,#3a2029 0%,#211c25 42%,#121217 78%);color:#ffedc8}
    .vault:before{content:"";position:absolute;inset:0;opacity:.11;background-size:36px 36px;
      background-image:linear-gradient(45deg,transparent 48%,#795257 49% 51%,transparent 52%),linear-gradient(-45deg,transparent 48%,#795257 49% 51%,transparent 52%)}
    .flag{position:absolute;top:0;left:7%;width:6cqw;height:58%;opacity:.7}
    .flag.right{left:auto;right:7%}
    header{position:absolute;left:50%;top:12%;transform:translateX(-50%);display:grid;justify-items:center;gap:7px;white-space:nowrap}
    .brand{font:400 clamp(23px,2.5cqw,34px)/1 "Jersey 10",Impact,sans-serif;letter-spacing:2px;color:#fff1d3;text-shadow:0 3px #582332,0 5px #08080b}
    .mode{display:flex;align-items:center;gap:10px;font:700 clamp(10px,1cqw,12px)/1 "Segoe UI",sans-serif;letter-spacing:2.5px;color:#e9b26a}
    .mode:before,.mode:after{content:"";width:46px;height:6px;background:#b44346;clip-path:polygon(0 33%,88% 33%,88% 0,100% 0,100% 100%,88% 100%,88% 67%,0 67%)}
    .mode:after{transform:scaleX(-1)}
    .lineup,.foes{position:absolute;inset:35% 53% 16% 9%;display:flex;align-items:stretch;justify-content:center;flex-direction:row-reverse;gap:1cqw}
    .foes{inset-inline:53% 9%;flex-direction:row}
    .duel{position:absolute;top:53%;left:50%;transform:translate(-50%,-50%);width:3.2cqw;max-width:44px}
    .hero,.foe{position:relative;width:7cqw;min-width:0;display:grid;grid-template-columns:minmax(0,1fr);grid-template-rows:minmax(0,1fr) 12px 20px;gap:5px;justify-items:center}
    .foe{width:8cqw}
    .foe[data-boss]:only-child{width:20cqw}
    .foe[data-boss]:only-child:after{content:attr(data-name);position:absolute;top:-20px;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:#ffcb94;font:700 14px/18px "Segoe UI",sans-serif}
    .hero:before,.foe:before{content:"";position:absolute;bottom:39px;width:79%;max-width:100px;height:10px;background:#0e0c13;border-radius:50%}
    img{width:100%;height:100%;object-fit:contain;object-position:center bottom;image-rendering:pixelated;position:relative;min-height:0}
    [data-down] img{opacity:.4}
    .track{width:94%;padding:2px;background:#16141d;box-shadow:0 0 0 1px #907566,0 0 0 3px #100d14;position:relative}
    .track:after{content:"";position:absolute;inset:2px;background:repeating-linear-gradient(90deg,transparent 0 calc(20% - 1px),#0d0e144d calc(20% - 1px) 20%)}
    .hp{height:100%;background:var(--hp);box-shadow:inset 0 2px #fff5,inset 0 -2px #0004}
    .value{font:700 14px/20px "Segoe UI",sans-serif;font-variant-numeric:tabular-nums;color:#fff4dd;text-shadow:0 2px #0a070d;display:flex;gap:6px;align-items:center}
    .heart{width:14px;height:12px;fill:#e4424f}
    [data-down] .heart{fill:#77717a}
    .trim{position:absolute;bottom:0;left:0;width:100%;height:5px;background:#531e2a;border-block:1px solid #ad4142}
    @container(max-width:1000px){.flag{display:none}header{top:17%}.lineup,.foes{inset:41% 53% 16% 10%}.foes{inset-inline:53% 7%}.hero,.foe{width:8cqw}.value{font-size:12px;gap:3px}.foes:has(:nth-child(6)) .heart{display:none}}
    @container(max-width:700px){header{top:21%}.lineup,.foes{top:49%;gap:1.4cqw}.heart{display:none}.mode:before,.mode:after{width:18px}.value{font-size:10px}}
  </style>
  <div class="vault">
    <svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>
      <g id="standard" shape-rendering="crispEdges">
        <path fill="#100c12" d="M0 0h40v78h-5v4h-5v4h-5v4H15v-4h-5v-4H5v-4H0z"/>
        <path fill="#7f2133" d="M2 0h36v76h-5v4h-5v4h-5v4h-6v-4h-5v-4H7v-4H2z"/>
        <path fill="#4f1428" d="M6 0h28v73h-5v4h-5v4h-8v-4h-5v-4H6z"/>
        <path fill="#651b2c" d="M12 0h16v74h-5v4h-6v-4h-5z"/>
        <path fill="none" stroke="#ca7546" d="M4 0v74h5v4h5v4h4v3h4v-3h4v-4h5v-4h5V0"/>
        <path fill="#ad3643" d="M6 32h7v4h4v4h6v-4h4v-4h7v7h-4v7h-4v7h-4v5h-4v-5h-4v-7h-4v-7H6z"/>
        <path fill="#f3ac62" d="M8 34h4v4h4v5h8v-5h4v-4h4v3h-3v6h-4v6h-3v5h-4v-5h-3v-6h-4v-6H8z"/>
        <path fill="#fff0aa" d="M19 27h2v3h2v3h2v2h-2v3h-2v2h-2v-2h-2v-3h-2v-2h2v-3h2z"/>
        <path fill="#ce233b" d="M19 31h2v2h2v2h-2v2h-2v-2h-2v-2h2z"/>
      </g>
    </defs></svg>
    <svg class="flag" viewBox="0 0 40 90" preserveAspectRatio="xMidYMin meet" aria-hidden="true"><use href="#standard"/></svg>
    <svg class="flag right" viewBox="0 0 40 90" preserveAspectRatio="xMidYMin meet" aria-hidden="true"><use href="#standard"/></svg>
    <header><div class="brand">VALOR HUB</div><div class="mode">MODO ULTRA LEVE</div></header>
    <div class="lineup" role="group" aria-label="Sua equipe"></div>
    <svg class="duel" viewBox="0 0 24 24" shape-rendering="crispEdges" aria-hidden="true">
      <g id="blade"><path fill="#e5c89d" d="M2 2h4v2h2v2h2v2h2v2h2v2h2v2h2v4h-4v-2h-2v-2h-2v-2H8v-2H6V8H4V6H2z"/>
      <path fill="#a37455" d="M2 2v4h2v2h2v2h2v2h2v2h2v2h2v2h2v-4h-2v-2h-2v-2h-2V8H8V6H6V4H4V2z"/>
      <path fill="#bc3b44" d="M16 16h3v2h2v2h2v3h-3v-2h-2v-2h-2z"/>
      <path fill="#ffc568" d="M12 18h2v-2h2v-2h2v-2h2v4h-2v2h-2v2h-4z"/></g>
      <use href="#blade" transform="translate(24 0) scale(-1 1)"/>
    </svg>
    <div class="foes" role="group" aria-label="Inimigos"></div><div class="trim"></div>
  </div>`;
  const pictures = new WeakMap();
  function enemyPicture(enemy, theme) {
    let frame = typeof artOf === "function" && artOf(enemy)?.frames?.[0];
    if (!frame && typeof flipOf === "function") {
      if (enemy.boss && typeof bossSprite === "function") frame = flipOf(bossSprite(enemy.boss, theme, 0));
      else if (enemy.spr && typeof enemySprite === "function") frame = flipOf(enemySprite(enemy.spr, theme, 0));
    }
    if (!frame?.toDataURL) return "";
    if (!pictures.has(frame)) pictures.set(frame, frame.toDataURL());
    return pictures.get(frame);
  }

  function formation(selector, enemy) {
    const row = root.querySelector(selector);
    const slots = [];
    function addSlot() {
      const el = document.createElement("div");
      el.className = enemy ? "foe" : "hero";
      el.innerHTML = `<img alt=""><div class="track"><div class="hp"></div></div>
        <div class="value"><svg class="heart" viewBox="0 0 7 6" shape-rendering="crispEdges" aria-hidden="true"><path d="M1 0h2v1h1V0h2v1h1v2H6v1H5v1H4v1H3V5H2V4H1V3H0V1h1z"/><path fill="#ffb5a6" d="M1 1h2v1H1z"/></svg><span></span></div>`;
      row.append(el);
      const slot = { el, img: el.querySelector("img"), fill: el.querySelector(".hp"), value: el.querySelector("span") };
      slots.push(slot);
      return slot;
    }
    return (units, theme) => {
      while (slots.length > units.length) slots.pop().el.remove();
      for (const [i, unit] of units.entries()) {
        const cell = slots[i] || addSlot();
        if (enemy) {
          if (cell.unit !== unit || cell.art !== unit.art || !cell.img.hasAttribute("src")) {
            const boss = unit.kind === "boss" || unit.kind === "mini";
            const name = unit.name || (boss ? "Chefe" : "Inimigo");
            const picture = enemyPicture(unit, theme);
            if (picture) cell.img.src = picture;
            else cell.img.removeAttribute("src");
            cell.img.alt = name;
            cell.el.toggleAttribute("data-boss", boss);
            cell.el.dataset.name = name;
            cell.unit = unit;
            cell.art = unit.art;
          }
        } else {
          const skin = typeof skinEq === "function" ? skinEq(unit.a) : "";
          if (cell.agent !== unit.a || skin !== cell.skin) {
            cell.img.alt = AGENTS[unit.a]?.name || "Herói";
            cell.img.src = heroImg(unit.a, 4, skin);
            cell.agent = unit.a;
            cell.skin = skin;
          }
        }
        const fraction = unit.hp / (enemy ? unit.maxHp : unit.c?.maxHp || unit.maxHp);
        const pct = unit.dead ? 0 : unit.inf ? Infinity : !Number.isFinite(fraction) ? null :
          fraction <= 0 ? 0 : Math.min(100, Math.max(1, Math.round(100 * fraction)));
        if (cell.pct === pct) continue;
        cell.pct = pct;
        cell.el.toggleAttribute("data-down", pct === 0);
        cell.value.textContent = pct === Infinity ? "∞" : pct === null ? "—" : pct + "%";
        cell.fill.style.width = Math.min(100, pct ?? 0) + "%";
        cell.fill.style.setProperty("--hp", enemy ? "#e34b55" : pct <= 25 ? "#e64b54" : pct <= 50 ? "#f3ad43" : "#38c67c");
      }
    };
  }
  const allies = formation(".lineup", false), enemies = formation(".foes", true);
  function paint(battle) {
    allies(battle.heroes.filter(h => h?.h).slice(0, 5));
    enemies(Array.isArray(battle.enemies) ? battle.enemies.filter(Boolean) : [], battle.theme);
  }
  wrap.prepend(host);
  wrap.classList.add("vh-static");
  return { paint, remove() { wrap.classList.remove("vh-static"); host.remove(); } };
}

// Executado dentro do cliente junto com o adaptador abaixo. Não intercepte o
// requestAnimationFrame global: a simulação e algumas janelas também o usam.
function installDisplay(makeParty) {
  if (typeof renderLane !== "function" || typeof gfxLevel !== "function" ||
      typeof gfxApply !== "function" || typeof updateHudFast !== "function") return;
  let mode = "normal", last = 0, next = 0, hud = 0, release;
  const level = gfxLevel, lane = renderLane, update = updateHudFast;
  const floating = () => typeof BAR !== "undefined" && BAR.on;
  const background = () => mode === "background" && !floating();
  let party, paintAt = 0, panelAt = 0, failed = false, hubVisible = true;
  const campaign = () => typeof B !== "undefined" && B?.mode === "campaign" &&
    typeof UI !== "undefined" && UI.tab === "jogar" && !UI.preview && !floating();
  // O cliente mantém um canvas por quadro da animação. Conserve o primeiro
  // quadro e recrie os demais sob demanda a partir da faixa original do jogo.
  // Só use conjuntos originais com dimensões conhecidas, nunca artes recoloridas.
  const compacted = new WeakSet();
  function deferFrames(art, mirrored) {
    const { frames, strip } = art;
    if (!Array.isArray(frames) || frames.length < 2 || compacted.has(frames) ||
        !strip?.startsWith("data:image/") || !frames.every(c => c instanceof HTMLCanvasElement)) return;
    const { width, height } = frames[0];
    if (!width || !height || frames.some(c => c.width !== width || c.height !== height) ||
        frames.some((_, i) => !Object.getOwnPropertyDescriptor(frames, i)?.configurable)) return;
    const image = new Image();
    image.onload = () => {
      image.onload = null;
      if (mode === "normal" || art.frames !== frames || image.naturalWidth !== frames.length * width ||
          image.naturalHeight !== height) return;
      compacted.add(frames);
      for (let i = 1; i < frames.length; i++) {
        Object.defineProperty(frames, i, {
          configurable: true, enumerable: true,
          get() {
            const canvas = document.createElement("canvas");
            canvas.width = width;
            canvas.height = height;
            const ctx = canvas.getContext("2d");
            if (mirrored) ctx.setTransform(-1, 0, 0, 1, width, 0);
            ctx.drawImage(image, i * width, 0, width, height, 0, 0, width, height);
            Object.defineProperty(frames, i, { configurable: true, enumerable: true, writable: true, value: canvas });
            return canvas;
          }
        });
      }
    };
    image.src = strip;
  }
  function trimAnimations() {
    if (mode === "normal" || floating() || !campaign()) return;
    if (typeof EART === "object" && typeof ENEMY_ART === "object") {
      for (const [id, art] of Object.entries(EART)) {
        if (!id.startsWith("inv_") && !id.startsWith("vil_") &&
            ENEMY_ART[id]?.strip === art.strip && art.cxW === art.cell?.[0] - art.cx) deferFrames(art, true);
      }
    }
    if (typeof CUSTOM === "object" && typeof CUSTOM_ART === "object") {
      for (const [id, art] of Object.entries(CUSTOM)) {
        if (CUSTOM_ART[id]?.strip === art.strip && !art.skin) deferFrames(art, false);
      }
    }
  }
  let released = false;
  function scheduleRelease() {
    clearTimeout(release);
    released = false;
    if (background() || party) release = setTimeout(releaseScene, 5000);
  }
  function removeParty() {
    party?.remove();
    party = null;
    paintAt = 0;
    scheduleRelease();
  }
  // A classe de movimento reduzido também interrompe emblemas animados
  // fora do cenário. Restaure a escolha atual do jogador sem gravar o ajuste.
  let reduced = false;
  function reduceMotion(active) {
    if (active === reduced || typeof S === "undefined" || !S?.set || !document.body) return;
    document.body.classList.toggle("rm", active || !!S.set.rm);
    reduced = active;
  }
  // Uma conta que iniciou oculta pode ficar sem receber quadros até ser
  // aberta pela primeira vez. A manutenção também roda pelo relógio da UI.
  let updateParty;
  function syncIdleScene(now) {
    updateParty?.(now);
    const hiddenBattle = background() && campaign();
    if (hiddenBattle && !released && !release) scheduleRelease();
    reduceMotion(!!party || hiddenBattle);
  }
  // Aproveite o caminho de economia nativo. As lutas, os baús e o relógio
  // seguem no jogo. A preferência de economia do jogador nunca é alterada.
  if (typeof ecoFrame === "function" && typeof ecoOn === "function" &&
      typeof ecoRender === "function" && typeof heroImg === "function") {
    const nativeEco = ecoOn, nativeFrame = ecoFrame, drawReport = ecoRender;
    ecoOn = () => !!party || (background() && campaign()) || nativeEco();
    ecoRender = function (now) {
      if (!party && !background()) return drawReport(now);
    };
    updateParty = function (now) {
      if (mode === "light" && campaign() && !failed && Array.isArray(B.heroes)) {
        if (now >= paintAt) {
          paintAt = now + 250;
          try {
            if (!party) {
              const wrap = document.getElementById("laneWrap");
              if (wrap && B.heroes.some(h => h?.h)) {
                party = makeParty(wrap);
                scheduleRelease();
              }
            }
            party?.paint(B);
          } catch {
            failed = true;
            removeParty();
            console.warn("Valor HUB: exibição estática indisponível, usando a tela do jogo.");
          }
        }
      } else if (party) removeParty();
    };
    ecoFrame = function (now) {
      syncIdleScene(now);
      return nativeFrame(now);
    };
  }
  // Apenas a apresentação da campanha. O temporizador de simulação do jogo
  // continua a 50 ms. A janela flutuante e os diálogos usam o ciclo original.
  const idleCampaign = () => (party || background()) && campaign() &&
    !(typeof modalOpen === "function" && modalOpen()) && !(typeof CX !== "undefined" && CX.on) &&
    !(typeof TUT !== "undefined" && TUT.on);
  // Sem quadros, o Chromium mantém os eventos de rolagem do seletor de
  // mundos e, com eles, cada cópia removida do mapa. Só o mapa é adiado.
  // A luta, o relógio e os dados lidos pelo HUB ficam fora desse painel.
  let tabVisible = true, mapPending = false;
  const deferMap = () => !tabVisible && campaign() &&
    !(typeof TUT !== "undefined" && TUT.on) && document.getElementById("m2Isles");
  if (typeof renderPanel === "function" && typeof map2After === "function") {
    const drawPanel = renderPanel;
    renderPanel = function (...args) {
      if (deferMap()) {
        mapPending = true;
        return;
      }
      mapPending = false;
      return drawPanel.apply(this, args);
    };
  }
  function restoreMap() {
    if (mapPending && !deferMap()) {
      mapPending = false;
      if (UI.tab === "jogar") renderPanel();
    }
  }
  // O retrato animado do rei tem um relógio próprio, mesmo sem quadros.
  if (typeof reiBoxPaint === "function") {
    const paintKing = reiBoxPaint;
    reiBoxPaint = function (...args) {
      if (!background() || !campaign()) return paintKing.apply(this, args);
    };
  }
  // Uma página oculta ainda cria animações CSS para cada alteração da barra
  // de vida. Não acumule transições que ninguém verá. Preserve a geometria
  // para a leitura do HUB e retire a regra antes de mostrar a conta.
  let quietStyle;
  function quietDisplay(active) {
    if (active === !!quietStyle) return;
    if (!active) {
      quietStyle.remove();
      quietStyle = null;
      return;
    }
    quietStyle = document.createElement("style");
    quietStyle.textContent = `
      :is(#arena,#partyBar,#wallet,#stageInfo) *,
      :is(#arena,#partyBar,#wallet,#stageInfo) *::before,
      :is(#arena,#partyBar,#wallet,#stageInfo) *::after {
        animation:none!important; transition:none!important; will-change:auto!important
      }
    `;
    document.head.append(quietStyle);
  }
  let resume;
  if (typeof frame === "function" && typeof simTick === "function" && typeof ecoFrame === "function" &&
      typeof LOOP === "object" && typeof bgPulse === "function") {
    const draw = frame;
    let pending;
    function present() {
      pending = null;
      draw(performance.now());
    }
    frame = function (now) {
      if (pending) return;
      if (!idleCampaign()) return draw(now);
      pending = setTimeout(present, background() ? 980 : 250);
    };
    resume = () => {
      if (!pending) return;
      clearTimeout(pending);
      pending = null;
      requestAnimationFrame(present);
    };
  }
  // A lógica do combate usa seu próprio relógio. Reduza apenas a reconstrução
  // do painel fora de foco, preservando diálogos, baús e outros modos de jogo.
  if (typeof uiFrame === "function") {
    const panel = uiFrame;
    uiFrame = function () {
      syncIdleScene(performance.now());
      restoreMap();
      const idle = idleCampaign();
      quietDisplay(idle && background());
      if (idle) {
        // Sem a conta nem o HUB na tela, não há cartões para atualizar.
        // O evento de retorno força uma atualização antes da próxima leitura.
        if (background() && !hubVisible) return;
        const now = performance.now();
        if (now < panelAt) return;
        panelAt = now + (background() ? 3750 : 500);
      }
      return panel();
    };
  }
  if (typeof ntlWant === "function" && typeof ntlSync === "function") {
    const decorations = ntlWant;
    ntlWant = () => mode === "normal" && decorations();
  }
  // Solte só o cenário da última batalha após alguns segundos fora da aba.
  // O próprio jogo o reconstrói ao desenhar a próxima luta. Não descarte
  // camadas em trocas rápidas de aba nem na janela flutuante do jogo.
  function releaseScene() {
    release = null;
    released = campaign();
    trimAnimations();
    if ((!background() && !party) || floating() || typeof WSTATE !== "object" || !WSTATE ||
        typeof WCACHE !== "object" || !WCACHE || typeof buildWorld !== "function") return;
    const key = WSTATE.id + ":" + WSTATE.tier;
    if (WCACHE[key] === WSTATE) {
      delete WCACHE[key];
      WSTATE = null;
    }
  }
  // O nível baixo do jogo reduz a resolução interna em telas de alta densidade
  // e pausa as animações decorativas. A preferência do jogador fica intacta.
  gfxLevel = () => mode === "normal" ? level() : 0;
  renderLane = function (dt) {
    if (mode === "normal") return lane(dt);
    if (background()) return;
    const now = performance.now();
    if (now + 1 < next) return;
    const elapsed = last ? Math.min(.1, (now - last) / 1000) : dt;
    last = now;
    const interval = 1000 / 30;
    next = Math.max(next + interval, now + interval - 2);
    return lane(elapsed);
  };
  updateHudFast = function () {
    if (background() || (mode === "light" && campaign())) {
      const now = performance.now();
      if (now < hud) return;
      hud = now + (background() ? 1000 : 100);
    }
    return update();
  };
  const decoration = draw => function (...args) {
    if (mode === "normal") return draw.apply(this, args);
  };
  if (typeof drawParticles === "function") drawParticles = decoration(drawParticles);
  if (typeof drawWeather === "function") drawWeather = decoration(drawWeather);
  if (typeof drawBiomeParticles === "function") drawBiomeParticles = decoration(drawBiomeParticles);
  if (typeof drawWorldLights === "function") drawWorldLights = decoration(drawWorldLights);
  if (typeof drawAnims === "function") drawAnims = decoration(drawAnims);
  if (typeof drawShadows === "function") drawShadows = decoration(drawShadows);
  if (typeof drawFog === "function") drawFog = decoration(drawFog);
  if (typeof tiFxDraw === "function") tiFxDraw = decoration(tiFxDraw);
  Object.defineProperty(window, "__valorHubDisplay", { value: (value, panelActive = true, shown = value !== "background") => {
    if (!["normal", "light", "background"].includes(value)) return false;
    tabVisible = shown;
    restoreMap();
    if (mode === value && panelActive === hubVisible) return true;
    const wake = background() && (value !== "background" || panelActive) && idleCampaign();
    hubVisible = panelActive;
    if (mode === value) {
      panelAt = 0;
      if (wake && typeof uiFrame === "function") uiFrame();
      return true;
    }
    const qualityChanged = (mode === "normal") !== (value === "normal");
    mode = value;
    if (!background()) quietDisplay(false);
    resume?.();
    last = next = hud = panelAt = 0;
    if (mode === "normal") failed = false;
    removeParty();
    if (mode === "normal") reduceMotion(false);
    if (mode === "normal" && typeof ecoOn === "function" && ecoOn() && typeof ecoApply === "function") ecoApply();
    if (qualityChanged) {
      gfxApply();
      if (typeof ntlSync === "function" && typeof ntlWant === "function") ntlSync();
    }
    if (wake && typeof uiFrame === "function") uiFrame();
    return true;
  } });
}

// Executado dentro do cliente. Só a abertura iniciada pelo HUB usa essas regras.
function chestSales() {
  function saleKeys() {
    if (typeof rarVis !== "function" || typeof mkAsPref !== "function" ||
        typeof cxgShow !== "function" || typeof cxgSellList !== "function" ||
        typeof cxgSellDo !== "function") return [];
    const keys = rarVis().map(rarity => rarity.key);
    // Uma tabela filtrada ou reordenada não pode mudar a raridade escolhida.
    if (new Set(keys).size !== keys.length || keys.some((key, i) =>
      typeof key !== "string" || !key || (typeof RAR !== "undefined" && RAR?.[i]?.key && RAR[i].key !== key))) return [];
    return keys;
  }

  async function open(selling) {
    // Sem o filtro por lote, a abertura nativa pode herdar a venda cumulativa do jogo.
    const keys = saleKeys();
    if (!keys.length) return;
    const state = S, prefs = mkAsPref, show = cxgShow;
    const items = selling && new Set(state.items.map(item => item.id));
    const heroes = selling && new Set(state.heroes.map(hero => hero.id));
    let batch;
    // A preferência do jogo é cumulativa ("até Raro"). Peça o lote sem
    // esse filtro e use a venda seletiva do resultado. Não altere S.set.
    function batchPreferences() {
      if (S !== state || !CXG.wait) return prefs();
      return { h: -1, i: Object.fromEntries(SLOTS.map(slot => [slot, -1])) };
    }
    function display(rewards, source, single, reason, options = {}) {
      if (S !== state || CXG.wait || options.seq || options.noSkip || source?.k !== "branco") {
        return show(...arguments);
      }
      // O resumo instantâneo disponibiliza o lote mesmo nas abas sem animação.
      const result = show(rewards, source, single, reason, { ...options, instant: true });
      const node = document.querySelector("#modal:not(.hidden) #modalBox.m-cxg > #cxg");
      if (node && CXG.on && !CXG.seq && Array.isArray(CXG.res)) {
        batch = { node, rewards: CXG.res, items, heroes, keys };
      }
      return result;
    }
    try {
      mkAsPref = batchPreferences;
      if (selling) cxgShow = display;
      await vipOpenAll();
      return batch;
    } finally {
      if (mkAsPref === batchPreferences) mkAsPref = prefs;
      if (cxgShow === display) cxgShow = show;
    }
  }

  function sellBatch(batch, rules) {
    if (CXG.res !== batch.rewards || !batch.node.isConnected || CXG.wait || CXG.seq || !CXG.on) return;
    const keys = saleKeys();
    if (!keys.length || keys.length !== batch.keys.length || keys.some((k, i) => k !== batch.keys[i])) return;
    const selected = new Set();
    const rarities = new Set();
    // A lista nativa já exclui recompensas vendidas, travadas, equipadas
    // ou na equipe. Separe itens e heróis mesmo quando têm a mesma raridade.
    for (const { o, r } of cxgSellList()) {
      const obj = o.obj, key = keys[r];
      if (!o.kept || o.sold || o.mail || !Number.isSafeInteger(r) || !key || !Number.isSafeInteger(obj?.id) ||
          obj.r !== r || obj.lk || obj.ex) continue;
      if (o.type === "hero") {
        if (batch.heroes.has(obj.id) || S.party.includes(obj.id) || !rules.heroes.includes(key)) continue;
      } else if (o.type !== "item" || obj.eq || batch.items.has(obj.id) || !rules.items.includes(key)) continue;
      selected.add(o);
      rarities.add(r);
    }
    if (!selected.size) return;
    const original = CXG.sellR;
    const filtered = batch.rewards.map(reward => ({ ...reward, out: reward.out.filter(o => selected.has(o)) }));
    try {
      CXG.res = filtered;
      CXG.sellR = rarities;
      cxgSellDo("sel");
    } finally {
      if (CXG.res === filtered) {
        CXG.res = batch.rewards;
        CXG.sellR = original;
      }
    }
  }
  return { saleKeys, vipOpenAll: open, sellBatch };
}

// O cliente carrega o jogo em uma função fechada. Instale o adaptador uma vez,
// no mesmo contexto do jogo, sem expor o save, as credenciais ou APIs do Electron.
function installCampaign(controller, display, party, sales) {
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
    vipOn: () => typeof vipOn === "function" && typeof vipOpenAll === "function" &&
      typeof chestRoomMsg === "function" && typeof closeModal === "function" &&
      typeof CHQ_NEXT === "object" && CHQ_NEXT && typeof CXG === "object" && CXG && vipOn(),
    chestBusy: () => CXG.wait || CXG.on || CXG.seq || CXG.lockUntil > Date.now() || UI.down ||
      (typeof TUT !== "undefined" && TUT.on) || (typeof CX !== "undefined" && CX.on) ||
      (typeof FG !== "undefined" && FG.rfBusy) || B?.opt?.gd?.tw?.dv || B?.dvAuto ||
      (typeof DVS !== "undefined" && DVS.busy) || (typeof DVB !== "undefined" && DVB.busy) ||
      (typeof DVP !== "undefined" && (DVP.ph || (DVP.wait && Date.now() - DVP.waitAt <= DVP.WAIT_MS))),
    chestRoomMsg: dungeon => chestRoomMsg(dungeon),
    chestWaits: () => CHQ_NEXT,
    ...(${sales})(),
    closeChestResults: () => {
      if (CXG.on && !CXG.seq && !CXG.wait && document.querySelector("#modal:not(.hidden) #modalBox.m-cxg > #cxg")) {
        closeModal();
      }
    },
    AGENTS, SLOTS, CHESTS, partyHeroes, partyPower, heroCalc, formationOrder, tpSnap,
    PET: typeof PET === "object" ? PET : null,
    petBad: typeof petBad === "function" ? petBad : null,
    ptFix: typeof ptFix === "function" ? ptFix : null,
    unequip: typeof unequip === "function" ? unequip : null,
    campSim, campRwMul, campRwOfGame, xpFrontMul, equipItem, onPartyChanged: () => onPartyChanged(),
    saveLocal, uiDirty, renderPartyBar, renderTop, renderPanel: () => renderPanel(), bossWorthy,
    srvNow, xpmReset, campCmd, startBattle
  };
  if (api.SLOTS.join(",") === "arma,habilidade,mouse,mousepad,teclado,idolo" &&
      api.AGENTS.every(a => a.id && a.role) && api.CHESTS.dourado.cd > 0) {
    const campaign = (${controller})(api);
    Object.defineProperty(window, "__valorHubCampaign", { value: campaign.sync });
  }
} catch { console.warn("Valor HUB: versão da campanha incompatível."); }
try { (${display})(${party}); } catch { console.warn("Valor HUB: modo gráfico indisponível."); }
`;
        node.textContent = source.slice(0, index) + adapter + source.slice(index);
      }
    }
    return original.call(this, node);
  }
  Node.prototype.appendChild = append;
}

if (typeof window === "undefined") {
  module.exports = { createCampaign, chestSales };
} else if (window.top === window && location.origin === "https://valoridle.com.br") {
  const { contextBridge } = require("electron");
  contextBridge.executeInMainWorld({ func: installCampaign,
    args: [createCampaign.toString(), installDisplay.toString(), createLiteParty.toString(), chestSales.toString()] });
}
