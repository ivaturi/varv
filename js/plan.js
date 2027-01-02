// The plan as days, and what a run says. No screens and no storage, so that tools/test.mjs can try it.
const Plan = (() => {
  const at = day => new Date(day + "T12:00"), pad = n => String(n).padStart(2, "0");
  const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const plus = (day, n) => { const d = at(day); d.setDate(d.getDate() + n); return iso(d); };
  // The calendar's week number, as used in Sweden: weeks start on Monday, and a week belongs to the year of its Thursday.
  const week = day => { const d = at(day), thu = at(plus(day, 3 - (d.getDay() + 6) % 7)); return 1 + Math.floor(Math.round((thu - at(thu.getFullYear() + "-01-01")) / 864e5) / 7); };
  const pace = s => { s = Math.round(s); return Math.floor(s / 60) + ":" + pad(s % 60); };
  const kph = s => (3600 / s).toFixed(1);
  // A part of a run, { s } by time or { m } by distance, as a number and its unit
  const size = a => a.m >= 0 ? a.m < 1000 ? [a.m, "m"] : [+(a.m / 1000).toFixed(2), "km"] : a.s && (a.s < 60 || a.s < 120 && a.s % 60) ? [a.s, "sec"] : [a.s % 60 ? pace(a.s) : a.s / 60, "min"], amount = a => size(a).join(" ");
  // Several parts in words: "1, 2, 3, 2 and 1 min". Each has its own unit when they differ. say: how one of them is written.
  const row = (l, say = (t => t)) => { const mins = l.every(a => a.s >= 60), of = a => mins ? [a.s % 60 ? pace(a.s) : a.s / 60, "min"] : size(a), one = new Set(l.map(a => of(a)[1])).size === 1, w = l.map((a, i) => say(one && i < l.length - 1 ? String(of(a)[0]) : of(a).join(" "), i)); return w.length > 1 ? `${w.slice(0, -1).join(", ")} and ${w.at(-1)}` : w.join(""); };
  // The blocks of a run that differ in length, in words, and how often the whole row comes
  const rounds = p => `${p.sets > 1 ? `${p.sets} times ` : ""}${row(p.each)}`;
  const blockKm = ([n, m]) => Math.round((20 / 8.25 + n * m / 7 + (n - 1) * 1.5 / 10) * 10) / 10;

  // A planned run goes by what you made of its kind, unless you changed that one day yourself (told). kinds: your kinds of runs, as saved, where old has what a kind was before each change, { to, pace, parts, km, base }.
  // A run from before a change keeps what it was then. On the day itself, the time it was run decides, or else it counts as from before.
  function wear(x, kinds, done) {
    const k = kinds?.[x.as || x.kind]; if (!k || x.told || x.kind === "race" || x.kind === "test") return x;
    const old = k.old || (k.at && !k.base && (k.pace || k.parts) ? [{ to: k.at }] : []), ran = done[x.day];
    const before = to => { const d = new Date(to), day = iso(d); return x.day < day || x.day === day && !!ran && !(ran.at > `${pad(d.getHours())}:${pad(d.getMinutes())}`); };
    const then = old.find(o => before(o.to)), v = then || k;
    if (!v.pace && !v.parts && (then || !k.old)) return x;
    // Back to Varv's own: a run that was saved with the blocks you had gets Varv's first ones
    const { pace, parts, reps, unit, ...rest } = x, kind = x.as && v.base || x.kind, own = parts ? { tempo: [4, 3], intervals: [5, 3] }[kind] : reps, p = v.parts;
    const y = { ...rest, kind, ...(v.pace && { pace: v.pace }), ...(p ? { parts: p, ...(p.n && { ...(!p.each && { reps: [p.n, size(p.on)[0]], unit: size(p.on)[1] }), ...(v.km && { km: v.km }) }) } : own && { reps: own, ...(parts && { km: blockKm(own) }) }) };
    return x.min && v.pace ? { ...y, km: Math.round(x.min * 600 / v.pace) / 10 } : y;
  }

  // Every planned run, given what's done so far: { day: { km } }, km only when it was measured.
  // The plan moves on only when the week's long run is done, at three quarters of its distance or more. Otherwise the same week comes back.
  // After two empty weeks it goes back one more. The last two weeks, taper and race, never move.
  // own is what you chose yourself: weeks, { monday: { days: [0 to 6] } }, the days to run in that week, and runs, { day: { kind, km, reps, min, pace, parts, as } or { rest } }, a single day. as: the id of your own kind of run, when kind is only what it works like. parts: its own intervals, as Guide reads them. min: a run by time, where km is only what its pace would make of it.
  function days(plan, done, now, own) {
    const { more, weeks: chosen = {}, runs: set = {}, kinds } = own && typeof own === "object" ? own : { more: !!own };
    const weeks = more ? plan.more : plan.normal, last = weeks.length - 2, out = [...(plan.past || []).map(x => ({ ...x, week: 0 })), ...plan.warmup.map(([day, km]) => ({ day, kind: "easy", km, week: 0, ...(plan.walk?.[0] && { walk: plan.walk[0] }) }))];
    const change = (list, from, to, week) => {
      const kept = list.filter(x => !(set[x.day] && !set[x.day].none) || x.kind === "race");
      for (const [day, r] of Object.entries(set)) if (!r.none && !r.rest && day >= from && day <= to && !kept.some(x => x.day === day)) kept.push({ day, kind: r.kind, km: r.reps ? blockKm(r.reps) : r.km, ...(r.reps && { reps: r.reps }), ...(r.parts && { parts: r.parts }), ...(r.parts?.n && !r.parts.each && { reps: [r.parts.n, size(r.parts.on)[0]], unit: size(r.parts.on)[1] }), ...(r.min && { min: r.min }), ...(r.pace && { pace: r.pace }), ...(r.as && { as: r.as }), ...(r.told && { told: true }), week, own: true });
      return kept.sort((a, b) => a.day < b.day ? -1 : 1);
    };
    const before = change(out.splice(0), "0000", plus(plan.start, -1), 0); out.push(...before);
    let step = 0, empty = 0, i = 0;
    // A plan without a race has no last day: a week that comes back makes it a week longer.
    for (; plan.open ? step < weeks.length && i < 500 : i < weeks.length; i++) {
      const at_ = plan.open ? step : i >= last ? i : Math.max(0, Math.min(step, last - 1)), monday = plus(plan.start, i * 7), row = spread(plan, weeks[at_], plan.more[at_], (chosen[monday] && !chosen[monday].none && chosen[monday].days) || plan.pick, !plan.open && i === weeks.length - 1 ? days_(monday, plan.race.day) : -1);
      const mine = change(row.map(([d, v, long]) => {
        const day = plus(monday, d);
        return Array.isArray(v) ? { day, kind: "tempo", reps: v, km: blockKm(v), week: i + 1 } : v === "test" ? { day, kind: "test", km: 10, week: i + 1 } : { day, kind: day === plan.race?.day ? "race" : long ? "long" : "easy", km: v, week: i + 1, ...(plan.walk?.[at_] && { walk: plan.walk[at_] }) };
      }), monday, plus(monday, 6), i + 1);
      out.push(...mine);
      // A week counts when its long run was done, at three quarters or more. In a week you changed, a run that you put in yourself can do that too, on any day.
      const far = weeks[at_].at(-1), goal = (far === "test" ? 10 : far) * .75, mineNow = !!(chosen[monday] && !chosen[monday].none) || Object.entries(set).some(([day, r]) => !r.none && day >= monday && day <= plus(monday, 6)), end = mine.at(-1)?.day || plus(monday, 6), over = plus(end, 1) < now || now > end && !!done[end];
      const could = mineNow ? mine.filter(x => x.own || ["long", "test", "race"].includes(x.kind)) : mine.slice(-1);
      empty = over && !mine.some(x => done[x.day]) ? empty + 1 : 0;
      if (over ? could.some(x => done[x.day] && (done[x.day].km ?? x.km) >= goal) : !mineNow || could.some(x => x.km >= goal)) step++; else if (over && empty === 2) step = Math.max(0, step - 1);
    }
    // What you put in by hand after the plan's last week. It belongs to no week of the plan, so it moves nothing.
    const after = plus(plan.start, i * 7);
    out.push(...change([], after, "9999", 999).map(x => ({ ...x, after: true })));
    return kinds ? out.map(x => wear(x, kinds, done)) : out;
  }
  const days_ = (a, b) => Math.round((at(b) - at(a)) / 864e5);
  // One week of the plan on the days you picked, as [weekday, value, long?]. The long run goes on Saturday, or else Sunday, or else your last day.
  // A hard run goes as far from it as your days allow. Without a pick, the plan's own days are used.
  function spread(plan, row, four, pick, race) {
    if (!pick) return row.map((v, j) => [plan.days[j], v, j === row.length - 1]).filter(x => x[1]);
    const long = race >= 0 ? race : pick.includes(5) ? 5 : pick.includes(6) ? 6 : Math.max(...pick), rest = pick.filter(d => d !== long && (race < 0 || d < race - 1)).sort((a, b) => a - b), [first, mid] = row, extra = row[2] || four?.[2] || 4, out = [[long, row.at(-1), true]];
    if (Array.isArray(mid) && rest.length) { const apart = d => Math.min((d - long + 7) % 7, (long - d + 7) % 7), hard = [...rest].sort((a, b) => apart(b) - apart(a) || a - b)[0]; out.push([hard, mid]); rest.splice(rest.indexOf(hard), 1); rest.forEach((d, k) => out.push([d, k ? extra : first])); }
    else rest.forEach((d, k) => out.push([d, rest.length === 1 ? mid : [first, mid][k] ?? extra]));
    return out.sort((a, b) => a[0] - b[0]);
  }
  // Which measured run belongs to which planned day: the same day, or else the day before or after when nothing else was run that day.
  // picks: what you chose yourself, { day: a run's id, or "none" }. That always wins.
  function match(planned, runs, picks = {}) {
    const by = {}, used = new Set(), from = planned[0]?.day || "9999";
    const take = (day, run) => { by[day] = run; used.add(run.id); };
    for (const x of planned) { const run = runs.find(r => r.id === picks[x.day]); if (run && !used.has(run.id)) take(x.day, run); }
    const open = day => !by[day] && picks[day] !== "none";
    const free = runs.filter(r => r.day >= plus(from, -1)).sort((a, b) => b.km - a.km);
    for (const r of free) if (!used.has(r.id) && open(r.day) && planned.some(x => x.day === r.day)) take(r.day, r);
    for (const r of free) if (!used.has(r.id) && !planned.some(x => x.day === r.day)) { const x = planned.find(x => open(x.day) && (x.day === plus(r.day, 1) || x.day === plus(r.day, -1))); if (x) take(x.day, r); }
    return { by, used };
  }

  // What a run says, by the same rules for every run: what mattered most, what lay behind it, and one thing to try.
  function read(run, { planned, plan } = {}) {
    const k = (run.splits || []).filter(x => x[3] >= 100), big = k.filter(x => x[3] >= 500), race = !!run.name || ["race", "test"].includes(planned?.kind);
    if (big.length < 3) return { main: "Too short to say much.", why: "", next: "" };
    const n = Math.max(1, Math.floor(big.length / 3)), p = x => x[0] / x[3] * 1000, sum = (l, f) => l.reduce((a, x) => a + f(x), 0), mean = (l, f) => sum(l, x => f(x) * x[3]) / sum(l, x => x[3]);
    const A = big.slice(0, n), B = big.slice(-n), all = mean(k, p), a = mean(A, p), b = mean(B, p), gap = b - a, jump = (sum(big.slice(1).map((x, i) => Math.abs(p(x) - p(big[i]))), x => x) - Math.abs(p(big.at(-1)) - p(big[0]))) / (big.length - 1);   // back and forth, beyond a steady rise or fall
    const h1 = mean(A, x => x[1]), h2 = mean(B, x => x[1]), s1 = mean(A, x => x[2]), s2 = mean(B, x => x[2]), end = k.at(-1), kick = end[3] < 800 && p(end) < all - 40;
    const of = l => { const km = Math.round(sum(l, x => x[3]) / 1000); return km === 1 ? "km" : km + " km"; }, ps = big.map(p), two = `first ${of(A)} averaged ${pace(a)} and the last ${of(B)} averaged ${pace(b)}`;
    const calm = plan && ["easy", "long"].includes(planned?.kind), hot = calm && all < (planned.pace || plan.paces.easy) - 25, far = calm && !planned.min && run.km > planned.km * 1.15 + .3;
    if (["tempo", "intervals"].includes(planned?.kind)) return { main: `Your fastest km was ${pace(Math.min(...ps))}.`, why: `The slowest was ${pace(Math.max(...ps))}, which includes the jogs between the blocks.${plan ? ` The blocks were meant to be around ${pace(planned.pace || plan.paces.tempo - (planned.kind === "intervals" ? 20 : 0))}.` : ""}`, next: "Aim for every block at the same speed, the last like the first." };
    const shape = jump >= 25 ? `Stop and go. Your pace swung between ${pace(Math.min(...ps))} and ${pace(Math.max(...ps))}.` : gap >= 20 ? `You faded. The ${two}.` : gap <= -12 ? `You got faster. The ${two}.` : `Steady. The ${two}.`;
    const why = kick ? `You sprinted the last ${Math.round(end[3] / 10) * 10} m at ${pace(p(end))}.` : h1 && h2 - h1 >= 12 ? `Your heart rate climbed from ${Math.round(h1)} to ${Math.round(h2)}.` : s1 && s2 && s1 - s2 >= 5 ? `Your steps slowed from ${Math.round(s1)} to ${Math.round(s2)} a minute.` : h1 ? `Your heart rate held around ${Math.round(mean(k, x => x[1]))}.` : "";
    const next = hot ? `Start at ${pace(planned.pace || plan.paces.easy)} and stay there.` : far ? "Stop at the plan next time. You can't bank km." : jump >= 25 ? "Keep one pace the whole way." : gap >= 20 ? `Start at ${pace(Math.round((a + 20) / 5) * 5)}. Finish with something left.` : kick && !race ? "Skip the sprint on easy days." : gap <= -12 ? "Pace it like this again." : "More of these.";
    const main = hot ? `Too fast for an easy day: ${pace(all)}, not ${pace(planned.pace || plan.paces.easy)}.` : far ? `Further than planned: ${run.km} km, not ${planned.km}.` : calm && jump < 25 && gap < 20 ? "That's what easy looks like." : "";
    return main ? { main, verdict: true, why: shape + (kick ? " " + why : ""), next } : { main: shape, why, next };
  }
  // On a treadmill the watch guesses the distance. entry.km is what the treadmill said, and everything measured in metres follows it.
  function adjust(run, entry) {
    if (!(entry?.km > 0) || !run.km) return run;
    const f = entry.km / run.km, m = v => Math.round(v * f);
    return { ...run, km: entry.km, fixed: true, watchKm: run.km, splits: (run.splits || []).map(([s, h, c, d]) => [s, h, c, m(d)]), ...(run.laps && { laps: run.laps.map(([s, h, c, d]) => [s, h, c, m(d)]) }), ...(run.track && { track: run.track.map(([d, ...rest]) => [m(d), ...rest]) }), ...(run.stride && { stride: Math.round(run.stride * f * 100) / 100 }) };
  }
  // "1:50", "52:30" or "1:05:00" for a distance, as seconds. Two numbers are hours and minutes when that gives a pace someone could run, or else minutes and seconds.
  function duration(text, km) {
    const n = String(text).trim().split(/[:.]/).map(Number);
    if (!text || n.some(x => !(x >= 0)) || n.length < 2 || n.length > 3) return 0;
    if (n.length === 3) return n[0] * 3600 + n[1] * 60 + n[2];
    const long = n[0] * 3600 + n[1] * 60; return long / km >= 150 && long / km <= 900 ? long : n[0] * 60 + n[1];
  }
  // A new target for the race. It moves the race's own paces, the 10 km test and its cutoff. Easy and tempo runs stay, since they follow what you can do now.
  const span = s => { const m = Math.round(s / 60); return m >= 60 ? `${Math.floor(m / 60)}:${pad(m % 60)}` : pace(s); };
  function target(plan, p) {
    const r = plan.race, was = r?.goal ? duration(r.goal, r.km) / r.km : 0;
    if (!r || !(p > 0) || Math.abs(p - was) < .5) return plan;
    const goal = span(p * r.km), base = Math.round(p);
    return { ...plan, race: { ...r, goal, paces: [base + 6, base - 9, base - 14] }, paces: { ...plan.paces, race: base - 7, ...(was && { test: Math.round(plan.paces.test * p / was) }) }, ...(plan.testLine && { testLine: `${Math.ceil(p * r.km * (10 / r.km) ** 1.06 / 60)} minutes or faster keeps ${goal} alive.` }) };
  }
  // A plan made from a rough answer has guessed paces. Three calm runs settle them: the middle one counts.
  function tune(plan, runs, feelOf = () => 0) {
    if (!plan?.guess) return plan;
    const l = runs.filter(r => r.day >= plan.made && r.s > 0 && r.km >= 1.5 && !(r.tread && !r.fixed) && !(feelOf(r) > 6)).slice(-8).map(r => r.s / r.km).sort((a, b) => a - b);
    if (l.length < 3) return plan;
    const easy = Math.round(l[Math.floor(l.length / 2)] / 5) * 5, f = easy / plan.paces.easy, five = v => Math.round(v * f / 5) * 5, { guess, ...rest } = plan;
    return { ...rest, paces: { ...plan.paces, easy, slow: easy + 15, tempo: five(plan.paces.tempo), test: five(plan.paces.test), ...(!plan.race?.goal && { race: five(plan.paces.race) }) } };
  }
  // The first day of what trends look at: this month, this year, or the last n months or years up to today.
  function since({ kind, n }, now) {
    if (kind === "days" || kind === "weeks") return plus(now, 1 - n * (kind === "weeks" ? 7 : 1));
    const d = at(now), day = d.getDate(); d.setDate(1); d.setMonth(d.getMonth() - (kind === "years" ? 12 * n : n)); d.setDate(Math.min(day, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()));
    return plus(iso(d), 1);
  }
  // The same stretch in even pieces, { from, to, unit }: days up to a month, weeks up to half a year, months up to two years, and then quarters. The first one is whole, so eight weeks can touch nine: most says how many there may be when the pieces are what was asked for.
  function pieces(from, now, most) {
    const n = Math.round((at(now) - at(from)) / 864e5) + 1, unit = n <= 31 ? "day" : n <= 190 ? "week" : n <= 800 ? "month" : "quarter", out = [], m = { month: 1, quarter: 3 }[unit], start = m === 3 ? `${from.slice(0, 5)}${String(Math.floor((from.slice(5, 7) - 1) / 3) * 3 + 1).padStart(2, "0")}-01` : from.slice(0, 7) + "-01";
    for (let a = unit === "week" ? plus(from, -((at(from).getDay() + 6) % 7)) : m ? start : from; a <= now;) { let b = a; if (unit === "week") b = plus(a, 6); else if (m) { const d = at(a); d.setMonth(d.getMonth() + m); b = plus(iso(d), -1); } out.push({ from: a, to: b, unit }); a = plus(b, 1); }
    return unit === "month" || unit === "week" ? out.slice(-(most || out.length)) : out;
  }
  // The run of an event: the one you connected, or else the longest on its day.
  // What kind of run it was, from what you wrote about it. Nothing when the words don't say.
  const kindOf = words => {
    const w = (words || "").toLowerCase(), t = w.split("\n")[0];
    return /hill rep/.test(w) ? "hills" : /on ?\/? ?offs?\b|onoff|\b\d+s\b.*reps|\d00s\b|under and overs|practice k|up downs|intervals?\b/.test(t) || /reps of/.test(w) ? "intervals" : /\b(easy|recovery) run/.test(t) ? "easy" : /staircase/.test(t) ? "stairs" : /progression|ladder/.test(t) ? "progression" : /\blong\s+run/.test(t) && !/supposed/.test(t) ? "long" : /tempo/.test(t) ? "tempo" : /endurance \d/.test(w) || /endurance/.test(t) ? "endurance" : "";
  };
  const runOf = (event, runs) => event.run === "none" ? undefined : event.run ? runs.find(r => r.id === event.run) : runs.filter(r => r.day === event.day).sort((a, b) => b.km - a.km)[0];
  // Shoes: { id: { name, base, since, limit, gone } }. base is what was on them before the log. A run is in the pair picked for it, or else in the pair worn since the latest day.
  const shoeOf = (run, entry, shoes) => entry?.shoe ?? run.shoe ?? Object.entries(shoes).filter(([, s]) => s.since && s.since <= run.day).sort(([, a], [, b]) => a.since < b.since ? 1 : a.since > b.since ? -1 : a.at < b.at ? 1 : -1)[0]?.[0];
  function shoeKm(runs, entryOf, shoes) {
    const km = Object.fromEntries(Object.entries(shoes).map(([id, s]) => [id, s.base || 0]));
    for (const r of runs) { const id = shoeOf(r, entryOf(r), shoes); if (id in km) km[id] += r.km; }
    return km;
  }
  // What a graph of a run means, or what to do about it. Never what it shows, and nothing when there is nothing to say.
  // track: [metres, seconds, heart rate, steps, bounce, ground] for each stretch; usual: this runner's averages.
  function remarks(track, plan, usual = {}, kind = "easy") {
    const l = track.filter(x => x[0] > 0 && x[1] > 0), out = {};
    if (l.length < 3) return out;
    const p = x => Math.min(900, x[1] / x[0] * 1000), mean = (k, f) => { const ok = k.filter(x => f(x) > 0), w = ok.reduce((a, x) => a + x[1], 0); return w ? ok.reduce((a, x) => a + f(x) * x[1], 0) / w : 0; };
    const n = Math.max(1, Math.round(l.length / 4)), start = l.slice(0, n), end = l.slice(-n), order = [...l].sort((a, b) => p(a) - p(b)), fast = order.slice(0, n), slow = order.slice(-n), wide = mean(slow, p) - mean(fast, p), drift = mean(end, p) - mean(start, p);
    if (!["tempo", "intervals"].includes(kind)) out.pace = wide < 25 ? "You own this pace." : drift >= 20 && drift > wide * .6 ? "You started faster than you could hold. Start slower and you'll finish faster." : drift <= -20 && -drift > wide * .6 ? "You had something left. That's the right way round." : "Every surge costs more than the slow part gives back. One pace would have felt easier.";
    const timed = l.filter(x => x[2] > 0), sec = k => k.reduce((a, x) => a + x[1], 0), over = sec(timed.filter(x => x[2] > (plan.ceiling || 999))) / (sec(timed) || 1);
    if (timed.length && plan.ceiling && ["easy", "long"].includes(kind)) out.heart = over > .4 ? "Your body will count this as a hard day. Give it an easy one next." : over < .05 ? "This is where the engine gets built." : mean(end, x => x[2]) - mean(l.slice(n, 2 * n), x => x[2]) >= 8 && drift > -20 ? "The same speed cost more and more. Easy km fix that, hard ones don't." : "Close to the edge. A little slower does the same good for less.";
    if (wide >= 25 && mean(fast, x => x[3]) - mean(slow, x => x[3]) >= 8) out.steps = "You slow down by losing the rhythm. Keep your feet quick and take smaller steps. It's kinder to your knees.";
    if (usual.bounce && mean(l, x => x[4]) - usual.bounce >= .5) out.bounce = "You spent more than usual on going up. Picture a low ceiling.";
    if (usual.ground && mean(l, x => x[5]) - usual.ground >= 15) out.ground = "Heavier feet than usual. That can be tiredness.";
    return out;
  }
  // Five zones of pace, from your easy and your tempo pace: where each one ends, from slow to fast. None while the paces are only a guess.
  const PACES = ["easy", "steady", "tempo", "fast", "all out"];
  const paceZones = plan => { const e = plan?.paces?.easy, t = plan?.paces?.tempo; return plan?.guess || !(e - t > 20) ? null : [.5, .13, -.28, -.73].map(f => Math.round(t + f * (e - t))); };
  const zoneOfPace = (sec, ends) => ends.filter(e => sec < e).length, zoneOfHeart = (beat, tops) => tops.filter(t => beat > t).length;
  // Each weight with the average of the four weeks up to it
  const steady = list => list.map((w, i) => { const l = list.slice(0, i + 1).filter(x => x.day > plus(w.day, -28)); return { ...w, mean: l.reduce((a, x) => a + x.kg, 0) / l.length }; });
  return { size, amount, row, rounds, at, iso, plus, steady, since, pieces, duration, target, tune, runOf, kindOf, adjust, shoeOf, shoeKm, remarks, PACES, paceZones, zoneOfPace, zoneOfHeart, week, pace, kph, days, match, read };
})();
if (typeof module !== "undefined") module.exports = Plan;
