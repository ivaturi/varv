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
    return out;
  }
  // A month's is ready when the month is over, and on its last day. A year's from 31 December.
  const ready = (key, now) => (key.length === 4 ? key + "-12" : key) < plus(now, 1).slice(0, 7);
  return { cards, line, ready };
})();
if (typeof module !== "undefined") module.exports = Wrapped;
