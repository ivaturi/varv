// What you ticked, on this device always and in a private GitHub repository when a token is set. The plan, the runs and the sleep only come from there.
//
// "varv.progress.v1" is { done, more, sleep, changedAt }: done by day, or by run id for a run that isn't in the plan, each { on, at, feel, note, shoe, run }, where run is the one you picked for that day. Under a run's id, km is the real distance of a treadmill run, more: { on, at }, the extra weekday, and sleep: nights put right by hand, each { min, at }, shoes and events, by id, weeks, the days you picked for a week, by its monday, runs, the runs you set yourself, by day, weight, weigh-ins by day, each { kg, at }, log, runs you typed in, by id, kinds, the kinds of runs that are yours or that you changed, each { name, base, parts, pace, note, gone, at } (base only for your own: the kind it works like; a deleted one stays, as gone, for the runs that have it), plan, one made in the app, which goes before plan.json, and plans, those you put away, by id, each { plan, weeks, runs, at } or { gone, at }, where "first" is what you changed in plan.json's. The newest `at` wins, so two devices add up.
// "varv.saved.v1" is the last copy of the repository's files, so that the app opens without a network. runs.json, sleep.json, weight.json and coach.json are written by the repository's own job.
// "varv.aside.<repo>" is what was here from another repository. Disconnecting clears all of it, and only the look ("varv.look.v1") stays.
const Store = (() => {
  // The repository is the one that the token opens. A device that was connected before that was asked keeps the first one.
  const FIRST = "ivaturi/varv-log"; let REPO = localStorage.getItem("varv.repo.name") || FIRST; const NAME = "varv.repo.name", JOB = "garmin.yml";
  const NS = "varv.", KEY = NS + "progress.v1", SAVED = NS + "saved.v1", TOKEN = NS + "repo.token", SYNCED = NS + "synced";
  const FILES = { "plan.json": "plan", "runs.json": "runs", "sleep.json": "sleep", "coach.json": "coach", "shoes.json": "shoes", "events.json": "events", "weight.json": "weight", "progress.json": "progress" };
  const get = key => { try { return JSON.parse(localStorage.getItem(key)) || {}; } catch (e) { return {}; } }, set = (key, v) => localStorage.setItem(key, JSON.stringify(v));
  const normal = p => ({ done: { ...p?.done }, more: p?.more || null, sleep: { ...p?.sleep }, shoes: { ...p?.shoes }, events: { ...p?.events }, weeks: { ...p?.weeks }, runs: { ...p?.runs }, log: { ...p?.log }, weight: { ...p?.weight }, plans: { ...p?.plans }, kinds: { ...p?.kinds }, plan: p?.plan || null, changedAt: p?.changedAt || "" }), load = () => normal(get(KEY));
  const newest = (a, b) => !a ? b : !b ? a : b.at > a.at ? b : a;
  function merge(a, b) {
    const x = normal(a), y = normal(b), done = { ...x.done }, sleep = { ...x.sleep }, shoes = { ...x.shoes }, events = { ...x.events }, weeks = { ...x.weeks }, runs = { ...x.runs }, log = { ...x.log }, weight = { ...x.weight }, plans = { ...x.plans }, kinds = { ...x.kinds };
    for (const [day, d] of Object.entries(y.done)) done[day] = newest(done[day], d);
    for (const [day, d] of Object.entries(y.sleep)) sleep[day] = newest(sleep[day], d);
    for (const [id, s] of Object.entries(y.shoes)) shoes[id] = newest(shoes[id], s);
    for (const [id, s] of Object.entries(y.events)) events[id] = newest(events[id], s);
    for (const [id, s] of Object.entries(y.weeks)) weeks[id] = newest(weeks[id], s);
    for (const [id, s] of Object.entries(y.runs)) runs[id] = newest(runs[id], s);
    for (const [id, s] of Object.entries(y.log)) log[id] = newest(log[id], s);
    for (const [day, w] of Object.entries(y.weight)) weight[day] = newest(weight[day], w);
    for (const [id, s] of Object.entries(y.plans)) plans[id] = newest(plans[id], s);
    for (const [id, s] of Object.entries(y.kinds)) kinds[id] = newest(kinds[id], s);
    return { done, more: newest(x.more, y.more), sleep, shoes, events, weeks, runs, log, weight, plans, kinds, plan: newest(x.plan, y.plan), changedAt: x.changedAt > y.changedAt ? x.changedAt : y.changedAt };
  }
  const text = p => JSON.stringify([Object.entries(p.done).sort(([a], [b]) => a < b ? -1 : 1).map(([d, x]) => [d, x.on, x.at, x.feel, x.note, x.shoe, x.run, x.km, x.kind]), p.more?.on, p.more?.at, Object.entries(p.sleep).sort(([a], [b]) => a < b ? -1 : 1).map(([d, x]) => [d, x.min, x.at]), ...[p.shoes, p.events, p.weeks, p.runs, p.log, p.weight, p.plans, p.kinds].map(o => Object.entries(o).sort(([a], [b]) => a < b ? -1 : 1)), p.plan?.at]);
  // soon: for taps that come one after another. Each is kept here at once, and they go to GitHub together when you stop or leave.
  let waiting = 0;
  const send = () => { clearTimeout(waiting); waiting = 0; return sync().catch(() => {}); };
  function change(fn, soon) { const p = load(), at = new Date().toISOString(); fn(p, at); p.changedAt = at; set(KEY, p); if (!soon) return send(); clearTimeout(waiting); waiting = setTimeout(send, 1500); return Promise.resolve(); }
  if (typeof document !== "undefined") document.addEventListener("visibilitychange", () => { if (document.hidden && waiting) send(); });

  const token = () => localStorage.getItem(TOKEN);
  async function gh(path, { method = "GET", body, raw, repo = REPO } = {}) {
    let res;
    try { res = await fetch(`https://api.github.com${repo && "/repos/" + repo}${path}`, { method, cache: "no-store", body: body && JSON.stringify(body), headers: { Authorization: "Bearer " + token(), Accept: raw ? "application/vnd.github.raw+json" : "application/vnd.github+json" } }); }
    catch (e) { throw Object.assign(new Error("offline"), { status: 0 }); }
    if (!res.ok) throw Object.assign(new Error("GitHub " + res.status), { status: res.status });
    return res.status === 204 ? null : raw ? res.text() : res.json();
  }
  // A sync that was under way when you disconnected may not put anything back
  const still = t => { if (token() !== t) throw Object.assign(new Error("disconnected"), { status: -1 }); };
  const base64 = s => { let out = ""; for (const b of new TextEncoder().encode(s)) out += String.fromCharCode(b); return btoa(out); };
  async function run(again = true) {
    const mark = token();
    // 409 is a repository with nothing in it yet. The first save fills it.
    const { tree } = await gh("/git/trees/HEAD").catch(e => { if (e.status === 409) return { tree: [] }; throw e; }), saved = get(SAVED), shas = { ...saved.shas };
    for (const { path, sha } of tree) if (FILES[path] && shas[path] !== sha) { saved[FILES[path]] = JSON.parse(await gh("/git/blobs/" + sha, { raw: true })); shas[path] = sha; }
    still(mark);
    const mine = merge(load(), saved.progress);
    set(KEY, mine);
    if (text(mine) !== text(normal(saved.progress))) {
      try {
        const res = await gh("/contents/progress.json", { method: "PUT", body: { message: "progress", content: base64(JSON.stringify(mine, null, 1) + "\n"), ...(shas["progress.json"] && { sha: shas["progress.json"] }) } });
        saved.progress = mine; shas["progress.json"] = res.content.sha;
      } catch (e) { if (again && (e.status === 409 || e.status === 422)) return run(false); throw e; }   // another device saved at the same moment
    }
    still(mark);
    set(SAVED, { ...saved, shas });
    localStorage.setItem(SYNCED, new Date().toISOString());
  }
  // The plan's race is the first event. The rest are those in events.json, with what was changed in the app on top.
  // A plan made in the app goes first, with the target you gave its race
  const made = () => { const p = load().plan; return p && !p.none ? p.plan : null; }, raceId = p => p?.race ? p.race.event || "plan" : "";
  function plan() { const p = made() || get(SAVED).plan; return p && Plan.target(p, load().events[raceId(p)]?.pace); }
  const planId = () => made()?.id || "", mineNow = o => Object.fromEntries(Object.entries(o).filter(([, x]) => (x.plan || "") === planId()));
  const real = o => Object.fromEntries(Object.entries(o || {}).filter(([, x]) => !x.none));
  function swap(p, at, to, { runs = [], days = [] } = {}) {
    const now = made(), weeks = real(mineNow(p.weeks)), own = real(mineNow(p.runs)), id = to.plan?.id, tag = id ? { plan: id } : {};
    // A note follows its run, whether the run is on a day of the plan or not
    for (const [id, ran, day] of runs) {
      const told = p.done[day || id], to = day ? id : ran; if (!told || !day && p.done[ran]) continue;
      const l = Object.entries(told).filter(([k, v]) => ["feel", "note", "shoe", "kind"].includes(k) && v != null && v !== 0);
      if (l.length) p.done[to] = { ...p.done[to], ...Object.fromEntries(l), at };
    }
    // An empty plan with nothing in it leaves nothing to keep
    if (now ? !now.empty || Object.keys(own).length : get(SAVED).plan) p.plans[now ? now.id : "first"] = { ...(now && { plan: now }), weeks, runs: own, at };
    p.plan = to.plan ? { plan: to.plan, at } : { none: true, at };
    for (const [k, l] of [["weeks", to.weeks], ["runs", to.runs]]) for (const [day, { plan, ...x }] of Object.entries(l || {})) p[k][day] = { ...x, ...tag, at };
    for (const { day, kind, km } of days) if (!to.plan?.past?.some(x => x.day === day) && !p.runs[day]) p.runs[day] = { kind, km, ...tag, at };
  }
  const bring = (id, kept) => { const x = load().plans[id], first = id === "first"; if (first ? made() : x?.plan) return change((p, at) => { swap(p, at, x && !x.gone ? first ? { ...x, plan: null } : x : {}, kept); p.plans[id] = { gone: true, at }; }); };
  function events() {
    const { plan, events: old } = get(SAVED), out = { ...old }, r = plan?.race;
    if (r) out.plan = { name: r.name, day: r.day, km: r.km, pace: Plan.duration(r.goal, r.km) / r.km, status: "in" };
    for (const [id, e] of Object.entries(load().events)) out[id] = { ...out[id], ...e };
    return Object.entries(out).filter(([, e]) => e.day && !e.gone).map(([id, e]) => ({ id, ...e })).sort((a, b) => a.day < b.day ? -1 : 1);
  }
  // A run gets the real distance of the treadmill, and the name of the event it was.
  function runs() {
    const { done, log } = load(), watch = (get(SAVED).runs?.runs || []).map(r => Plan.adjust(r, done[r.id])), names = {};
    // A run you typed in steps aside when the watch has the same one
    const typed = Object.entries(log).filter(([, r]) => !r.gone && !watch.some(w => w.day === r.day && Math.abs(w.km - r.km) <= Math.max(.5, w.km * .2))).map(([id, r]) => ({ id, day: r.day, km: r.km, s: r.s, typed: true }));
    const list = typed.length ? [...watch, ...typed].sort((a, b) => a.day < b.day ? -1 : a.day > b.day ? 1 : 0) : watch;
    for (const e of events()) { const r = Plan.runOf(e, list); if (r) names[r.id] = e.name; }
    return list.map(({ name, ...r }) => names[r.id] ? { ...r, name: names[r.id] } : r);
  }
  // What GitHub doesn't have: "here", changes since the last sync, or "aside", those for another repository, which this token can't save.
  const differ = (p, saved) => text(normal(p)) !== text(normal(saved?.progress)), ASIDE = NS + "aside.", keys = () => Object.keys(localStorage).filter(k => k.startsWith(NS)), asides = () => keys().filter(k => k.startsWith(ASIDE) && k !== ASIDE + REPO);
  const unsaved = () => differ(load(), get(SAVED)) ? "here" : asides().some(k => differ(...Object.values(get(k)))) ? "aside" : "";
  let last = Promise.resolve();
  const sync = () => last = last.catch(() => {}).then(() => token() ? run() : undefined);

  return {
    repo: () => REPO, merge, sync, hasToken: () => !!token(), lastSync: () => localStorage.getItem(SYNCED),
    plan, raceId: () => raceId(plan()), made: () => !!made(), first: () => get(SAVED).plan, watch: () => !!get(SAVED).runs, runs, events, event: (id, e) => change((p, at) => { p.events[id] = { ...p.events[id], ...e, at }; }), sleep: () => ({ ...get(SAVED).sleep, ...load().sleep }), coach: () => ({ runs: {}, weeks: {}, ...get(SAVED).coach }),
    // The pairs from shoes.json, with what was changed in the app on top
    shoes: () => { const out = { ...get(SAVED).shoes }; for (const [id, s] of Object.entries(load().shoes)) out[id] = { ...out[id], ...s }; return out; },
    done: () => Object.fromEntries(Object.entries(load().done).filter(([, d]) => d.on || d.feel || d.note != null || d.shoe || d.run || d.km || d.kind)), more: () => !!load().more?.on,
    tick: (day, on) => change((p, at) => { p.done[day] = { ...p.done[day], on, at }; }),
    feel: (day, feel) => change((p, at) => { p.done[day] = { ...p.done[day], feel, at }; }),
    note: (day, note) => change((p, at) => { p.done[day] = { ...p.done[day], note, at }; }),
    distance: (id, km) => change((p, at) => { p.done[id] = { ...p.done[id], km, at }; }),
    pick: (day, run) => change((p, at) => { p.done[day] = { ...p.done[day], run, at }; }),
    wore: (day, shoe) => change((p, at) => { p.done[day] = { ...p.done[day], shoe, at }; }),
    shoe: (id, s) => change((p, at) => { p.shoes[id] = { ...p.shoes[id], ...s, at }; }),
    slept: (day, min) => change((p, at) => { p.sleep[day] = { min, at }; }),
    // One weight a day, oldest first: [{ day, kg, own }]. What you typed goes before Garmin's, and one you took back is kept as { none }, so that two devices agree on it.
    weights: () => { const own = Object.entries(load().weight).filter(([, w]) => !w.none).map(([day, w]) => [day, { ...w, own: true }]); return Object.entries({ ...get(SAVED).weight, ...Object.fromEntries(own) }).filter(([, w]) => w.kg > 0).map(([day, w]) => ({ day, kg: w.kg, own: !!w.own })).sort((a, b) => a.day < b.day ? -1 : 1); },
    weigh: (day, kg) => change((p, at) => { p.weight[day] = { ...(kg ? { kg } : { none: true }), at }; }),
    // The event that the plan is for: the race it was made for, or one that you connected to it. "" when there is none.
    goalId: () => { const p = plan(), id = p?.race ? raceId(p) : p?.event || ""; return id && events().some(e => e.id === id) ? id : ""; },
    aim: id => made() && !made().race ? change((p, at) => { const { event, ...rest } = p.plan.plan; p.plan = { plan: { ...rest, ...(id && { event: id }) }, at }; }) : Promise.resolve(),
    // What you changed in the plan. A day that is taken back is kept as { none }, so that two devices agree on it.
    own: () => { const p = load(); return { more: !!p.more?.on, weeks: mineNow(p.weeks), runs: mineNow(p.runs), kinds: p.kinds }; },
    setRun: (day, run, soon) => change((p, at) => { p.runs[day] = { ...(run || { none: true }), ...(planId() && { plan: planId() }), at }; }, soon),
    // What you made of the kinds of runs, by id: see "kinds" at the top. setKind changes only what it's given, and undefined takes something back to Varv's.
    kinds: () => Object.fromEntries(Object.entries(load().kinds).filter(([, k]) => !k.none).map(([id, { at, old, ...k }]) => [id, k])),
    setKind: (id, k) => change((p, at) => { 
      const { none, ...was } = p.kinds[id] || {}, { pace, parts, km, base } = was, now = { ...was, ...("parts" in k && { km: undefined }), ...k, at }, day = t => Plan.iso(new Date(t));
      // What it was until now, for the runs from before: see wear in plan.js. Several changes on one day count as one.
      let old = was.old || (!base && (pace || parts) ? [{ to: was.at }] : []);
      if ((was.at || !now.base) && ["pace", "parts", "base"].some(q => q in k && JSON.stringify(k[q]) !== JSON.stringify(was[q])) && !(old.length && day(old.at(-1).to) === day(at))) old = [...old, { to: at, ...(pace && { pace }), ...(parts && { parts }), ...(km && { km }), ...(base && { base }) }].slice(-20);
      p.kinds[id] = { ...now, ...(old.length && { old }) };
    }, true),
    as: (key, kind) => change((p, at) => { p.done[key] = { ...p.done[key], kind, at }; }),
    setWeeks: (weeks, free) => change((p, at) => { for (const [m, days] of Object.entries(weeks)) p.weeks[m] = { days, ...(planId() && { plan: planId() }), at }; for (const day of free) if (p.runs[day] && !p.runs[day].none) p.runs[day] = { none: true, ...(planId() && { plan: planId() }), at }; }),
    // Another plan takes over, and the one before is put away with what you changed in it. null goes back to the plan in the repository.
    // kept: what the screens know about the runs so far, { runs: [[id, its day, the plan's day or ""]], days: done without a measured run, [{ day, kind, km }] }, so that no note and no day is lost on the way.
    setPlan: (plan, kept) => plan ? change((p, at) => swap(p, at, { plan: { ...plan, id: "p" + Date.now().toString(36) } }, kept)) : bring("first", kept),
    bringBack: (id, kept) => bring(id, kept),
    dropPlan: id => change((p, at) => { p.plans[id] = { gone: true, at }; }),
    // The plans you put away, the latest first. The repository's own comes last, whenever another one is in use.
    away: () => { const first = made() && get(SAVED).plan, l = Object.entries(load().plans).filter(([id, x]) => x.plan && !x.gone && id !== planId()).sort(([, a], [, b]) => a.at < b.at ? 1 : -1).map(([id, x]) => ({ id, plan: x.plan, runs: x.runs || {} })); return first ? [...l, { id: "first", plan: Plan.target(first, load().events.plan?.pace), runs: {} }] : l; },
    // One of them as it was the day you put it away: { plan, own, until }. Nothing when it's gone.
    before: id => {
      const p = load(), x = p.plans[id], first = id === "first", plan = first ? made() && get(SAVED).plan : x && !x.gone && x.plan; if (!plan) return null;
      const on = x && !x.gone ? x : {}; return { plan: Plan.target(plan, p.events[raceId(plan)]?.pace), own: { more: !!p.more?.on, weeks: on.weeks || {}, runs: on.runs || {}, kinds: p.kinds }, until: on.at ? Plan.iso(new Date(on.at)) : made()?.made || "" };
    },
    logged: (id, run) => change((p, at) => { p.log[id] = { ...run, at }; }),
    // Asks the repository's job to look for the run now. A token without the right to start it still works: the job runs by itself a few times a day.
    fetchRun: () => gh(`/actions/workflows/${JOB}/dispatches`, { method: "POST", body: { ref: "main" } }).then(() => true, () => false),
    // Finds the private repository that the token opens. With several to choose from, it throws them as `repos`.
    async connect(value, repo) {
      localStorage.setItem(TOKEN, value.replace(/\s+/g, ""));
      try {
        if (!repo) {
          const l = (await gh("/user/repos?per_page=100&sort=pushed", { repo: "" })).filter(r => r.private && r.permissions?.push !== false).map(r => r.full_name), named = l.filter(n => /\/varv-log$/i.test(n));
          repo = l.length === 1 ? l[0] : named.length === 1 ? named[0] : "";
          if (!repo) throw Object.assign(new Error("which"), { status: l.length ? 300 : 404, repos: l });
        }
        if (repo !== REPO) {
          // Someone else's repository: what was here from the last one is set aside, never mixed in. What was made before any connection comes along.
          const last = localStorage.getItem(NAME) || (localStorage.getItem(SAVED) ? REPO : "");
          if (last) { localStorage.setItem(NS + "aside." + last, JSON.stringify([get(KEY), get(SAVED)])); const back = get(NS + "aside." + repo); set(KEY, back[0] || {}); set(SAVED, back[1] || {}); }
        }
        REPO = repo; localStorage.setItem(NAME, repo);
        await sync();
      } catch (e) { localStorage.removeItem(TOKEN); throw e; }
    },
    unsaved,
    // Runs from a repository that is no longer connected: before 0.13.0 disconnecting left them, and the launchpad's "disconnect" still does
    left: () => !token() && keys().some(k => k === SAVED || k.startsWith(ASIDE)),
    // Clears this device, after saving what GitHub doesn't have yet. If that can't be done it changes nothing and throws, unless `anyway`.
    async disconnect(anyway) {
      if (!anyway && token() && unsaved() === "here") await sync();
      if (!anyway && unsaved()) throw Object.assign(new Error("unsaved"), { unsaved: unsaved() });
      keys().filter(k => k !== NS + "look.v1").forEach(k => localStorage.removeItem(k));
      REPO = FIRST;
    }
  };
})();
if (typeof module !== "undefined") module.exports = Store;
