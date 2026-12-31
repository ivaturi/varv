// What you ticked, on this device always and in a private GitHub repository when a token is set. The plan, the runs and the sleep only come from there.
//
// "varv.progress.v1" is { done, more, sleep, changedAt }: done by day, each { on, at, feel, note }, more: { on, at }, the extra weekday, and sleep: nights put right by hand, each { min, at }. The newest `at` wins, so two devices add up.
// "varv.saved.v1" is the last copy of the repository's files, so that the app opens without a network. runs.json, sleep.json and coach.json are written by the repository's own job.
const Store = (() => {
  const REPO = "ivaturi/varv-log", JOB = "garmin.yml";
  const NS = "varv.", KEY = NS + "progress.v1", SAVED = NS + "saved.v1", TOKEN = NS + "repo.token", SYNCED = NS + "synced";
  const FILES = { "plan.json": "plan", "runs.json": "runs", "sleep.json": "sleep", "coach.json": "coach", "progress.json": "progress" };
  const get = key => { try { return JSON.parse(localStorage.getItem(key)) || {}; } catch (e) { return {}; } }, set = (key, v) => localStorage.setItem(key, JSON.stringify(v));
  const normal = p => ({ done: { ...p?.done }, more: p?.more || null, sleep: { ...p?.sleep }, changedAt: p?.changedAt || "" }), load = () => normal(get(KEY));
  const newest = (a, b) => !a ? b : !b ? a : b.at > a.at ? b : a;
  function merge(a, b) {
    const x = normal(a), y = normal(b), done = { ...x.done }, sleep = { ...x.sleep };
    for (const [day, d] of Object.entries(y.done)) done[day] = newest(done[day], d);
    for (const [day, d] of Object.entries(y.sleep)) sleep[day] = newest(sleep[day], d);
    return { done, more: newest(x.more, y.more), sleep, changedAt: x.changedAt > y.changedAt ? x.changedAt : y.changedAt };
  }
  const text = p => JSON.stringify([Object.entries(p.done).sort(([a], [b]) => a < b ? -1 : 1).map(([d, x]) => [d, x.on, x.at, x.feel, x.note]), p.more?.on, p.more?.at, Object.entries(p.sleep).sort(([a], [b]) => a < b ? -1 : 1).map(([d, x]) => [d, x.min, x.at])]);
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
  let last = Promise.resolve();
  const sync = () => last = last.catch(() => {}).then(() => token() ? run() : undefined);

  return {
    REPO, merge, sync, hasToken: () => !!token(), lastSync: () => localStorage.getItem(SYNCED),
    plan: () => get(SAVED).plan, runs: () => get(SAVED).runs?.runs || [], sleep: () => ({ ...get(SAVED).sleep, ...load().sleep }), coach: () => ({ runs: {}, weeks: {}, ...get(SAVED).coach }),
    done: () => Object.fromEntries(Object.entries(load().done).filter(([, d]) => d.on || d.feel || d.note)), more: () => !!load().more?.on,
    tick: (day, on) => change((p, at) => { p.done[day] = { ...p.done[day], on, at }; }),
    feel: (day, feel) => change((p, at) => { p.done[day] = { ...p.done[day], feel, at }; }),
    note: (day, note) => change((p, at) => { p.done[day] = { ...p.done[day], note, at }; }),
    slept: (day, min) => change((p, at) => { p.sleep[day] = { min, at }; }),
    setMore: on => change((p, at) => { p.more = { on, at }; }),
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
