// The cards of a month's or a year's wrapped. No screens here, so tools/test.mjs can try it. A card is { top, big, text, tone }, or { top, rows } for the months of a year, and only what stood out gets one.
const Wrapped = (() => {
  const { at, plus, pace } = Plan, round = Math.round, one = v => String(+v.toFixed(1)), sum = (l, f) => l.reduce((a, x) => a + (f(x) || 0), 0);
  const WORDS = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"], word = n => WORDS[n] || String(n), times = n => n === 2 ? "twice" : word(n) + " times", cap = s => s[0].toUpperCase() + s.slice(1);
  const say = (day, o) => at(day).toLocaleDateString("en-GB", o), dm = day => say(day, { day: "numeric", month: "long" }), weekday = day => say(day, { weekday: "long" }), month = day => say(day, { month: "long" }), days = (a, b) => round((at(b) - at(a)) / 864e5);
  const hours = s => s < 5400 ? `${round(s / 60)} minutes` : `${word(round(s / 3600))} hours`, clock = s => `${Math.floor(s / 3600)}:${String(Math.floor(s % 3600 / 60)).padStart(2, "0")}`;

  // The sentence worth remembering in a note: short, about you, with some feeling. Never about pain, and never a workout list.
  function line(note) {
    const good = String(note || "").split(/(?<=[.!?])\s+|\n+/).map(s => s.trim().replace(/\s*[:;]-?[()/\\DP|]+$/, "")).map(s => {
      const n = s.split(/\s+/).length;
      if (n < 4 || n > 15 || /\b(hurt|pain|injur|sick|broke|tendon|numb|froze|fuck|shit)/i.test(s) || /\d+ ?(x|m|k|km|s|min)\b.*\d/i.test(s) || !/[.!?]$/.test(s)) return null;
      return { s, score: (/\b(I|I'm|I’m|my)\b/.test(s) ? 2 : 0) + (/!$/.test(s) ? 2 : 0) + (/\b(died|gave up|awesome|proud|worth|finally|surprisingly|love|perfect|back now|made it|damn|managed|solid|tough|easier|difficult|wanted to stop|getting there)\b/i.test(s) ? 3 : 0) + (/^(plan|goal|target|wanted|supposed)\b/i.test(s) ? -2 : 0) };
    }).filter(Boolean).sort((a, b) => b.score - a.score)[0];
    return good && good.score > 1 ? good : null;
  }
  // What a distance or a time is like. Each is worked out from the real sum, and stays out when the sum is too small for it. Two of the same kind never meet in one wrapped.
  // The facts, looked up in December 2026: a track is 400 m, the space station flies about 400 km up and goes round in 93 minutes, space begins at 100 km, Everest is 8,849 m, the Øresund bridge 7,845 m, the Channel Tunnel 50.45 km, Manhattan 21.6 km,
  // the extended Lord of the Rings films 726 minutes and the first moonwalk 2:31. The walk from Bag End is an estimate by readers, after Fonstad's Atlas of Middle-earth.
  const count = n => n.toLocaleString("en-GB"), WALK = [[115, "Bucklebury"], [215, "Bree"], [385, "Weathertop"], [735, "Rivendell"], [1285, "Moria"], [1480, "Lothlórien"], [2865, "Mount Doom"]];
  const LIKE = [
    { kind: "laps", of: km => km >= 2 && ["easy", "in laps", `${count(Math.floor(km / .4))} laps`, "Of a running track. One lap is a varv."] },
    { kind: "space", of: km => km >= 400 ? ["long", "straight up", "the space station", `It flies about 400 km above you. You ran ${count(round(km))}.`] : km >= 100 && ["long", "straight up", "the edge of space", `It begins 100 km above you. You ran ${round(km)}.`] },
    { kind: "walk", of: km => { const i = WALK.findLastIndex(([at]) => km >= at), next = WALK[i + 1]; return i >= 0 && ["easy", "on foot from Bag End", WALK[i][1], `About ${count(WALK[i][0])} km. ${next ? `${next[1]} is next.` : "The ring is gone."}`]; } },
    { kind: "sea", of: km => km >= 2 * 7.845 && ["long", "over the sea", `${count(Math.floor(km / 7.845))} crossings`, "Of the Øresund bridge, from shore to shore."] },
    { kind: "sea", of: km => km >= 2 * 50.45 && ["long", "under the sea", `${count(Math.floor(km / 50.45))} crossings`, "Of the Channel Tunnel, from end to end."] },
    { kind: "high", of: km => km >= 2 * 8.849 && ["hard", "stood on end", `${count(Math.floor(km / 8.849))} Everests`, "One on top of the other, each from the sea up."] },
    { kind: "city", of: km => km >= 2 * 21.6 && ["easy", "end to end", `${count(Math.floor(km / 21.6))} Manhattans`, "The whole island, from top to bottom."] },
    { kind: "film", of: (km, s) => { const n = s / 60 / 726, k = round(n); return n >= .95 && ["hard", "your time", k === 1 ? "one trilogy" : `${word(k)} trilogies`, `The Lord of the Rings, extended. ${n < k ? "Nearly" : "At least"} ${k === 1 ? "once" : times(k)} over.`]; } },
    { kind: "moon", of: (km, s) => s >= 2 * 9060 && ["long", "on the Moon", `${count(Math.floor(s / 9060))} moonwalks`, "The first one took two and a half hours."] },
    { kind: "orbit", of: (km, s) => s >= 2 * 5580 && ["easy", "in your time", `${count(Math.floor(s / 5580))} orbits`, "The space station goes round the Earth every 93 minutes."] },
  ];
  // Drawn by the year, so a wrapped keeps its own each time you open it. A month gets two of those used least in the months before it. A year gets three: two of the far ones, that months rarely reach, and one of the rest.
  const FAR = ["space", "walk", "film"];
  function like(key, all) {
    const year = key.slice(0, 4), l = [...LIKE], used = new Map(l.map(x => [x, 0])); let seed = Number(year);
    const next = () => (seed = (seed * 16807 + 11) % 2147483647) / 2147483647; next(); next();
    for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(next() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; }
    const draw = (k, from, n) => { const runs = all.filter(r => r.day.startsWith(k)), km = sum(runs, r => r.km), s = sum(runs, r => r.s), out = []; for (const x of from) { const c = out.length < n && !out.some(o => o.kind === x.kind) && x.of(km, s); if (c) out.push({ x, kind: x.kind, card: { tone: c[0], top: c[1], big: c[2], text: c[3] } }); } return out; };
    if (key.length === 4) { const far = draw(year, l.filter(x => FAR.includes(x.kind)), 2); return [...far, ...draw(year, l.filter(x => !FAR.includes(x.kind)), 3 - far.length)].map(o => o.card); }
    for (let m = 1; ; m++) { const k = `${year}-${String(m).padStart(2, "0")}`, out = draw(k, [...l].sort((a, b) => used.get(a) - used.get(b)), 2); if (k >= key) return out.map(o => o.card); out.forEach(o => used.set(o.x, used.get(o.x) + 1)); }
  }
  // all: every run, oldest first. key: "2026" or "2026-05". noteOf and shoeOf give a run's note and its pair's name. plan is for the race at the end.
  function cards(all, key, { plan, now, noteOf = r => r.words, shoeOf = () => "" }) {
    const l = all.filter(r => r.day.startsWith(key)), year = key.length === 4, out = [], add = (tone, top, big, text) => out.push({ tone, top, big, text });
    if (!l.length) return [];
    const km = sum(l, r => r.km), secs = sum(l, r => r.s), early = l.filter(r => r.at && r.at < "06:00").length, name = year ? key : month(key + "-15").toLowerCase();
    add("easy", name, "wrapped", `${cap(word(l.length))} ${l.length === 1 ? "run" : "runs"}. ${cap(hours(secs))}.${early > 1 ? ` ${cap(word(early))} of them before six in the morning.` : ""}`);
    const laps = plan.race ? Math.floor(km / plan.race.km) : 0, before = year ? 0 : sum(all.filter(r => r.day.startsWith(plus(key + "-01", -1).slice(0, 7))), r => r.km);
    add("easy", "you ran", round(km) + " km", laps > 1 ? `That's ${plan.race.name} ${times(laps)}.` : before && km > before + 5 ? `${round(km) - round(before)} more than the month before.` : `At ${pace(secs / km)} per km.`);
    if (year) {
      // Distance, time and pace for each month, with the best of each. Pace only counts where it was measured, and over at least 10 km.
      const of = Array.from({ length: 12 }, (_, i) => l.filter(r => Number(r.day.slice(5, 7)) === i + 1)), sure = k => k.filter(r => !r.tread || r.fixed), names = of.map((_, i) => month(`${key}-${String(i + 1).padStart(2, "0")}-15`).toLowerCase());
      const row = (label, values, fmt, best = Math.max) => { const have = values.filter(v => v > 0); if (!have.length) return null; const top = best(...have), at = values.indexOf(top); return { label, values, at, text: `${names[at]}, ${fmt(top)}` }; };
      const rows = [row("distance", of.map(k => sum(k, r => r.km)), v => round(v) + " km"), row("time", of.map(k => sum(k, r => r.s)), v => clock(v) + " h"), row("pace", of.map(k => { const m = sure(k), d = sum(m, r => r.km); return d >= 10 ? sum(m, r => r.s) / d : 0; }), v => pace(v) + " per km", Math.min)].filter(Boolean);
      if (of.filter(k => k.length).length > 2) out.push({ top: "your best months", big: "", text: "", tone: "long", rows });
    }
    const far = [...l].sort((a, b) => b.km - a.km)[0], earlier = all.filter(r => r.day < far.day), record = !year && earlier.length > 5 && far.km > Math.max(...earlier.map(r => r.km));
    if (l.length > 1) add("hard", "your longest", one(far.km) + " km", `${far.name ? cap(far.name) + ", " : ""}${dm(far.day)}. ${far.s >= 3600 ? clock(far.s) + " on your feet." : ""}${record ? " The furthest you had run so far." : ""}`.trim());
    // The way back after the longest break, when there was one
    let back = null;
    for (const r of l) { const i = all.indexOf(r), gap = i ? days(all[i - 1].day, r.day) : 0; if (gap > 21 && gap > (back?.gap || 0)) back = { gap, r }; }
    const quotes = l.filter(r => r !== back?.r).map(r => ({ r, q: line(noteOf(r)) })).filter(x => x.q).sort((a, b) => b.q.score - a.q.score || b.r.km - a.r.km);
    if (quotes[0]) {
      const { r, q } = quotes[0], later = all.find(x => x.day > r.day && days(r.day, x.day) <= 21 && x.km > r.km + 2 && x.day.startsWith(key.slice(0, 4)));
      add("easy", `your words, ${dm(r.day).toLowerCase()}`, `“${q.s}”`, later ? `${cap(word(days(r.day, later.day)))} days later you ran ${one(later.km)} km.` : `After ${one(r.km)} km.`);
    }
    const wd = {}; for (const r of l) { const d = wd[weekday(r.day)] ??= { n: 0, km: 0 }; d.n++; d.km += r.km; }
    const [fav, f] = Object.entries(wd).sort((a, b) => b[1].km - a[1].km)[0], first = l.filter(r => r.at).sort((a, b) => a.at < b.at ? -1 : 1)[0];
    if (l.length > 4 && f.n > 1) add("long", "your day", fav.toLowerCase(), `${cap(times(f.n))}, ${round(f.km)} km.${first && first.at < "06:00" ? ` Your earliest start was ${first.at}, on ${dm(first.day)}.` : ""}`);
    if (year) {
      const pairs = {}; for (const r of l) { const s = shoeOf(r); if (s) pairs[s] = (pairs[s] || 0) + r.km; }
      const [pair, on] = Object.entries(pairs).sort((a, b) => b[1] - a[1])[0] || [];
      if (pair) add("easy", "your shoes", pair, `They carried you ${round(on)} km.`);
    }
    if (back) { const q = line(noteOf(back.r)); add("hard", "the quiet part", `${back.gap} days`, `No running at all. Then you went out anyway.${q ? ` “${q.s}”` : ""}`); }
    if (year && plan.race?.goal && plan.race.day.slice(0, 4) === String(+key + 1)) {
      const last = [...all].reverse().find(r => r.name === plan.race.name);
      add("long", "next year", last ? `${clock(last.s)} → ${plan.race.goal}` : plan.race.goal, `${cap(plan.race.name)}, ${dm(plan.race.day)}. ${days(now, plan.race.day)} days to go.`);
    }
    // The first comparison follows the distance, and the others come one at a time between the cards after it
    like(key, all).forEach((c, i) => out.splice(Math.min(2 + i * 2, out.length), 0, c));
    return out;
  }
  // A month's is ready when the month is over, and on its last day. A year's from 31 December.
  const ready = (key, now) => (key.length === 4 ? key + "-12" : key) < plus(now, 1).slice(0, 7);
  return { cards, line, ready, like };
})();
if (typeof module !== "undefined") module.exports = Wrapped;
