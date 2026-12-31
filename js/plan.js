// The plan as days, and what a run says. No screens and no storage, so that tools/test.mjs can try it.
const Plan = (() => {
  const at = day => new Date(day + "T12:00"), pad = n => String(n).padStart(2, "0");
  const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const plus = (day, n) => { const d = at(day); d.setDate(d.getDate() + n); return iso(d); };
  // The calendar's week number, as used in Sweden: weeks start on Monday, and a week belongs to the year of its Thursday.
  const week = day => { const d = at(day), thu = at(plus(day, 3 - (d.getDay() + 6) % 7)); return 1 + Math.floor(Math.round((thu - at(thu.getFullYear() + "-01-01")) / 864e5) / 7); };
  const pace = s => { s = Math.round(s); return Math.floor(s / 60) + ":" + pad(s % 60); };
  const kph = s => (3600 / s).toFixed(1);
  const blockKm = ([n, m]) => Math.round((20 / 8.25 + n * m / 7 + (n - 1) * 1.5 / 10) * 10) / 10;

  // Every planned run, given what's done so far: { day: { km } }, km only when it was measured.
  // The plan moves on only when the week's long run is done, at three quarters of its distance or more. Otherwise the same week comes back.
  // After two empty weeks it goes back one more. The last two weeks, taper and race, never move.
  function days(plan, done, now, more) {
    const weeks = more ? plan.more : plan.normal, last = weeks.length - 2, out = plan.warmup.map(([day, km]) => ({ day, kind: "easy", km, week: 0 }));
    let step = 0, empty = 0;
    weeks.forEach((_, i) => {
      const row = weeks[i >= last ? i : Math.min(step, last - 1)], mine = [];
      row.forEach((v, j) => {
        if (!v) return;
        const day = plus(plan.start, i * 7 + plan.days[j]), long = j === row.length - 1;
        mine.push(Array.isArray(v) ? { day, kind: "tempo", reps: v, km: blockKm(v), week: i + 1 } : v === "test" ? { day, kind: "test", km: 10, week: i + 1 } : { day, kind: day === plan.race.day ? "race" : long ? "long" : "easy", km: v, week: i + 1 });
      });
      out.push(...mine);
      const end = mine.at(-1), over = plus(end.day, 1) < now || now > end.day && !!done[end.day], got = done[end.day];
      empty = over && !mine.some(x => done[x.day]) ? empty + 1 : 0;
      if (!over || got && (got.km == null || got.km >= end.km * .75)) step++; else if (empty === 2) step = Math.max(0, step - 1);
    });
    return out;
  }
  // Which measured run belongs to which planned day: the same day, or else the day before or after when nothing else was run that day.
  function match(planned, runs) {
    const by = {}, used = new Set(), from = planned[0]?.day || "9999";
    const take = (day, run) => { by[day] = run; used.add(run.id); };
    const free = runs.filter(r => r.day >= plus(from, -1)).sort((a, b) => b.km - a.km);
    for (const r of free) if (!by[r.day] && planned.some(x => x.day === r.day)) take(r.day, r);
    for (const r of free) if (!used.has(r.id) && !planned.some(x => x.day === r.day)) { const x = planned.find(x => !by[x.day] && (x.day === plus(r.day, 1) || x.day === plus(r.day, -1))); if (x) take(x.day, r); }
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
    const calm = plan && ["easy", "long"].includes(planned?.kind), hot = calm && all < plan.paces.easy - 25, far = calm && run.km > planned.km * 1.15 + .3;
    if (planned?.kind === "tempo") return { main: `Your fastest km was ${pace(Math.min(...ps))}.`, why: `The slowest was ${pace(Math.max(...ps))}, which includes the jogs between the blocks.${plan ? ` The blocks were meant to be around ${pace(plan.paces.tempo)}.` : ""}`, next: "Aim for every block at the same speed, the last like the first." };
    const shape = jump >= 25 ? `Stop and go. Your pace swung between ${pace(Math.min(...ps))} and ${pace(Math.max(...ps))}.` : gap >= 20 ? `You faded. The ${two}.` : gap <= -12 ? `You got faster. The ${two}.` : `Steady. The ${two}.`;
    const why = kick ? `You sprinted the last ${Math.round(end[3] / 10) * 10} m at ${pace(p(end))}.` : h1 && h2 - h1 >= 12 ? `Your heart rate climbed from ${Math.round(h1)} to ${Math.round(h2)}.` : s1 && s2 && s1 - s2 >= 5 ? `Your steps slowed from ${Math.round(s1)} to ${Math.round(s2)} a minute.` : h1 ? `Your heart rate held around ${Math.round(mean(k, x => x[1]))}.` : "";
    const next = hot ? `Start at ${pace(plan.paces.easy)} and stay there.` : far ? "Stop at the plan next time. You can't bank km." : jump >= 25 ? "Keep one pace the whole way." : gap >= 20 ? `Start at ${pace(Math.round((a + 20) / 5) * 5)}. Finish with something left.` : kick && !race ? "Skip the sprint on easy days." : gap <= -12 ? "Pace it like this again." : "More of these.";
    const main = hot ? `Too fast for an easy day: ${pace(all)}, not ${pace(plan.paces.easy)}.` : far ? `Further than planned: ${run.km} km, not ${planned.km}.` : calm && jump < 25 && gap < 20 ? "That's what easy looks like." : "";
    return main ? { main, why: shape + (kick ? " " + why : ""), next } : { main: shape, why, next };
  }
  // One sentence for each graph of a run. track: [metres, seconds, heart rate, steps, bounce, ground] for each stretch; usual: this runner's averages.
  function remarks(track, plan, usual = {}) {
    const l = track.filter(x => x[0] > 0 && x[1] > 0), out = {};
    if (l.length < 3) return out;
    const p = x => Math.min(900, x[1] / x[0] * 1000), mean = (k, f) => { const ok = k.filter(x => f(x) > 0), w = ok.reduce((a, x) => a + x[1], 0); return w ? ok.reduce((a, x) => a + f(x) * x[1], 0) / w : 0; };
    const n = Math.max(1, Math.round(l.length / 4)), start = l.slice(0, n), end = l.slice(-n), order = [...l].sort((a, b) => p(a) - p(b)), fast = order.slice(0, n), slow = order.slice(-n), wide = mean(slow, p) - mean(fast, p), drift = mean(end, p) - mean(start, p);
    out.pace = wide < 25 ? "Nearly flat, which is what steady looks like." : drift >= 20 && drift > wide * .6 ? `You slowed down along the way: ${pace(mean(start, p))} at first, ${pace(mean(end, p))} at the end.` : drift <= -20 && -drift > wide * .6 ? `You sped up along the way: ${pace(mean(start, p))} at first, ${pace(mean(end, p))} at the end.` : `Up and down: about ${pace(mean(fast, p))} in the fast parts, ${pace(mean(slow, p))} in the slow ones.`;
    const h = x => x[2], timed = l.filter(x => h(x) > 0), over = Math.round(timed.filter(x => h(x) > plan.ceiling).reduce((a, x) => a + x[1], 0) / 60), all = Math.round(timed.reduce((a, x) => a + x[1], 0) / 60), late = l.slice(n), climb = mean(end, h) - mean(late.slice(0, n), h);
    if (timed.length) out.heart = (over ? `Above ${plan.ceiling} for ${over} of ${all} minutes.` : `Under ${plan.ceiling} all the way.`) + (climb >= 8 ? " It kept climbing." : climb <= 4 && l.length > 20 ? " Level once you were warm." : "");
    // The rest follows from speed, so it is read against speed: the fastest quarter of the run and the slowest.
    const follow = (i, d, same, moves, fmt) => { const a = mean(fast, x => x[i]), b = mean(slow, x => x[i]); return a && b ? wide < 25 || Math.abs(a - b) < d ? same : moves(fmt(a), fmt(b), a > b) : undefined; };
    const near = (v, u, d, unit, fmt) => u ? Math.abs(v - u) < d ? " Normal for you." : ` Your usual is ${fmt(u)}${unit}.` : "", int = v => String(Math.round(v)), one = v => v.toFixed(1);
    out.steps = follow(3, 5, "A steady rhythm all the way.", (a, b, up) => up ? `${a} when fast, ${b} when slow. Try to keep the rhythm and shorten the step.` : `${a} when fast, ${b} when slow.`, int);
    out.bounce = follow(4, .5, "The same at every speed.", (a, b) => `${a} cm when fast, ${b} cm when slow.`, one);
    if (out.bounce) out.bounce += near(mean(l, x => x[4]), usual.bounce, .4, " cm", one);
    out.ground = follow(5, 15, "The same at every speed.", (a, b) => `${a} ms when fast, ${b} ms when slow.`, int);
    if (out.ground) out.ground += near(mean(l, x => x[5]), usual.ground, 12, " ms", int);
    return out;
  }
  return { at, iso, plus, remarks, week, pace, kph, days, match, read };
})();
if (typeof module !== "undefined") module.exports = Plan;
