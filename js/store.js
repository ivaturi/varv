// What you ticked, on this device always and in a private GitHub repository when a token is set. The plan, the runs and the sleep only come from there.
//
// "varv.progress.v1" is { done, more, sleep, changedAt }: done by day, or by run id for a run that isn't in the plan, each { on, at, feel, note, shoe, run }, where run is the one you picked for that day. Under a run's id, km is the real distance of a treadmill run, more: { on, at }, the extra weekday, and sleep: nights put right by hand, each { min, at }, shoes and events, by id, weeks, the days you picked for a week, by its monday, and runs, the runs you set yourself, by day. The newest `at` wins, so two devices add up.
// "varv.saved.v1" is the last copy of the repository's files, so that the app opens without a network. runs.json, sleep.json and coach.json are written by the repository's own job.
const Store = (() => {
  const REPO = "ivaturi/varv-log", JOB = "garmin.yml";
  const NS = "varv.", KEY = NS + "progress.v1", SAVED = NS + "saved.v1", TOKEN = NS + "repo.token", SYNCED = NS + "synced";
  const FILES = { "plan.json": "plan", "runs.json": "runs", "sleep.json": "sleep", "coach.json": "coach", "shoes.json": "shoes", "events.json": "events", "progress.json": "progress" };
  const get = key => { try { return JSON.parse(localStorage.getItem(key)) || {}; } catch (e) { return {}; } }, set = (key, v) => localStorage.setItem(key, JSON.stringify(v));
  const normal = p => ({ done: { ...p?.done }, more: p?.more || null, sleep: { ...p?.sleep }, shoes: { ...p?.shoes }, events: { ...p?.events }, weeks: { ...p?.weeks }, runs: { ...p?.runs }, changedAt: p?.changedAt || "" }), load = () => normal(get(KEY));
  const newest = (a, b) => !a ? b : !b ? a : b.at > a.at ? b : a;
  function merge(a, b) {
    const x = normal(a), y = normal(b), done = { ...x.done }, sleep = { ...x.sleep }, shoes = { ...x.shoes }, events = { ...x.events }, weeks = { ...x.weeks }, runs = { ...x.runs };
    for (const [day, d] of Object.entries(y.done)) done[day] = newest(done[day], d);
    for (const [day, d] of Object.entries(y.sleep)) sleep[day] = newest(sleep[day], d);
    for (const [id, s] of Object.entries(y.shoes)) shoes[id] = newest(shoes[id], s);
    for (const [id, s] of Object.entries(y.events)) events[id] = newest(events[id], s);
    for (const [id, s] of Object.entries(y.weeks)) weeks[id] = newest(weeks[id], s);
    for (const [id, s] of Object.entries(y.runs)) runs[id] = newest(runs[id], s);
    return { done, more: newest(x.more, y.more), sleep, shoes, events, weeks, runs, changedAt: x.changedAt > y.changedAt ? x.changedAt : y.changedAt };
  }
  const text = p => JSON.stringify([Object.entries(p.done).sort(([a], [b]) => a < b ? -1 : 1).map(([d, x]) => [d, x.on, x.at, x.feel, x.note, x.shoe, x.run, x.km]), p.more?.on, p.more?.at, Object.entries(p.sleep).sort(([a], [b]) => a < b ? -1 : 1).map(([d, x]) => [d, x.min, x.at]), ...[p.shoes, p.events, p.weeks, p.runs].map(o => Object.entries(o).sort(([a], [b]) => a < b ? -1 : 1))]);
  function change(fn) { const p = load(), at = new Date().toISOString(); fn(p, at); p.changedAt = at; set(KEY, p); return sync().catch(() => {}); }

  const token = () => localStorage.getItem(TOKEN);
  async function gh(path, { method = "GET", body, raw } = {}) {
    let res;
    try { res = await fetch(`https://api.github.com/repos/${REPO}${path}`, { method, cache: "no-store", body: body && JSON.stringify(body), headers: { Authorization: "Bearer " + token(), Accept: raw ? "application/vnd.github.raw+json" : "application/vnd.github+json" } }); }
    catch (e) { throw Object.assign(new Error("offline"), { status: 0 }); }
    if (!res.ok) throw Object.assign(new Error("GitHub " + res.status), { status: res.status });
    return res.status === 204 ? null : raw ? res.text() : res.json();
  }
  const base64 = s => { let out = ""; for (const b of new TextEncoder().encode(s)) out += String.fromCharCode(b); return btoa(out); };
  async function run(again = true) {
    const { tree } = await gh("/git/trees/HEAD"), saved = get(SAVED), shas = { ...saved.shas };
    for (const { path, sha } of tree) if (FILES[path] && shas[path] !== sha) { saved[FILES[path]] = JSON.parse(await gh("/git/blobs/" + sha, { raw: true })); shas[path] = sha; }
    if (!saved.plan) throw Object.assign(new Error("no plan"), { status: 404 });
    const mine = merge(load(), saved.progress);
    set(KEY, mine);
    if (text(mine) !== text(normal(saved.progress))) {
      try {
        const res = await gh("/contents/progress.json", { method: "PUT", body: { message: "progress", content: base64(JSON.stringify(mine, null, 1) + "\n"), ...(shas["progress.json"] && { sha: shas["progress.json"] }) } });
        saved.progress = mine; shas["progress.json"] = res.content.sha;
      } catch (e) { if (again && (e.status === 409 || e.status === 422)) return run(false); throw e; }   // another device saved at the same moment
    }
    set(SAVED, { ...saved, shas });
    localStorage.setItem(SYNCED, new Date().toISOString());
  }
  // The plan's race is the first event. The rest are those in events.json, with what was changed in the app on top.
  function events() {
    const { plan, events: old } = get(SAVED), out = { ...old }, r = plan?.race;
    if (r) out.plan = { name: r.name, day: r.day, km: r.km, pace: Plan.duration(r.goal, r.km) / r.km, status: "in" };
    for (const [id, e] of Object.entries(load().events)) out[id] = { ...out[id], ...e };
    return Object.entries(out).filter(([, e]) => e.day && !e.gone).map(([id, e]) => ({ id, ...e })).sort((a, b) => a.day < b.day ? -1 : 1);
  }
  // A run gets the real distance of the treadmill, and the name of the event it was.
  function runs() {
    const { done } = load(), list = (get(SAVED).runs?.runs || []).map(r => Plan.adjust(r, done[r.id])), names = {};
    for (const e of events()) { const r = Plan.runOf(e, list); if (r) names[r.id] = e.name; }
    return list.map(({ name, ...r }) => names[r.id] ? { ...r, name: names[r.id] } : r);
  }
  let last = Promise.resolve();
  const sync = () => last = last.catch(() => {}).then(() => token() ? run() : undefined);

  return {
    REPO, merge, sync, hasToken: () => !!token(), lastSync: () => localStorage.getItem(SYNCED),
    plan: () => get(SAVED).plan, runs, events, event: (id, e) => change((p, at) => { p.events[id] = { ...p.events[id], ...e, at }; }), sleep: () => ({ ...get(SAVED).sleep, ...load().sleep }), coach: () => ({ runs: {}, weeks: {}, ...get(SAVED).coach }),
    // The pairs from shoes.json, with what was changed in the app on top
    shoes: () => { const out = { ...get(SAVED).shoes }; for (const [id, s] of Object.entries(load().shoes)) out[id] = { ...out[id], ...s }; return out; },
    done: () => Object.fromEntries(Object.entries(load().done).filter(([, d]) => d.on || d.feel || d.note != null || d.shoe || d.run || d.km)), more: () => !!load().more?.on,
    tick: (day, on) => change((p, at) => { p.done[day] = { ...p.done[day], on, at }; }),
    feel: (day, feel) => change((p, at) => { p.done[day] = { ...p.done[day], feel, at }; }),
    note: (day, note) => change((p, at) => { p.done[day] = { ...p.done[day], note, at }; }),
    distance: (id, km) => change((p, at) => { p.done[id] = { ...p.done[id], km, at }; }),
    pick: (day, run) => change((p, at) => { p.done[day] = { ...p.done[day], run, at }; }),
    wore: (day, shoe) => change((p, at) => { p.done[day] = { ...p.done[day], shoe, at }; }),
    shoe: (id, s) => change((p, at) => { p.shoes[id] = { ...p.shoes[id], ...s, at }; }),
    slept: (day, min) => change((p, at) => { p.sleep[day] = { min, at }; }),
    // What you changed in the plan. A day that is taken back is kept as { none }, so that two devices agree on it.
    own: () => { const p = load(); return { more: !!p.more?.on, weeks: p.weeks, runs: p.runs }; },
    setRun: (day, run) => change((p, at) => { p.runs[day] = { ...(run || { none: true }), at }; }),
    setWeeks: (weeks, free) => change((p, at) => { for (const [m, days] of Object.entries(weeks)) p.weeks[m] = { days, at }; for (const day of free) if (p.runs[day] && !p.runs[day].none) p.runs[day] = { none: true, at }; }),
    // Asks the repository's job to look for the run now. A token without the right to start it still works: the job runs by itself a few times a day.
    fetchRun: () => gh(`/actions/workflows/${JOB}/dispatches`, { method: "POST", body: { ref: "main" } }).then(() => true, () => false),
    async connect(value) {
      localStorage.setItem(TOKEN, value.replace(/\s+/g, ""));
      try { await sync(); } catch (e) { localStorage.removeItem(TOKEN); throw e; }
    },
    disconnect() { [TOKEN, SYNCED].forEach(k => localStorage.removeItem(k)); }
  };
})();
if (typeof module !== "undefined") module.exports = Store;
