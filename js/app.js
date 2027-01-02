// The screens: home (the goal and one run), the timeline (one line with every run), stats (a year in one graph, and its months), a run, the kinds of runs and a pace to slide, and settings with its pages.
(() => {
  const VERSION = "0.47.0", app = document.getElementById("app"), $ = q => app.querySelector(q);
  const { at, iso, plus, pace, kph } = Plan, esc = t => String(t).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
  const figures = t => esc(t).replace(/\d[\d.:×]*/g, `<span class="num">$&</span>`); // the numbers in a title
  const say = (day, o) => at(day).toLocaleDateString("en-GB", o).toLowerCase(), wd = d => say(d, { weekday: "long" }), dm = d => say(d, { day: "numeric", month: "short" }), short = d => say(d, { weekday: "short" }) + " " + at(d).getDate(), month = d => say(d, { month: "long" });
  const clock = s => { s = Math.round(s); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), two = n => String(n).padStart(2, "0"); return h ? `${h}:${two(m)}:${two(s % 60)}` : `${m}:${two(s % 60)}`; };
  const today = () => iso(new Date()), slept = min => `${Math.floor(min / 60)}h ${String(min % 60).padStart(2, "0")}`;
  let from = "home", secs = 0, km = 10, kinds_ = "runs", spots = {}, looking = "", last = "", wrap = { key: "", i: 0 };

  // The plan, with paces from your own runs when it started from a guess
  const thePlan = () => { const t = Store.done(); return Plan.tune(Store.plan(), Store.runs(), r => (t[r.id] || t[r.day])?.feel || 0); };
  // Everything the screens need: the plan's days, each with the run that belongs to it, and the runs that belong to none.
  // old: a plan you put away, as Store.before gives it. It knows nothing of what came after that day.
  function all(old) {
    const ticks = Store.done(), now = old?.until && old.until < today() ? old.until : today(), runs = old ? Store.runs().filter(r => r.day <= now) : Store.runs(), plan = old ? Plan.tune(old.plan, runs, r => (ticks[r.id] || ticks[r.day])?.feel || 0) : thePlan();
    if (!plan) return null;
    const own = old ? old.own : Store.own(), picks = Object.fromEntries(Object.entries(ticks).flatMap(([day, t]) => t.run ? [[day, t.run]] : []));
    // The plan moves with what's done, and what's done is matched to the plan: twice is enough to settle it, since the days stay the same.
    let days = Plan.days(plan, {}, plan.start, own), done = {};
    for (let i = 0; i < 2; i++) {
      const { by, used } = Plan.match(days, runs, picks);
      done = Object.fromEntries(days.flatMap(x => { const t = ticks[x.day], r = by[x.day]; return r ? [[x.day, { run: r, km: r.km, at: r.at, feel: t?.feel, note: t?.note }]] : t?.on ? [[x.day, { feel: t.feel, note: t.note }]] : []; }));
      days = Plan.days(plan, done, now, own);
      var extra = runs.filter(r => !used.has(r.id));
    }
    const slot = Object.fromEntries(Object.entries(done).flatMap(([day, g]) => g.run ? [[g.run.id, day]] : [])), key = run => slot[run.id] || run.id;
    days = days.map(x => done[x.day] && ticks[x.day]?.kind ? retold(x, ticks[x.day].kind) : x);
    return { plan, now, days, done, extra, ticks, key, shoes: Store.shoes(), shoeKm: Plan.shoeKm(runs, r => ticks[key(r)], Store.shoes()), sleep: Store.sleep(), coach: Store.coach(), guide: Guide(plan), own };
  }
  const hard = k => ["tempo", "intervals", "test", "race"].includes(k), tone = x => "k-" + (hard(x.kind) ? "hard" : x.kind === "long" ? "long" : "easy"), aim = (x, plan) => x.pace || plan.paces[x.kind] || (x.kind === "intervals" ? plan.paces.tempo - 20 : plan.paces.easy), at2 = s => `${pace(s)} pace, ${kph(s)} kph`, nums = (...l) => `<p class="nums">${l.map(([v, t]) => `<span><b>${v}</b> ${t}</span>`).join(" ")}</p>`, fast = s => [[pace(s), "pace"], [kph(s), "kph"]];
  // Until there are a few runs to go by, a pace would only be a guess, so it says how it should feel
  const how = (x, plan) => plan.guess && !x.pace ? hard(x.kind) ? x.kind === "race" ? "your own pace" : "hard, but steady" : "slow enough to talk" : at2(aim(x, plan));
  // The kinds of runs: Varv's, in this order, and then yours, oldest first. base is what one works like, for its color, its pace and what is said about it. gone: deleted, and kept only for the runs that have it.
  const CORE = ["easy", "long", "tempo", "test", "race", "strides", "intervals"], clean = t => String(t || "").replace(/[<>&"]/g, "").replace(/\s+/g, " ").trim().slice(0, 20).trim(); let known = null;
  const theKinds = () => known ||= (own => Object.fromEntries([...CORE, ...Object.keys(own).filter(id => own[id].base).sort()].map(id => [id, { ...own[id], id, base: own[id]?.base || id, name: clean(own[id]?.name) || id, mine: !!own[id]?.base }])))(Store.kinds());
  const inUse = () => Object.values(theKinds()).filter(k => !k.gone), label = x => theKinds()[x.as || x.kind]?.name || x.kind;
  // What you said a finished run was, as a planned run would say it. was: what the plan had.
  const saidToBe = id => { const k = theKinds()[id]; return k && { kind: k.base, ...(k.mine && { as: k.id }), ...(k.pace && { pace: k.pace }) }; };
  const retold = (x, id) => { const k = saidToBe(id), { day, week, km, min, after } = x; return !k || x.kind === "race" || k.kind === x.kind && k.as === x.as ? x : { day, week, km, ...(min && { min }), ...(after && { after }), ...k, was: x }; };
  const EFFORT = { easy: "low", tempo: "medium", intervals: "high" }; // how hard the rounds of a run are, by what it works like
  const sets = x => `${x.reps[0]} × ${x.reps[1]} ${x.unit || "min"}`; // the blocks of a run: 4 × 3 min, or 5 × 800 m
  const nameOf = (x, plan) => x.kind === "race" ? plan.race.name : x.kind === "test" ? "10 km test" : x.reps ? `${sets(x)} ${label(x)}` : `${label(x)} ${x.min ? x.min + " min" : x.km + " km"}`;
  const line = (x, plan) => x.kind === "race" ? "Hold back for 5 km." : x.kind === "test" ? "As hard as you can hold evenly." : x.parts?.n ? `${x.parts.each ? Plan.rounds(x.parts) : `${x.reps[0]} times ${x.reps[1]} ${x.unit}`} at ${EFFORT[x.kind]} effort.` : x.reps ? `${x.reps[0]} times ${x.reps[1]} minutes hard.` : x.parts?.on ? `Jog ${Plan.amount(x.parts.on)}, walk ${Plan.amount(x.parts.off)}, and repeat.` : x.min && !(x.walk || x.week <= plan.walkWeeks && x.kind === "easy") ? "However far you get is fine." : x.walk ? `Jog ${x.walk[0]} min, walk ${x.walk[1]}, and repeat.` : x.week <= plan.walkWeeks && x.kind === "easy" ? plan.guess ? "Jog 5 min, walk 1, and repeat." : "Jog 5, walk 1. Slow enough to talk." : plan.guess ? "Walk whenever you want to. It still counts." : "Slow enough to talk.";
  const noteOn = x => esc(theKinds()[x.as || x.kind]?.note || "").replace(/\n/g, "<br>"), grow = f => { f.style.height = "auto"; f.style.height = f.scrollHeight + 1 + "px"; };
  // What the coach said to do on this run, after the one before
  const tip = (d, x) => esc(Object.values(d.coach.runs).filter(n => n.for === x.day && n.day < x.day).sort((a, b) => a.at < b.at ? 1 : -1)[0]?.cue || "");

  // ---- Plan: a bar for each week, stacked by how hard its runs are, and the days of the week you pick under it. A finger on the graph picks a week, and a tap on a day is a run or the way to one. ----
  let openWeek = "", seenWeek = "", editing = null, sizing = 0, opening = null, planFrom = "home"; // the week and the day you picked, which number of its blocks minus and plus change, the day to open on arrival, and the way back
  const weekday = day => (at(day).getDay() + 6) % 7, mondayOf = day => plus(day, -weekday(day)), DAYS = "mtwtfss";
  // What a week is made of. In the weeks that the plan can still shape, it spreads the runs over the days you pick. In any other week, before, after or the race's own, each day is on its own.
  function shape(d) {
    const { plan, now, days, done, own } = d, stop = plan.race?.day || days.filter(x => !x.after && x.week).at(-1)?.day || "", this_ = mondayOf(now), under = Plan.days(plan, done, now, { ...own, runs: {} });
    const inWeek = (l, m) => l.filter(x => x.day >= m && x.day <= plus(m, 6)), on = l => [...new Set(l.map(x => weekday(x.day)))].sort((a, z) => a - z);
    const shaped = m => stop > "" && m > this_ && m >= plan.start && m <= mondayOf(stop) && !(plan.race && m === mondayOf(stop));
    return { stop, this_, under, shaped, on: m => on(inWeek(days, m)), picked: m => own.weeks[m] && !own.weeks[m].none ? own.weeks[m].days : on(inWeek(under, m)) };
  }
  let weeks_ = null; // what the graph shows: each week with its days, and how to redraw it
  const inked = (x, y, t, o = {}) => `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}"${o.a ? ` text-anchor="${o.a}"` : ""}${o.c ? ` class="${o.c}"` : ""}>${esc(t)}</text>`;
  // A day of the plan page. old: on the way back over a plan, where nothing can be changed and a run is opened by itself.
  const dayOf = ({ plan, now, done, ticks }, at_, runs, evs, old) => day => {
    const x = at_[day], run = done[day]?.run, extra = !x && runs.filter(r => r.day === day).sort((a, b) => b.km - a.km)[0], ev = !x && !extra && day >= now && evs.find(e => e.day === day && e.status === "in"), ran = !!(done[day] || extra), had = run || extra;
    return { day, x, ran, fixed: old || ran || !!ev || day < now || x?.kind === "race", cls: (ev ? "k-hard" : x || extra ? tone(x || saidToBe(ticks[extra.id]?.kind) || {}) : "") + (ran ? " got" : x && day < now ? " gone" : ""), run: had, href: old ? had ? "#log-" + had.id : "" : x ? "#run-" + day : extra ? "#log-" + extra.id : ev ? "#event-" + ev.id : "",
      text: had ? +had.km.toFixed(1) : x ? x.reps ? x.reps.join("×") : x.min || x.km : ev ? ev.km : "", unit: !had && x?.reps ? x.unit || "min" : !had && x?.min ? "min" : "km", what: x ? nameOf(x, plan) : extra ? "a run" : ev ? ev.name : "", km: had ? had.km : x && (ran || day >= now) ? x.km : 0, miss: old && x && !ran ? x.km : 0, part: !x || x.kind === "easy" ? "easy" : x.kind === "long" ? "long" : "hard" };
  };
  const weekRow = (m, info, evs) => { const l = Array.from({ length: 7 }, (_, i) => info(plus(m, i))), sum = k => l.reduce((a, c) => a + (c.part === k ? c.km : 0), 0), all_ = l.reduce((a, c) => a + c.km, 0); return { m, l, parts: ["easy", "hard", "long"].map(k => [k, sum(k)]).filter(q => q[1]), sum: all_, tall: all_ + l.reduce((a, c) => a + c.miss, 0), evs: evs.filter(e => e.day >= m && e.day <= plus(m, 6)) }; };
  // The next run or event that isn't done yet
  const nextIn = (list, now) => list.flatMap(x => x.l).find(c => c.day >= now && !c.ran && c.text !== "")?.day;
  function planScreen() {
    const d = all();
    if (!d) return start();
    const { now, days, done } = d, w = shape(d), { this_ } = w, runs = Store.runs(), evs = Store.events(), info = dayOf(d, Object.fromEntries(days.map(x => [x.day, x])), runs, evs);
    // From the plan's first week to your last event, and always some empty weeks after the plan. Of a long plan behind you the last eight weeks stay.
    const first = [[mondayOf(days[0]?.day || now), this_].sort()[0], plus(this_, -56)].sort()[1], end = [[w.stop && plus(mondayOf(w.stop), 56), plus(this_, 84), mondayOf(evs.at(-1)?.day || now), mondayOf(days.at(-1)?.day || now)].sort().at(-1), plus(first, 7 * 77)].sort()[0], list = [];
    for (let m = first; m <= end; m = plus(m, 7)) list.push(weekRow(m, info, evs));
    // It opens on the week of the next run. With only an event ahead it opens on this week, where there's something to plan.
    if (!list.some(x => x.m === openWeek)) openWeek = days.some(x => x.day >= now && !done[x.day]) ? mondayOf(nextIn(list, now) || now) : this_;
    weeks_ = { d, w, list, i: list.findIndex(x => x.m === openWeek) };
    app.innerHTML = `<header class="top"><a href="#${planFrom}">‹ ${planFrom}</a></header><div class="plan-head"><h1 class="heading">plan</h1><a href="#plans">my plans</a></div>${forWhat(d)}
      <div class="plan-graph" role="slider" tabindex="0" aria-label="week" aria-valuemin="0" aria-valuemax="${list.length - 1}"></div><div class="plan-week"></div>${foot("plan")}`;
    drawWeek();
  }
  function drawWeek() {
    const { d, w, list, i, old } = weeks_, { plan, now } = d, on = list[i], box = $(".plan-graph"), W = box.clientWidth, H = Math.max(84, Math.min(160, innerHeight - (old ? 790 : 726))), x0 = 41, step = (W - x0) / list.length, bw = Math.max(1.5, Math.min(step * .74, 22)), base = 46 + H, mid = k => x0 + step * (k + .5), name = m => month(plus(m, 6)).slice(0, 3);
    const most = Math.max(10, ...list.map(x => x.tall)), top = most * 1.08, rung = most <= 12 ? 5 : most <= 40 ? 10 : most <= 90 ? 20 : 50, Y = v => base - v / top * H;
    // Only the top of a bar is round
    const bar = (x, y, h, k, o, up) => { const r = up ? Math.min(3, h / 2, bw / 2) : 0; return `<path class="p-${k}" style="opacity:${o}" d="M${x.toFixed(2)} ${(y + r).toFixed(2)}q0 ${-r} ${r} ${-r}h${(bw - 2 * r).toFixed(2)}q${r} 0 ${r} ${r}V${(y + h).toFixed(2)}h${-bw.toFixed(2)}Z"/>`; };
    let s = inked(0, 12, "km a week") + `<text x="${W}" y="12" text-anchor="end" class="kinds-key">${old ? `<tspan class="p-missed">missed</tspan>` : ""}<tspan class="p-easy"${old ? ` dx="10"` : ""}>easy</tspan><tspan dx="10" class="p-long">long</tspan><tspan dx="10" class="p-hard">hard</tspan></text>`, last = "", free = 0;
    for (let v = rung; v <= top; v += rung) s += inked(0, Y(v) + 4, v) + `<path class="rule" d="M${x0} ${Y(v).toFixed(1)}H${W}"/>`;
    s += inked(0, base + 18, "week");
    list.forEach((x, k) => {
      let y = base; x.parts.forEach(([kind, v], z) => { const h = v / top * H; s += bar(mid(k) - bw / 2, y - h, h, kind, k === i ? .95 : old ? .55 : x.m < w.this_ ? .28 : .42, z === x.parts.length - 1 && x.tall === x.sum); y -= h; });
      if (x.tall > x.sum) { const h = (x.tall - x.sum) / top * H; s += bar(mid(k) - bw / 2, y - h, h, "missed", k === i ? .4 : .2, true); }
      if (!x.tall) s += `<rect class="none" x="${(mid(k) - bw / 2).toFixed(2)}" y="${base - 2.5}" width="${bw.toFixed(2)}" height="2.5" rx="1.25"${k === i ? ' style="opacity:.8"' : ""}/>`;
      const no = Plan.week(x.m), far = Math.abs(k - i) * step; if (k === i || no % (step < 5.5 ? 10 : 5) === 0 && far > 19) s += inked(Math.min(mid(k), W - 7), base + 18, no, { a: "middle", c: k === i ? "on" : "" });
      // A month's name where there's room for it
      const mon = name(x.m), at0 = Math.min(mid(k) - bw / 2, W - 22); if (mon !== last) { if (at0 >= free) { s += inked(at0, base + 36, mon, { c: mon === name(on.m) && Math.abs(k - i) < 6 ? "on" : "" }); free = at0 + 27; } last = mon; }
      for (const e of x.evs) if (e.day >= now && !x.l.some(c => c.x && c.day === e.day)) s += `<circle class="${e.status === "in" ? "in" : ""}" cx="${mid(k).toFixed(1)}" cy="${base - 6}" r="3.5"/>`;
    });
    // The race has its name, or else the next event you signed up for. It makes way for the number of the week you picked.
    const goal = old ? null : plan.race && plan.race.day >= now ? plan.race : Store.events().find(e => e.id === Store.goalId() && e.day >= now) || Store.events().find(e => e.status === "in" && e.day >= now), g = goal ? list.findIndex(x => goal.day >= x.m && goal.day <= plus(x.m, 6)) : -1, ySum = Y(Math.max(...list.filter((_, k) => Math.abs(k - i) * step < 9 + step / 2).map(x => x.tall))) - 9;
    if (g >= 0) { const t = goal.name.length > 26 ? goal.name.slice(0, 25) + "…" : goal.name, half = t.length * 3.3 + 2, x = Math.max(x0 + half, Math.min(W - half, mid(g))), tall = Math.max(...list.filter((_, k) => Math.abs(mid(k) - x) < half + bw / 2).map(x => x.tall)), y0 = tall ? Math.min(Y(tall) - 9, base - 18) : base - 18, near = on.sum && Math.abs(mid(i) - x) < half + 12 && Math.abs(ySum - y0) < 16; s += inked(x, near ? ySum - 16 : y0, t, { a: "middle", c: "name" }); }
    if (on.sum) s += inked(mid(i), ySum, on.sum < 10 ? +on.sum.toFixed(1) : Math.round(on.sum), { a: "middle", c: "on sum" });
    box.innerHTML = `<svg width="${W}" height="${base + 42}" aria-hidden="true">${s}</svg>`;
    box.setAttribute("aria-valuenow", i); box.setAttribute("aria-valuetext", `week ${Plan.week(on.m)}, from ${dm(on.m)}, ${on.sum ? +on.sum.toFixed(1) + " km" : old ? "nothing run" : "nothing planned"}${on.tall > on.sum ? `, ${+(on.tall - on.sum).toFixed(1)} km missed` : ""}`);
    const next_ = nextIn(list, now);
    const pill = c => {
      const day = `<span>${say(c.day, { weekday: "short" })}</span><em>${at(c.day).getDate()}</em>`, cls = `${c.cls}${c.text === "" ? "" : " run"}${c.day === now ? " today" : ""}${c.day === next_ ? " next" : ""}${editing === c.day ? " sel" : ""}`, inside = c.text === "" ? day : `${day}<b${String(c.text).length > 4 ? ` class="wide widest${String(c.text).length > 5 ? " most" : ""}"` : String(c.text).length > 3 ? ' class="wide"' : ""}>${c.text}</b>${c.ran ? drawn("tick") : `<span>${c.unit}</span>`}`, said = `${wd(c.day)} ${dm(c.day)}`;
      return c.fixed && !c.href && !c.miss && !(old && c.ran) ? `<div class="${cls}">${inside}</div>` : `<button class="${cls}" data-edit="${c.day}" aria-expanded="${editing === c.day}" aria-label="${esc(`${said}, ${c.what || "nothing planned"}${c.ran ? ", done" : c.miss ? ", not run" : ""}`)}">${inside}</button>`;
    };
    const days = w.on(on.m), shaped = w.shaped(on.m) && days.length, later = shaped && list.some(x => x.m > on.m && w.shaped(x.m) && w.picked(x.m).join() !== days.join()), open = on.l.some(c => !c.fixed), here = on.evs.filter(e => !(e.status === "in" && plan.race?.day === e.day));
    const picked = on.l.find(c => c.day === editing), onward_ = later ? `<button class="quiet" data-onward="${on.m}">use these days from here on</button>` : "", turn = (n, t, sign) => `<button data-turn="${n}" aria-label="${t}"${list[i + n] ? "" : " disabled"}>${sign}</button>`;
    $(".plan-week").innerHTML = `<div class="week-head"><h2>week ${Plan.week(on.m)}</h2><span>${turn(-1, "the week before", "‹")}${turn(1, "the week after", "›")}</span></div><div class="pills">${on.l.map(pill).join("")}</div>${picked ? inDay(picked, d, w, onward_)
      : `${here.map(e => `<a class="sub at" href="#event-${esc(e.id)}">${esc(e.name)}, ${short(e.day)} <span>›</span></a>`).join("")}${shaped ? `<p class="sub">${counsel(days.length, d)}</p>` : open && !on.l.some(c => c.x && (!c.fixed || !plan.empty)) ? `<p class="sub">Tap a day to add a run.</p>` : ""}${onward_}`}`;
    const many = $(".picks.many"), chosen = many?.querySelector("[aria-pressed=true]"); if (chosen) many.scrollLeft += chosen.getBoundingClientRect().left - many.clientWidth / 2;
  }
  // The run under its week, clear of the menu
  const reach = smooth => { const low = $(".in-day")?.getBoundingClientRect().bottom + 8 - $(".foot div, .foot").getBoundingClientRect().top; if (low > 0) scrollBy({ top: low, behavior: !smooth || matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }); };
  const toWeek = i => { i = Math.max(0, Math.min(weeks_.list.length - 1, i)); if (i === weeks_.i) return; weeks_.i = i; if (weeks_.old) seenWeek = weeks_.list[i].m; else openWeek = weeks_.list[i].m; editing = null; drawWeek(); };
  app.addEventListener("pointerdown", e => { const box = e.target.closest(".plan-graph"); if (!box) return; const pick = e => { const r = box.getBoundingClientRect(); toWeek(Math.floor((e.clientX - r.left - 41) / (r.width - 41) * weeks_.list.length)); }, stop = () => { box.onpointermove = null; }; pick(e); box.setPointerCapture?.(e.pointerId); box.onpointermove = pick; box.onpointerup = box.onpointercancel = stop; });
  app.addEventListener("keydown", e => { const by = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key]; if (by && e.target.matches(".plan-graph")) { e.preventDefault(); toWeek(weeks_.i + by); } });

  // ---- Looking back on a plan: how the race went, how much of it you ran, and each week with what you missed. Only to read. ----
  const dmy = day => dm(day) + (day.slice(0, 4) === today().slice(0, 4) ? "" : " " + day.slice(0, 4)), titleOfPlan = p => p.empty ? "your own plan" : p.race?.name || p.name || "a plan";
  // From its first day to its last, or to the day you put it away. Without a last day there's nothing planned that has been.
  function spanOf(d) {
    const { plan, now, days, done } = d, end = plan.race?.day || days.filter(x => x.day >= plan.start && (plan.empty || !x.after)).at(-1)?.day || "", over = !!end && (end < now || end === now && !!done[end]), to = over ? end : now;
    return { end, over, to, mine: days.filter(x => x.day >= plan.start && x.day <= to && (x.day < now || done[x.day])) };
  }
  const planOf = id => id === "now" ? all() : (o => o && all(o))(Store.before(id));
  function lookScreen(id) {
    const d = planOf(id), span = d && spanOf(d);
    if (!span?.mine.length) return location.replace("#plans");
    const { plan, done } = d, { mine, to, over } = span, ran = mine.filter(x => done[x.day]), sum = (l, f) => Math.round(l.reduce((a, x) => a + f(x), 0)), within_ = r => r.day >= plan.start && r.day <= to, more = sum(d.extra.filter(within_), r => r.km), race = over && plan.race && done[plan.race.day]?.run;
    const info = dayOf(d, Object.fromEntries(mine.map(x => [x.day, x])), d.extra.filter(within_), [], true), list = [];
    for (let m = mondayOf(plan.start); m <= to; m = plus(m, 7)) list.push(weekRow(m, info, []));
    if (!list.some(x => x.m === seenWeek)) seenWeek = list.at(-1).m;
    weeks_ = { d, w: shape(d), list, i: list.findIndex(x => x.m === seenWeek), old: true };
    app.innerHTML = `<header class="top"><a href="#plans">‹ my plans</a></header><h1 class="heading">${esc(titleOfPlan(plan))}</h1><p class="sub">${dmy(plan.start)} to ${dmy(to)}${over ? "" : ", then put away"}</p>
      <div class="came">${race ? `<p><b>${clock(race.s)}</b>${plan.race.goal ? ` you aimed for ${esc(plan.race.goal)}` : ""}</p>` : ""}<p>${ran.length} of ${mine.length} ${mine.length === 1 ? "run" : "runs"}, ${sum(ran, x => done[x.day].km ?? x.km)} of ${sum(mine, x => x.km)} km</p>${more ? `<p>${more} km more outside the plan</p>` : ""}</div>
      <div class="plan-graph" role="slider" tabindex="0" aria-label="week" aria-valuemin="0" aria-valuemax="${list.length - 1}"></div><div class="plan-week"></div>${foot("plan")}`;
    drawWeek();
  }

  // ---- My plans: the one you follow, another way to start, and those you put away ----
  let sure = "";
  // What a plan that takes over has to know about the runs so far
  const kept = d => d ? { runs: [...Object.entries(d.done).filter(([, g]) => g.run).map(([day, g]) => [g.run.id, g.run.day, day]), ...d.extra.map(r => [r.id, r.day, ""])], days: d.days.filter(x => d.done[x.day] && !d.done[x.day].run).map(({ day, kind, km }) => ({ day, kind: kind === "race" ? "long" : kind, km })) } : {};
  const ranUnder = d => d ? d.days.filter(x => d.done[x.day] && x.day <= d.now).map(x => x.was || x).map(({ day, kind, km, reps, unit, parts, as }) => ({ day, kind: kind === "race" ? "long" : kind, km, ...(reps && { reps }), ...(unit && { unit }), ...(parts && { parts }), ...(as && { as }) })) : [];
  const emptyPlan = () => { const d = all(), far = kmLately(today()).far; return Store.setPlan(Make.empty({ now: today(), old: d?.plan, past: ranUnder(d), sec: far && far.s / far.km }), kept(d)); };
  function plansScreen() {
    const d = all();
    if (!d) return start();
    const p = d.plan, own = Object.entries(d.own.runs).filter(([, r]) => !r.none && !r.rest).map(([day]) => day), n = l => `${l.length} ${l.length === 1 ? "run" : "runs"} you put in`, blank = p.empty && !own.length;
    const row_ = (t, sub, acts) => `<div class="a-plan"><div><p>${esc(t)}</p><p class="sub">${esc(sub)}</p></div>${acts}</div>`, title = titleOfPlan, look_ = id => `<a href="#look-${esc(id)}">look back ›</a>`, mine_ = spanOf(d), dates = (p, s) => `${s.over ? "done, " : ""}${dmy(p.start)} to ${dmy(s.end)}`, ends = (p, l, s) => s.over && !p.empty ? dates(p, s) : p.empty ? l.length ? n(l) : "nothing in it yet" : p.race ? `${dates(p, s)}${p.race.goal ? ", " + p.race.goal : ""}` : `from ${dmy(p.start)}`;
    const way = (how, t, sub) => `<${how.startsWith("href") ? "a" : "button"} class="a-plan" ${how}><div><p>${t}</p><p class="sub">${sub}</p></div><span>›</span></${how.startsWith("href") ? "a" : "button"}>`, away = Store.away(), soon = Store.events().filter(e => e.day >= d.now);
    app.innerHTML = `<header class="top"><a href="#plan">‹ plan</a></header><h1 class="heading">my plans</h1><div class="plans"><h2>now</h2>${row_(blank ? "an empty plan" : title(p), blank ? "tap a day on the plan to add a run" : ends(p, own, mine_), blank ? "" : `<span>${mine_.over && !p.empty && mine_.mine.length ? look_("now") : ""}<button data-put-away>put away</button></span>`)}${p.race || !soon.length ? "" : `<p class="sub what">what is it for?</p><div class="chips k-easy">${[...soon, { id: "", name: "no event" }].map(e => `<button data-aim="${esc(e.id)}" aria-pressed="${e.id === Store.goalId()}">${esc(e.name)}</button>`).join("")}</div>`}
      <h2>start another</h2>${blank ? "" : way("data-empty", "an empty plan", "you add the runs yourself")}${way(`href="#new"`, "a plan made for you", "three questions")}
      ${away.length ? `<h2>put away</h2>${away.map(({ id, plan, runs }) => { const s = spanOf(planOf(id)); return row_(title(plan), ends(plan, Object.entries(runs).filter(([, r]) => !r.rest), s), `<span>${s.mine.length && sure !== id ? look_(id) : ""}${id === "first" ? "" : `<button data-drop-plan="${esc(id)}">${sure === id ? "delete for good?" : "delete"}</button>`}${sure === id ? "" : `<button data-bring="${esc(id)}">bring back</button>`}</span>`); }).join("")}` : ""}</div>`;
  }
  // ---- The day you picked, under its week: each kind of run as a small picture with color only on yours, then its name and how far. A tap changes that day and no other. ----
  const PLANNED = ["easy", "long", "tempo", "intervals"], inBlocks = k => ["tempo", "intervals"].includes(k);
  const picture = l => `<i aria-hidden="true"${l.length > 20 ? ' class="crowd"' : ""}>${l.map(b => `<u style="flex:${b.min.toFixed(2)};height:${b.lift * 100}%;--b:${b.color ? `var(--${b.color})` : "var(--soft)"};background:var(--b)"${b.walk ? ' class="walk"' : ""}></u>`).join("")}</i>`;
  const amount = (day, t, less = "less", more = "more") => `<span class="amount"><button data-${less}="${day}" aria-label="${less}">−</button>${t}<button data-${more}="${day}" aria-label="${more}">+</button></span>`;
  function inDay(c, d, w, onward_) {
    const { x, day } = c, open = t => c.href ? `<a href="${esc(c.href)}"><b>${esc(t)}</b> <span>›</span></a>` : `<b>${esc(t)}</b>`;
    if (c.fixed) { const got = c.run, r = x?.kind === "race" && d.plan.race; return `<div class="in-day"><div class="this">${open(r ? r.name : x ? label(x) : c.what)}<span>${got ? `${+got.km.toFixed(1)} km in ${clock(got.s)}` : c.ran ? "done" : r ? `${r.km} km${r.goal ? " in " + r.goal : ""}` : `${c.text} ${c.unit}${day < d.now ? ", not run" : ""}`}</span></div></div>`; }
    const kind = x?.as || x?.kind || "rest", picks = [...inUse().filter(k => k.mine || PLANNED.includes(k.id)).map(k => k.id), "rest"], guide = x ? guideFor(x, d.plan) : Guide(d.plan), set = d.own.runs[day], mine = set && !set.none && w.under.some(u => u.day === day), says = x?.own ? warn({ ...x, day }, d) : "";
    const pick = k => `<button data-kind="${k}" aria-label="${k === "rest" ? k : label({ kind: k })}" aria-pressed="${k === kind}">${picture(k === "rest" ? [{ min: 1, lift: .06 }] : k === kind ? guide.blocks(x.kind, x) : pictured(k, d.plan))}</button>`;
    const n = (i, t) => `<span${sizing === i ? "" : ' class="off"'}>${t}</span>`, other = x && (x.reps ? `${x.reps[0]} times ${x.reps[1]} ${x.unit || "minutes"}. Change the ${sizing ? "times" : "length"} instead` : x.min ? `${x.min} minutes. Go by km instead` : `${x.km} km. Go by minutes instead`);
    const size = !x ? "" : x.kind === "test" ? "<span>10 km</span>" : x.parts?.each ? `<span>${x.km} km</span>` : amount(day, `<button data-size="${day}" aria-label="${other}">${x.reps ? `${n(0, x.reps[0])} × ${n(1, x.reps[1])} ${x.unit || "min"}` : x.min ? x.min + " min" : x.km + " km"}</button>`);
    return `<div class="in-day"><div class="picks${picks.length > 7 ? " many" : ""}">${(picks.includes(kind) ? picks : [kind, ...picks]).map(pick).join("")}</div><div class="this">${x ? open(label(x)) : "<b>rest</b>"}${size}</div>${x && guide.partsOf(x.kind, x) ? `<a class="made-of" href="${esc(c.href)}"><span>${madeOf(x, guide)}</span><span>${d.plan.guess && !x.pace ? "" : `at ${pace(aim(x, d.plan))} `}›</span></a>` : ""}${x && noteOn(x) ? `<p class="noted short">${noteOn(x)}</p>` : ""}${says || mine || onward_ ? `<div class="below">${says ? `<p class="warn">${says}</p>` : onward_}${mine ? `<button class="quiet" data-back-to="${day}">undo my change</button>` : ""}</div>` : ""}</div>`;
  }
  // What a day gets when you pick a kind: what the plan had there if it's the same kind, or else as much as the last one like it
  function setKind(day, kind) {
    const d = all(), under = shape(d).under.find(u => u.day === day), k = theKinds()[kind], base = k?.base, last = f => d.days.filter(x => f(x) && !x.min && x.day < day).at(-1)?.km, easy = last(x => x.kind === "easy" && !x.as) || 4;
    const usual = k && { kind: base, ...(k.mine && { as: kind }), ...(inBlocks(base) ? SAMPLE[base] : { km: k.mine ? last(x => x.as === kind) || easy : base === "long" ? last(x => x.kind === base) || Math.ceil(easy * 1.5) : easy }), ...(k.parts && { parts: k.parts }), ...(k.pace && { pace: k.pace }) };
    const run = kind === "rest" ? under ? { rest: true } : null : under?.kind === kind && !k.mine ? null : k.parts || k.pace ? sized(usual, d.plan) : usual;
    sizing = 0;
    return Store.setRun(day, run, true);
  }
  // Saved as you tap. km go by halves up to ten, and minutes by fives.
  // A run as it is kept. What its km are follows from its minutes, or from its parts when it has a number of blocks.
  function sized(x, plan) {
    const { kind, km, min, reps, pace, walk, as, told } = x, parts = x.parts || (walk ? Guide(plan).partsOf(kind, x) : null), more = { ...(parts && { parts }), ...(pace && { pace }), ...(as && { as }), ...(told && { told }) };
    if (parts?.n) return { kind, km: Math.round(guideFor(x, plan).blocks(kind, x).filter((b, i, l) => !(b.walk && (!i || i === l.length - 1))).reduce((a, b) => a + b.far, 0) * 10) / 10, ...more };
    return { kind, ...(reps ? { reps } : min ? { min, km: Math.round(min * 60 / (pace || aim({ kind }, plan)) * 10) / 10 } : { km }), ...more };
  }
  const alter = (x, d, more) => Store.setRun(x.day, sized({ ...x, ...more }, d.plan), true);
  const step = (v, by, size, lo, hi) => Math.max(lo, Math.min(hi, by > 0 ? (Math.floor(v / size + 1e-6) + 1) * size : (Math.ceil(v / size - 1e-6) - 1) * size));
  const resize = (x, d, by) => alter(x, d, x.parts?.n ? { told: true, parts: sizing ? { ...x.parts, on: nudge(x.parts.on, by, "on") } : { ...x.parts, n: step(x.parts.n, by, 1, 1, 30) } } : x.reps ? { reps: sizing ? [x.reps[0], step(x.reps[1], by, 1, 1, 30)] : [step(x.reps[0], by, 1, 1, 20), x.reps[1]] } : x.min ? { min: step(x.min, by, 5, 5, 600) } : { km: step(x.km, by, x.km > 10 || x.km === 10 && by > 0 ? 1 : .5, 1, 100) });
  const otherSize = (x, d) => x.reps ? sizing = 1 - sizing : alter(x, d, x.min ? { min: 0, km: Math.max(1, Math.round(x.km * 2) / 2) } : { min: Math.max(5, Math.round(x.km * aim(x, d.plan) / 300) * 5) });

  // ---- A plan and its event. Connected, the plan is for it. An event that only falls within the plan has its name there, and no more than that. ----
  const within = (d, e) => e.day >= d.plan.start && e.day <= (d.plan.race?.day || d.days.at(-1)?.day || "");
  function forWhat(d) {
    const l = Store.events(), goal = l.find(e => e.id === Store.goalId()), link = (e, t) => `<a href="#event-${esc(e.id)}">${t} <span>›</span></a>`;
    if (goal) return `<p class="for">for ${link(goal, `<b>${esc(goal.name)}</b>`)}</p>`;
    const some = l.filter(e => e.day >= d.now && within(d, e)).slice(0, 2);
    return some.length ? `<p class="for">${some.map(e => link(e, `${esc(e.name)}, ${dm(e.day)}`)).join("")}</p>` : "";
  }
  // The same days in every week after this one that the plan can still shape. What you put in by hand for a single day stays.
  function onward(m) {
    const w = shape(all()), days = w.on(m), weeks = {};
    for (let k = plus(m, 7); k <= w.stop; k = plus(k, 7)) if (w.shaped(k)) weeks[k] = days;
    return Store.setWeeks(weeks, []);
  }
  // How many days, said once and honestly. Fresh means few runs in the last six weeks.
  const plainly = (n, soon) => n === 1 ? "One day keeps the habit. Two make you fitter." : n === 2 ? "Two days are enough to feel a difference." : n === 3 ? "Three days, with a gap between them, suit most people." : soon ? "That's a lot to start with. Your legs need the gaps." : n === 4 ? "Four days are good, if you sleep." : "That's a lot. Your legs need the gaps to get stronger.";
  const fresh = d => Store.runs().filter(r => r.day > plus(d.now, -42)).length < 12;
  const counsel = (n, d) => { const g = d.plan.race?.goal; if (!g) return plainly(n, fresh(d)); return n === 1 ? `One day keeps you running. It won't get you to ${g}.` : n === 2 ? `Two days are enough to finish. For ${g} you want three.` : n === 3 ? `Three days are right for ${g}.` : n === 4 ? fresh(d) ? "Four days are good once three feel easy. Give it a few weeks." : "Four days are good, if you sleep." : fresh(d) ? "That's a lot this soon after a break. Your legs need the gaps." : "That's a lot. Your legs need the gaps to get stronger."; };
  // One sentence when a change is a bigger step than it looks. It never stops you.
  function warn(k, d) {
    if (k.kind === "rest") return "";
    const runs = Store.runs(), best = Math.max(0, ...runs.filter(r => r.day > plus(d.now, -30)).map(r => r.km), ...d.days.filter(x => x.day >= d.now && x.day < k.day).map(x => x.km)), isHard = x => x && ["tempo", "intervals", "test", "long"].includes(x.kind), near = d.days.filter(x => x.day === plus(k.day, 1) || x.day === plus(k.day, -1));
    if (["tempo", "intervals"].includes(k.kind) && runs.filter(r => r.day > plus(k.day, -42)).length + d.days.filter(x => x.day >= d.now && x.day < k.day && x.day > plus(k.day, -42)).length < 12) return "Tendons come back slower than lungs. Give them a few easy weeks.";
    if (["easy", "long"].includes(k.kind) && best && k.km > best * 1.3 + .5) return `That's a big step up from ${+best.toFixed(1)} km. Halfway there is plenty.`;
    if (k.min && !isHard(k)) return "";
    if (isHard(k) && near.some(isHard)) return "Two demanding days in a row. Put an easy or empty one between.";
    return "";
  }

  // ---- Events ----
  const time = s => { const m = Math.round(s / 60); return m >= 60 ? `${Math.floor(m / 60)}:${String(m % 60).padStart(2, "0")}` : clock(s); }, target = e => e.pace ? time(e.pace * e.km) : "";
  const until = day => { const n = Math.round((at(day) - at(today())) / 864e5); return n > 1 ? n + " days" : n === 1 ? "tomorrow" : n ? "" : "today"; };
  // Where to open the timeline: at the top when today is in sight, or else with today a third of the way down
  const todayAt = () => { const row = $(".log .now") || $(".log .ran"); const y = row ? row.getBoundingClientRect().top + scrollY : 0; return y > innerHeight * .6 ? y - innerHeight / 3 : 0; };
  const goals = e => `<div class="two"><label>target pace<input id="ev-pace" data-clock inputmode="numeric" autocomplete="off" placeholder="6:30" value="${e.pace ? pace(e.pace) : ""}"></label><label>or time<input id="ev-time" data-clock inputmode="numeric" autocomplete="off" placeholder="1:50" value="${target(e)}"></label></div>`;
  const form = (e, fixed) => `<form id="event-form" data-id="${esc(e.id || "")}">${fixed ? `<input id="ev-km" type="hidden" value="${e.km}">${goals(e)}` : `<label>name<input id="ev-name" maxlength="60" autocomplete="off" required value="${esc(e.name || "")}"></label><div class="two"><label>date<input id="ev-day" type="date" required value="${esc(e.day || "")}"></label><label>km<input id="ev-km" inputmode="decimal" autocomplete="off" required value="${e.km || ""}"></label></div>
      ${goals(e)}`}
      <label>link<input id="ev-link" inputmode="url" autocapitalize="off" autocomplete="off" placeholder="the event's page" value="${esc(e.link || "")}"></label><label>sign-up details<textarea id="ev-details" rows="2" maxlength="3000" placeholder="start number, start group, where to pick it up…">${esc(e.details || "")}</textarea></label><p class="message" role="status"></p><button class="do k-easy"><span>save</span></button></form>`;
  // What you can do with an event, one under another: a drawing and a word or two each
  const DRAWN = { medal: '<path d="M7 2.5l3.5 6.5M17 2.5L13.5 9"/><circle cx="12" cy="15.5" r="6"/><circle cx="12" cy="15.5" r="1.2"/>', tick: '<path d="M5.5 12.5l4.3 4.3L18.5 8"/>', timeline: '<path d="M6.5 3.5v2M6.5 10v4M6.5 18.5v2M12 7.75h8M12 16.25h8"/><circle cx="6.5" cy="7.75" r="2.25"/><circle cx="6.5" cy="16.25" r="2.25"/>', stats: '<path d="M5.5 20v-6.5M12 20V4.5M18.5 20V10"/>', trends: '<path d="M3.5 17l5.5-5.5 4 3L20.5 7M15.5 6.5h5v5"/>', guide: '<path d="M12 6.5C9.8 5 7 4.5 3.5 4.8v13.4c3.5-.3 6.3.2 8.5 1.8 2.2-1.6 5-2.1 8.5-1.8V4.8C17 4.5 14.2 5 12 6.5zM12 6.5V20"/>', plan: '<rect x="4" y="5.5" width="16" height="14.5" rx="2.5"/><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4"/>', ticked: '<rect x="4" y="5.5" width="16" height="14.5" rx="2.5"/><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4M9 15l2.2 2.2L15.2 13"/>', page: '<path d="M19 13.5V18a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h4.5M14.5 4H20v5.5M20 4l-9 9"/>', hills: '<path d="M4 18.5l5.5-10.5 3.5 6 2-3 5 7.5z"/>', watch: '<circle cx="12" cy="13.5" r="7"/><path d="M12 13.5V9.5M9.5 3h5M12 3v3.5"/>', link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3A4 4 0 0 0 13 5.3l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3A4 4 0 0 0 11 18.7l1-1"/>', plus: '<path d="M12 4.5v15M4.5 12h15"/>', pencil: '<path d="M4.5 19.5l1-4.5L16 4.5a2.1 2.1 0 0 1 3 0l.5.5a2.1 2.1 0 0 1 0 3L9 18.5zM14 6.5l3.5 3.5"/>' };
  const drawn = k => `<svg viewBox="0 0 24 24" aria-hidden="true">${DRAWN[k]}</svg>`, act = (k, word, how) => { const tag = how.startsWith("href") ? "a" : "button"; return `<${tag} ${how}>${drawn(k)}<span>${word}</span></${tag}>`; };
  // A shorter one before the race you train for is part of that plan. Any other can have a plan of its own.
  const inside = (e, p) => p.race && e.day < p.race.day && e.km < p.race.km ? (r => r && !r.none && r.km === e.km ? "" : act("plan", "add to plan", `data-inplan="${esc(e.id)}"`))(Store.own().runs[e.day]) : act("plan", "make a plan", `href="#new-${esc(e.id)}"`);
  const connected = (e, d) => e.id === Store.goalId() ? [act("ticked", "your plan for this", `href="#plan"`)] : [within(d, e) && act("timeline", `week ${Plan.week(e.day)} in your plan`, `href="#plan-${e.day}"`), !d.plan.race && Store.made() && e.day >= d.now && act("link", "make it your plan's goal", `data-aim="${esc(e.id)}"`)];
  // The course of an event: its hills, and what to do about the biggest climb while there is still time.
  let trouble = "", revising = false, panel = null; // the form in place of the page, and what is open under the row
  function course(e, ahead) {
    if (!e.course) return trouble ? `<p class="message course" role="status">${esc(trouble)}</p>` : "";
    const say = ahead && Hills.advice(e.course), off = Math.abs(e.course.km - e.km) > e.km * .15;
    return `<div class="charts">${Chart.draw("course", hills(e.course, { climbs: Hills.big(e.course).map(c => [c.from, c.to]) }))}</div>${off ? `<p class="message course">This course is ${+e.course.km.toFixed(1)} km, and the event ${e.km}. Is it the right one?</p>` : ""}${say ? `<p class="says">${say.main}</p><p>${say.why}</p>` : ""}`;
  }
  // Your own runs that are about as long, for when you have already run the course
  const ranIt = e => Store.runs().filter(r => r.hills && !r.tread && Math.abs(r.km - e.km) <= e.km * .15).slice(-4).reverse();
  function eventScreen(id) {
    const plan = Store.plan();
    if (!plan) return start();
    const top = `<header class="top"><a href="#timeline">‹ timeline</a></header>`;
    if (id === "new") { app.innerHTML = `${top}<div class="event"><h1 class="heading">new event</h1>${form({})}</div>`; return; }
    const e = Store.events().find(x => x.id === id), now = today(), runs = Store.runs();
    if (!e) return location.replace("#timeline");
    const run = e.day <= now && Plan.runOf(e, runs), near = runs.filter(r => r.id === run?.id || r.day >= plus(e.day, -3) && r.day <= plus(e.day, 3)), mine = id === Store.raceId(), p = Store.plan(), won = run && e.pace && run.s / e.km <= e.pace;
    const ahead = e.day >= now, signed = e.status === "in", mark = (v, t, on) => `<button data-status="${v}" data-event="${esc(id)}" aria-pressed="${on}"><i></i>${t}</button>`;
    const runs_ = e.day <= now && near.length ? `<div class="chips k-easy">${near.map(r => `<button data-evrun="${esc(r.id)}" data-event="${esc(id)}" aria-pressed="${r.id === run?.id}">${dm(r.day)}, ${+r.km.toFixed(1)} km</button>`).join("")}<button data-evrun="none" data-event="${esc(id)}" aria-pressed="${e.run === "none"}">none of these</button></div>` : "";
    const head = `<div class="named-event"><h1 class="heading">${esc(e.name)}</h1><button class="pencil" data-revise aria-label="${mine ? "change target" : "edit"}" aria-pressed="${revising}">${drawn("pencil")}</button></div><p class="sub">${wd(e.day)} ${dm(e.day)} ${e.day.slice(0, 4)}${ahead ? ", " + until(e.day) : ""}</p>`;
    if (revising) {
      app.innerHTML = `${top}<div class="event">${head}${mine ? `<p class="src">A new target moves the race pace, and the 10 km test when there is one. Your easy runs stay, since they follow what you can do now. For another date or distance, make a new plan.</p>` : ""}${runs_ && run ? `<p class="src">your run that day</p>${runs_}` : ""}${form(e, mine)}${e.course ? `<button class="quiet" data-nocourse="${esc(id)}">remove the course</button><br>` : ""}${!mine && id === Store.goalId() ? `<button class="quiet" data-aim="">not what my plan is for</button><br>` : ""}${mine ? "" : `<button class="quiet" data-drop="${esc(id)}">remove this event</button>`}</div>`;
      return;
    }
    const open = panel ?? (runs_ && !run && e.run !== "none" ? "connect" : ""), opens = k => `data-panel="${k}" aria-expanded="${open === k}"`;
    const acts = [...connected(e, all()), run && act("watch", "your run", `href="#log-${esc(run.id)}"`), runs_ && !run && act("link", "connect a run", opens("connect")), mine && !run && act("watch", "how to run it", `href="#run-${e.day}"`), e.day > now && id !== Store.goalId() && inside(e, p), ahead && !e.course && act("hills", "add course", opens("course")), /^https?:\/\//.test(e.link || "") && act("page", "event page", `href="${esc(e.link)}" target="_blank" rel="noopener"`)].filter(Boolean);
    app.innerHTML = `${top}<div class="event">${head}
      <p class="fact">${e.km} km${run ? ` in ${clock(run.s)}` : e.pace ? `, aiming for ${target(e)}` : ""}</p>${run ? `<p class="sub">${pace(run.s / run.km)} per km${e.pace ? won ? ". You made it." : `. The target was ${target(e)}.` : ""}</p>` : e.pace ? `<p class="sub">${pace(e.pace)} per km, ${kph(e.pace)} kph</p>` : ""}
      ${ahead && !run ? `<div class="marks">${mark("interested", "interested", !signed)}${mark("in", "signed up", signed)}</div>` : ""}
      ${e.details ? `<p class="lines">${esc(e.details)}</p>` : ""}
      ${acts.length ? `<div class="acts">${acts.join("")}</div>` : ""}
      ${open === "connect" && runs_ && !run ? runs_ : ""}${open === "course" && ahead && !e.course ? `<div class="chips"><label class="file"><input type="file" data-course="${esc(id)}">from a GPX file</label>${ranIt(e).map(r => `<button data-ranit="${esc(r.id)}" data-event="${esc(id)}">your run ${dm(r.day)}, ${+r.km.toFixed(1)} km</button>`).join("")}</div>` : ""}
      ${course(e, ahead)}</div>`;
  }

  function home() {
    const d = all();
    if (!d) return start();
    const { plan, now, days, done } = d, i = days.findIndex(x => x.day >= now && !done[x.day]), next = days[i], did = days.find(x => x.day === now && done[now]), x = did || next, watch = Store.watch();
    const ahead = Store.events().filter(e => e.status === "in" && e.day >= now)[0], goal = `<a class="goal" href="#${ahead ? "event-" + ahead.id : "event-new"}">${ahead ? `<span><b>${target(ahead) || ahead.km + " km"}</b>${esc(ahead.name)}</span><span>${until(ahead.day)}</span>` : "<span>find your next event</span><span>→</span>"}</a>`;
    if (!x && plan.empty) { app.innerHTML = `<header class="top"><h1 class="brand">varv</h1></header><div class="home" hidden></div>${goal}<section class="now-run"><p class="none-yet">no run planned</p><a class="sub twice" href="#plan">pick a day</a>${weighDay(d)}</section>${quote(Quotes.of(days.length + 1))}${weighing ? weighSheet() : foot()}`; return; }
    if (!x) { app.innerHTML = `<header class="top"><h1 class="brand">varv</h1></header><div class="home" hidden></div>${goal}<section class="now-run"><p class="tell">The plan is done.</p>${spanOf(d).mine.length ? `<a class="tell came-far" href="#look-now">Look how far you came <span>›</span></a>` : ""}<a class="do" href="#new"><span>what's next?</span></a></section>${foot()}`; return; }
    if (did && done[now].run) return cheered(d, did, next, goal);
    const got = did && done[now], when = did ? "done today" : x.day === now ? "today" : x.day === plus(now, 1) ? "tomorrow" : `${wd(x.day)} ${dm(x.day)}`, goalTime = x.kind === "race" && plan.race.goal, [big, unit, kind] = goalTime ? [goalTime, plan.race.name, ""] : x.kind === "race" ? [plan.race.km, "km", plan.race.name] : x.reps ? [x.reps.join("×"), x.unit || "min", label(x)] : x.min ? [x.min, "min", label(x)] : [x.km, "km", label(x)];
    app.innerHTML = `<header class="top"><h1 class="brand">varv</h1></header><div class="home" hidden></div>${goal}
      <section class="now-run ${tone(x)}"><small>${when}</small><a class="huge${String(big).length > 5 && x.parts ? " wide widest" : String(big).length > 3 ? " wide" : ""}" href="#run-${x.day}">${big}<span>${esc(unit)} <em>${esc(kind)}</em></span></a>
      ${did ? `<p class="nums">done</p>${!got.feel ? `<div class="after"><p>how hard did it feel?</p>${feels(x.day, got)}</div>` : ""}<p class="sub">${looking || (watch ? "your run shows here once garmin has it" : "")}</p><a class="sub twice" href="#add-${x.day}">type in km and time</a>${next ? `<p class="sub">next: ${nameOf(next, plan)}, ${short(next.day)}</p>` : ""}<div class="lasts">${weighDay(d)}<button class="quiet" data-undo="${x.day}">undo</button></div>`
        : `${plan.guess && !x.pace ? `<p class="nums">${how(x, plan)}</p>` : nums(...(goalTime ? [[plan.race.km, "km"]] : []), ...fast(aim(x, plan)).slice(0, x.kind === "race" ? 1 : 2))}${weighDay(d) || `<p class="sub">${tip(d, x) || line(x, plan)}</p>`}${x.day === now ? doneFor(x.day, "done", true) : ""}`}</section>${!did ? quote(Quotes.of(plan.empty ? days.length : i)) : ""}${weighing ? weighSheet() : foot()}`;
  }
  // The day's run is done: a headline from the run itself (js/cheer.js), in one of three drawings that the run picks, what's next, and a line from a story. How hard it felt comes first, in the place of that line.
  function cheered(d, x, next, goal) {
    const { plan, now, days, done } = d, got = done[now], run = got.run, runs = Store.runs(), km = +run.km.toFixed(1), week = days.filter(y => y.week === x.week && y.kind !== "rest"), says = Cheer.of(run, { x, kind: x.kind, runs, week: { of: week.length, left: week.filter(y => !done[y.day]).length } }), coach = d.coach.runs[run.id]?.head;
    const list = days.filter(y => y.kind !== "rest"), i = list.indexOf(x), last = list.at(-1), view = says.view === "road" && list.length - i < 4 ? "sun" : says.view;
    const twice = couldBe(d, x.day).filter(r => r.day === x.day).length > 1 && !d.ticks[x.day]?.run, when = next && (next.day === plus(now, 1) ? "tomorrow" : Plan.at(next.day) - Plan.at(now) < 6.5 * 864e5 ? say(next.day, { weekday: "long" }).toLowerCase() : short(next.day)), what = next && nameOf(next, plan), link = `href="#run-${x.day}"`;
    const size = `<b>${km}</b><span>km <em>${esc(label(x))}</em></span>`, head = `<h2>${esc(says.head)}</h2>`, why = `<p class="why">${esc(says.why)}</p>`, told_ = coach ? `<a class="coach" ${link}>${esc(coach)}</a>` : "";
    const color = y => `var(--${hard(y.kind) ? "hard" : y.kind === "long" ? "long" : "easy"})`, road = view === "road" ? `<a class="way" href="#plan">${Ran.road(list.map(y => ({ c: color(y) })), i, { end: last.kind === "race" ? plan.race.name : "last run", far: until(last.day), next: `next: ${what}, ${when}`, high: innerHeight * .225 })}</a>` : "";
    const body = view === "sun" ? `<a class="sun" ${link} aria-label="your run, ${km} km">${Ran.sun(run)}<span>${size}</span></a>${head}${why}${told_}` : view === "full" ? `<a class="loud" ${link}>${head}${why}</a>${told_}` : `${head}<a class="far" ${link}>${size}</a>${why}${told_}`;
    app.innerHTML = `<header class="top"><h1 class="brand">varv</h1></header><div class="home" hidden></div>${view === "road" && last.kind === "race" ? "" : goal}${view === "full" ? `<div class="behind">${Ran.sky(run)}</div>` : ""}
      <section class="now-run cheer ${{ road: "on-road", sun: "on-sun", full: "full" }[view]} ${tone(x)}">${body}${twice ? `<a class="sub twice" ${link}>you ran twice today. right one?</a>` : ""}${looking ? `<p class="sub">${looking}</p>` : ""}${got.feel ? road || (next ? `<p class="sub">next: <b>${esc(what)}</b>, ${when}</p>` : "") : `<div class="after"><p>how hard did it feel?</p>${feels(x.day, got)}</div>`}${got.feel ? weighDay(d) : ""}</section>${got.feel ? quote(Tales.of(says.n)) : ""}${weighing ? weighSheet() : foot()}`;
  }
  // A day you ran is also the day to step on the scale. It comes after the run, so that nothing stands beside the run before it, and always at the same moment. It goes once today has a weight, and never comes to someone who doesn't log any.
  const weighDay = d => { const l = Store.weights(); return l.length && l.at(-1).day < d.now && (d.done[d.now] || Store.runs().some(r => r.day === d.now)) ? `<button class="quiet scale-day" data-weigh>log weight</button>` : ""; };
  // Until the run is done, a quote sits at the foot.
  const quote = ([words, who, work]) => `<figure class="quote"><blockquote>${words.split("|").map(t => `<span>${esc(t)}</span>`).join(" ")}</blockquote><figcaption>${esc(who)}, ${esc(work)}</figcaption></figure>`;
  // With a watch the run comes by itself. Without one you type it in.
  // On home it is a tick in a circle, and on the run's own page a bar with the word
  const doneFor = (day, t, tick) => { const inside = `class="do${tick ? " tick" : ""}"${tick ? ` aria-label="${t}"` : ""}`, face = `<span>${tick ? drawn("tick") : t}</span>`; return Store.watch() ? `<button ${inside} data-done="${day}">${face}</button>` : `<a ${inside} href="#add-${day}">${face}</a>`; };
  const feels = (day, got) => `<div class="feel">${Array.from({ length: 10 }, (_, i) => `<button data-feel="${i + 1}" data-day="${day}" aria-pressed="${got.feel === i + 1}">${i + 1}</button>`).join("")}</div>`;
  // The menu at the foot, in drawings. Each page says its own name, and the one you're on is marked.
  const MENU = ["plan", "timeline", "stats", "trends", "guide"];
  const foot = on => `<nav class="foot" aria-label="pages"><div>${MENU.map(k => `<a href="#${k}" aria-label="${k === "guide" ? "runs and pace" : k}" title="${k === "guide" ? "runs and pace" : k}"${k === on ? ' aria-current="page"' : ""}>${drawn(k)}</a>`).join("")}</div></nav>`;
  function start() {
    const on = Store.hasToken();
    app.innerHTML = `<header class="top"><h1 class="brand">varv</h1></header><div class="home" hidden></div><section class="now-run k-easy"><p class="at">one run at a time</p><p class="sub">${on ? "Three questions, and your first run is waiting." : "Your plan and your runs live in a private GitHub repo of your own. Nobody else can see them."}</p><a class="do" href="${on ? "#new" : "#sync"}"><span>${on ? "make my plan" : "connect"}</span></a>${on ? "" : `<a class="sub twice" href="#new">start now, connect later</a>`}</section>`;
  }

  // A month is two graphs over its days. A year is one graph, and stats opens it.
  const thisMonth = () => today().slice(0, 7), next = (m, n) => { const d = at(m + "-15"); d.setMonth(d.getMonth() + n); return iso(d).slice(0, 7); };
  // Only what is finished. What's ahead is on the plan page.
  const finished = d => [...d.extra.map(run => ({ day: run.day, run })), ...d.days.filter(x => d.done[x.day]).map(x => ({ day: x.day, x, run: d.done[x.day].run }))].sort((a, b) => a.day < b.day ? -1 : 1);
  const kmOf = y => y.run ? y.run.km : y.x.km, sum = (l, f) => Math.round(l.reduce((a, y) => a + f(y), 0));
  const hours = s => { const m = Math.round(s / 60); return m < 60 ? m + " min" : `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, "0")}`; };
  // Everything on one line, the latest at the top: the events to come, the next planned run, today, and every run you've done. The rest of the plan is one tap away. Left of the line is when, right of it is what.
  // The line swells at a run, and more for a longer one. It is the same drawing for each, as wide as the run is long.
  const SWELL = (l => `M0 -40${l.map(([x, y]) => `L${x} ${y}`).join("")}L0 40${l.toReversed().map(([x, y]) => `L${-x} ${y}`).join("")}Z`)(Array.from({ length: 41 }, (_, i) => i * 2 - 40).map(y => [Math.exp(-((y / 13) ** 2) / 2).toFixed(3), y]));
  function timeline() {
    const d = all();
    if (!d) return start();
    const { plan, now } = d, done = finished(d).reverse(), runs = Store.runs();
    // An event goes once you've run it, since the run is there then. One you signed up for stays a week, so that its run can still be connected.
    const events = Store.events().filter(e => !(e.day <= now && Plan.runOf(e, runs)) && (e.day >= now || e.status === "in" && e.run !== "none" && e.day >= plus(now, -7))).map(e => ({ day: e.day, e }));
    // The plan shows only its next run, quietly, unless that is an event, which has its own row
    const ahead = d.days.find(x => x.day >= now && !d.done[x.day] && x.kind !== "rest"), soon = ahead && !events.some(y => y.day === ahead.day) ? [{ day: ahead.day, soon: ahead }] : [];
    const rows = [...events, ...soon, ...done, ...([...events, ...soon, ...done].some(y => y.day === now) ? [] : [{ day: now, today: true }])].sort((a, b) => a.day < b.day ? 1 : a.day > b.day ? -1 : 0);
    const months = y => y.day.slice(0, 4) * 12 + +y.day.slice(5, 7);
    const row = (y, n) => {
      const { day, x, run, e } = y, up = rows[n - 1], next = rows[n + 1], first = !up || months(up) !== months(y), same = up?.day === day, [date, mon] = dm(day).split(" ");
      // A month without a run or an event is only a longer stretch of line
      const gap = next ? Math.min(3, Math.max(0, months(y) - months(next) - 1)) * (day > now ? 0 : 2.1) + (day <= now && !y.today && months(next) !== months(y) ? 1.25 : 0) : 0;
      const when = `<span class="date"><em>${same ? "" : date}</em></span>`, newYear = up && up.day !== now && up.day.slice(0, 4) !== day.slice(0, 4) ? `<ol><li class="year">${day.slice(0, 4)}</li></ol>` : "";
      // Each month is a part of its own, so that its name can stay at the top until the last run of it has gone
      const li = (is, inside) => `${first ? `${up ? "</ol></section>" : ""}${newYear}<section><h2>${mon}</h2><ol>` : ""}<li class="${is}${day === now ? " now" : ""}" data-year="${day.slice(0, 4)}" style="--gap:${gap}rem${is === "ran" ? `;--w:${Math.min(20, kmOf(y) * .6).toFixed(1)}px` : ""}">${inside}</li>`;
      if (y.soon) return li("soon", `<div>${when}<i></i><a href="#plan-run-${day}"><strong>${y.soon.min ? y.soon.min + " min" : +(+y.soon.km).toFixed(1) + " km"} <span>${label(y.soon)}</span></strong><small>${until(day)}</small></a><a class="all" href="#plan">plan <span>›</span></a></div>`);
      if (y.today) return li("here", `<div>${when}<i></i><strong>today</strong></div>`);
      if (e) return li(e.status === "in" ? "in" : "maybe", `<a href="#event-${esc(e.id)}">${when}<i></i><strong class="name">${drawn("medal")}${esc(e.name)}</strong><small>${e.day < now ? "connect your run" : until(e.day)}</small></a>`);
      const name = run?.name || (x && ["race", "test"].includes(x.kind) ? nameOf(x, plan) : ""), far = `${+kmOf(y).toFixed(1)} km`, kind = name ? "" : kindSaid(run, d, x);
      return li("ran", `<a href="#${x ? "run-" + day : "log-" + esc(run.id)}">${when}<svg viewBox="-1 -40 2 80" preserveAspectRatio="none" aria-hidden="true"><path d="${SWELL}"/></svg>${name ? `<strong class="name">${run?.name || x?.kind === "race" ? drawn("medal") : ""}${esc(name)}</strong>` : `<strong>${far}${kind ? ` <span>${kind}</span>` : ""}</strong>`}<small>${[name && far, ...(run ? [clock(run.s), pace(run.s / run.km) + " /km"] : ["done"])].filter(Boolean).join(", ")}</small></a>`);
    };
    app.innerHTML = `<header class="top"><a href="#home">‹ home</a><span class="in-year" aria-hidden="true"></span></header><div class="named-event"><h1 class="heading">timeline</h1><a class="pencil" href="#event-new" aria-label="add an event">${drawn("plus")}</a></div><div class="log">${rows.map(row).join("")}</ol></section></div>${done.length ? "" : `<p class="sub">Your runs gather here, one by one.</p>`}${foot("timeline")}`;
  }
  // The year of the rows you're looking at, in the top line once the title has scrolled away
  const sayYear = () => { const say = $(".in-year"); if (!say) return; const edge = say.parentNode.getBoundingClientRect().bottom, rows = [...app.querySelectorAll(".log [data-year]")], row = rows.find(r => r.getBoundingClientRect().bottom > edge + 16) || rows.at(-1); say.classList.toggle("on", $(".heading").getBoundingClientRect().bottom < edge); if (say.textContent !== row.dataset.year) say.textContent = row.dataset.year; };
  // Stats open on the year you're in, or the latest one with a run
  function stats() {
    const d = all();
    if (!d) return start();
    yearScreen(finished(d).at(-1)?.day.slice(0, 4) || d.now.slice(0, 4));
  }
  // The small words at the top right of the graph. Distance or time holds for the month and the year alike.
  const switches = l => `<div class="switches">${l.map(k => `<div class="lens">${k.map(w => `<button data-by="${w}" aria-pressed="${w === yearBy || w === yearOf}">${w}</button>`).join("")}</div>`).join("")}</div>`;
  // A month is one big number, and two graphs over one row of dates: how far with how fast on top of it, and how it adds up next to the month before. A finger reads both, the day you picked is named under them, and a tap opens the run.
  let slider = null, slid = null, days_ = [], dayOn = { key: "", i: 0 };
  function monthScreen(m) {
    const d = all();
    if (!d) return start();
    if (!/^\d{4}-\d\d$/.test(m)) return location.replace("#stats");
    const { plan, now, days, done } = d, items = finished(d), month_ = now.slice(0, 7), first = items[0]?.day.slice(0, 7) || month_, last = [month_, items.at(-1)?.day.slice(0, 7) || ""].sort()[1], mine = items.filter(y => y.day.startsWith(m)), sh = k => month(k + "-15").slice(0, 3), before = next(m, -1);
    const secs = y => y.run?.s || 0, add = (l, f) => l.reduce((a, y) => a + f(y), 0), events = Store.events().filter(e => e.day.startsWith(m)), timed = yearOf === "time";
    // What the bars measure: distance, or time
    const of_ = timed ? secs : kmOf, words = v => timed ? hours(v) : +v.toFixed(1) + " km", whole = v => timed ? hours(v) : Math.round(v) + " km";
    let up = 0; const old = items.filter(y => y.day.startsWith(before)), upTo = n => add(old.filter(y => Number(y.day.slice(8)) <= n), of_), oldAll = add(old, of_);
    days_ = [];
    for (let day = m + "-01"; day.startsWith(m); day = plus(day, 1)) {
      const l = mine.filter(y => y.day === day), big = [...l].sort((a, b) => kmOf(b) - kmOf(a))[0], much = add(l, of_), s = add(l, secs), far = add(l.filter(secs), kmOf);
      const name = big ? big.run?.name || events.find(e => e.day === day)?.name || (big.x && ["race", "test"].includes(big.x.kind) ? nameOf(big.x, plan) : "") : "";
      up += much;
      days_.push({ day, n: Number(day.slice(8)), much, ok: !!big, later: day >= now && !big, up, past: upTo(Number(day.slice(8))), pace: s && far ? s / far : 0, name, what: name || (big?.x ? label(big.x) : big ? kindSaid(big.run, d) || "run" : ""), href: big ? big.x ? "#run-" + day : "#log-" + big.run.id : "",
        tone: big ? big.x ? tone(big.x) : big.run.name ? "k-hard" : big.run.km >= 13 ? "k-long" : "k-easy" : "" });
    }
    const key = m, today_ = days_.findIndex(x => x.day === now), ran = days_.filter(x => x.ok), lead = ran.length ? days_.indexOf(ran.at(-1)) : Math.max(0, today_);
    if (dayOn.key !== key) dayOn = { key, i: today_ >= 0 && days_[today_].ok ? today_ : lead };
    const n = days_.length, X = x => (x.n - .5) / n * 100, top = Math.max(timed ? 1800 : 5, ...days_.map(x => x.much)), timedRuns = days_.filter(x => x.pace && x.much);
    // The fastest run's dot stands as high as the tallest bar, and the others under it. Runs at about the same pace stay close together.
    const paces_ = timedRuns.map(x => x.pace), quick = Math.min(...paces_), wide = Math.max(40, Math.max(...paces_) - quick), paced = timedRuns, most = Math.max(...days_.map(x => x.much)) / top * 100, P = x => 100 - most * (1 - (x.pace - quick) / wide * .86);
    const peak = Math.max(1, days_.at(-1).up, oldAll), U = v => 97 - v / peak * 94, line = l => l.map(([x, v], i) => `${i ? "L" : "M"}${X({ n: x }).toFixed(2)} ${U(v).toFixed(2)}`).join(""), so = days_.filter(x => !x.later), old_ = days_.filter(x => plus(before + "-01", x.n - 1).startsWith(before)).map(x => [x.n, x.past]);
    // Two dates side by side don't fit, so of two days in a row only the longer run has its date
    const dated = []; for (const x of days_.filter(x => x.much).sort((a, b) => b.much - a.much || a.n - b.n)) if (!dated.some(y => Math.abs(y.n - x.n) === 1)) dated.push(x);
    // The four numbers
    const t = add(mine, secs), rung = (v, l) => [...l].reverse().find(q => q <= v) || l[0], MIN = [600, 1800, 3600, 7200, 18000, 36000, 72000, 180000], KM = [2, 5, 10, 20, 50, 100, 200, 500], unit = v => v >= 3600 ? v / 3600 + "h" : v / 60 + "m";
    // Two lines at most behind the bars, and one behind the sum
    const size = top / 2.4 > 0 && rung(top * .48, timed ? MIN : KM), rungs = [1, 2].map(k => k * size).filter(v => v <= top), high = rung(peak, timed ? MIN : KM), mark = (v, y) => `<s style="top:${y.toFixed(2)}%"><small>${timed ? unit(v) : v}</small></s>`, step = (k, t_, sign) => k < first || k > last ? `<span>${sign}</span>` : `<a href="#month-${k}" aria-label="${t_}">${sign}</a>`;
    const four = mine.length ? [[mine.length, mine.length === 1 ? "run" : "runs"], ...(timed ? [[sum(mine, kmOf) + " km", "distance"]] : t ? [[hours(t), "running"]] : []), ...(t ? [[pace(t / add(mine.filter(secs), kmOf)), "per km"]] : []), [words(Math.max(...mine.map(of_))), "longest"]] : [];
    // One line from elsewhere at most: the wrapped, the coach on the latest week, or the checkpoint once it's reached
    const said = Object.keys(d.coach.weeks).filter(w => plus(w, 6).startsWith(m)).sort().at(-1), check = plan.extra?.checkpoint?.startsWith(m) && (l => l.length && l.filter(y => done[y.day]).length)(days.filter(y => y.week > 0 && y.day <= plan.extra.checkpoint)), due = check !== false && check !== undefined && days.filter(y => y.week > 0 && y.day <= plan.extra.checkpoint).length;
    const word = Wrapped.ready(m, now) && mine.some(y => y.run) ? `<a href="#wrapped-${m}">${month(m + "-15")} wrapped <span>›</span></a>` : said ? `<a href="#week-${said}">${esc(d.coach.weeks[said].head)} <span>›</span></a>` : due && check === due ? `<a href="#plan">All ${due} done, kept easy, nothing hurting? Then add a fourth day <span>›</span></a>` : "";
    app.innerHTML = `<header class="top"><a href="#year-${m.slice(0, 4)}">‹ ${m.slice(0, 4)}</a></header><div class="head"><h1 class="month">${month(m + "-15")}</h1><nav class="steps-to">${step(before, month(before + "-15"), "‹")}${step(next(m, 1), month(next(m, 1) + "-15"), "›")}</nav></div>
      <div class="whole-month${timed ? " timed" : ""}">${mine.length ? `<b>${(([a, b]) => `${a}<span>${b}</span>`)(timed ? [hours(add(mine, of_)), ""] : [Math.round(add(mine, of_)), "km"])}</b><p data-of="up"></p>` : `<p>no runs</p>`}</div>
      ${four.length ? `<div class="four">${four.map(([v, w]) => `<div><b>${v}</b><span>${w}</span></div>`).join("")}</div>` : ""}
      ${!mine.length ? "" : `<section class="days chart" aria-label="${month(m + "-15")}, day by day"><div class="said"><span>${timed ? "time" : "km"}${paced.length ? ", and pace as a line" : ""}</span>${switches([["distance", "time"]])}</div><div class="slide">
        <div class="both"><div class="rungs" aria-hidden="true">${rungs.map(v => mark(v, 100 - v / top * 100)).join("")}</div><div class="bars">${days_.map(x => `${x.href ? `<a href="${x.href}" draggable="false" aria-label="${esc(`${wd(x.day)} ${x.n}, ${x.much ? words(x.much) : ""} ${x.name}`)}"` : "<span"} class="${x.tone}">${x.much ? `<i style="height:${Math.max(4, x.much / top * 100)}%"></i>` : ""}${x.href ? "</a>" : "</span>"}`).join("")}</div>${paced.length ? `<div class="points" aria-hidden="true"><svg viewBox="0 0 100 100" preserveAspectRatio="none"><path d="${Chart.curve(paced.map(x => [X(x), P(x)]))}"/></svg>${paced.map(x => `<u data-n="${x.n}" style="left:${X(x)}%;top:${P(x).toFixed(1)}%"></u>`).join("")}</div>` : ""}</div>
        <div class="dates" aria-hidden="true">${dated.map(x => `<span class="${x.tone}${x.day === now ? " now" : ""}" data-n="${x.n}" style="left:${X(x)}%">${x.n}</span>`).join("")}</div>
        <div class="sums"><div class="rungs" aria-hidden="true">${high <= peak ? mark(high, U(high)) : ""}</div><svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">${oldAll ? `<path class="past" d="${line(old_)}"/>` : ""}${so.length ? `<path d="${line(so.map(x => [x.n, x.up]))}"/>` : ""}</svg><u></u><em></em></div>
      </div><div class="told" data-of="km"></div></section>`}<div class="month-links">${word}${m <= month_ ? `<a href="#add-${m === month_ ? now : m + "-01"}">add a run</a>` : ""}</div>${foot("stats")}`;
    slider = { n, read: readDay, on: () => dayOn.i, open: () => days_[dayOn.i].href };
    monthScale = { X, U, before: month(before + "-15"), any: !!oldAll, words, whole, timed, all: days_.at(-1).up };
    if (mine.length) readDay(dayOn.i);
  }
  let monthScale = null;
  function readDay(i) {
    const x = days_[i], box = $(".days");
    if (!x || !box) return;
    dayOn.i = i;
    const { words, whole, timed } = monthScale, diff = timed ? Math.round((x.up - x.past) / 60) : Math.round(x.up) - Math.round(x.past), does = x.much ? `, ${words(x.much)}${x.pace ? " at " + pace(x.pace) : ""}` : x.ok ? ", done" : "", name = esc(x.what || (x.later ? "–" : "no run"));
    box.querySelector(".told").innerHTML = `${x.href ? `<a href="${x.href}"><b>${name}</b> <span>›</span></a>` : `<b class="none">${name}</b>`}<span>${short(x.day)}${does}</span>`;
    const old = monthScale.before.length > 5 ? monthScale.before.slice(0, 3) : monthScale.before;
    $(".whole-month p").textContent = x.later ? "so far" : !monthScale.any ? "" : diff ? `${timed ? hours(Math.abs(diff) * 60) : Math.abs(diff)} ${diff > 0 ? "more" : "less"} than ${old} by then` : `the same as ${old} by then`;
    box.querySelectorAll(".bars > *").forEach((e, k) => e.classList.toggle("on", k === i));
    box.querySelectorAll("[data-n]").forEach(e => e.classList.toggle("on", Number(e.dataset.n) === x.n));
    const dot = box.querySelector(".sums u"), sum_ = box.querySelector(".sums em"), at_ = `left:${monthScale.X(x)}%;top:${monthScale.U(x.up)}%`; dot.style.cssText = at_;
    // How much it was by then, until it's all of it
    sum_.textContent = x.up && x.up < monthScale.all ? whole(x.up) : ""; sum_.style.cssText = at_;
  }
  // ---- Wrapped ----
  const opener = (key, now) => Wrapped.ready(key, now) && Store.runs().some(r => r.day.startsWith(key)) ? `<a class="open-wrap" href="#wrapped-${key}">${key.length === 4 ? key : month(key + "-15")} wrapped &nbsp;→</a>` : "";
  // The latest one that is ready. A year's stays in front through January.
  const latest = now => { const l = [...new Set(Store.runs().flatMap(r => [r.day.slice(0, 4), r.day.slice(0, 7)]))].filter(k => Wrapped.ready(k, now)).sort(); const y = l.filter(k => k.length === 4).at(-1), m = l.filter(k => k.length === 7).at(-1); return [y && Wrapped.ready(y, now) && now < Number(y) + 1 + "-01-31" ? y : m].filter(Boolean); };
  // Bars for what adds up. Pace doesn't, so it gets a line, and higher is faster.
  const monthRows = rows => rows.map(({ label, values, at: best, text }) => {
    const have = values.filter(v => v > 0), hi = Math.max(...have), lo = Math.min(...have), dots = label === "pace";
    if (dots) {
      const pts = values.map((v, i) => v ? [(i + .5) / 12 * 100, 10 + (hi > lo ? (v - lo) / (hi - lo) : 0) * 80] : null).filter(Boolean), on = pts[values.slice(0, best).filter(Boolean).length];
      return `<figure class="best"><figcaption><span>${label}</span><b>${esc(text)}</b></figcaption><div class="curve plot" role="img" aria-label="${label} for each month, best in ${esc(text)}"><svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path d="${Chart.curve(pts)}"/></svg><u style="left:${on[0]}%;top:${on[1]}%"></u></div></figure>`;
    }
    return `<figure class="best"><figcaption><span>${label}</span><b>${esc(text)}</b></figcaption><div class="cols" role="img" aria-label="${label} for each month, best in ${esc(text)}">${values.map((v, i) => `<span><i${i === best ? ' class="on"' : ""} style="--y:${v ? Math.max(3, v / hi * 100) : 0}%"${v ? "" : " hidden"}></i></span>`).join("")}</div></figure>`;
  }).join("") + `<div class="best-names" aria-hidden="true">${[..."jfmamjjasond"].map(c => `<span>${c}</span>`).join("")}</div>`;
  function wrapped(key) {
    const d = all();
    if (!d) return start();
    const runs = [...Store.runs()].sort((a, b) => a.day < b.day ? -1 : a.day > b.day ? 1 : 0), list = Wrapped.ready(key, d.now) ? Wrapped.cards(runs, key, { plan: d.plan, now: d.now, noteOf: r => d.ticks[d.key(r)]?.note ?? r.words, shoeOf: r => d.shoes[Plan.shoeOf(r, d.ticks[d.key(r)], d.shoes)]?.name }) : [];
    if (!list.length) return location.replace("#stats");
    if (wrap.key !== key) wrap = { key, i: 0 };
    wrap.i = Math.max(0, Math.min(list.length - 1, wrap.i));
    const c = list[wrap.i], n = c.big.length, last = wrap.i === list.length - 1, home = key.length === 4 ? "year-" + key : "month-" + key;
    app.innerHTML = `<header class="top"><a href="#${home}">‹ ${key.length === 4 ? key : month(key + "-15")}</a></header><div class="ticks" aria-hidden="true">${list.map((_, i) => `<i${i <= wrap.i ? ' class="on"' : ""}></i>`).join("")}</div>
      <section class="wrap k-${c.tone}" aria-live="polite"><small>${esc(c.top)}</small>${c.rows ? monthRows(c.rows) : `<p class="wrap-big${/^\d/.test(c.big) ? " num" : ""}" style="font-size:${n > 60 ? 1.7 : n > 40 ? 2.1 : n > 22 ? 2.6 : n > 13 ? 3 : n > 8 ? 3.7 : 5}rem">${esc(c.big)}</p><p class="wrap-text">${esc(c.text)}</p>`}</section>
      <div class="wrap-nav"><button data-step="-1"${wrap.i ? "" : " disabled"}>back</button>${last ? `<a href="#${home}">done</a>` : `<button data-step="1">next</button>`}</div>`;
  }
  // A year is one graph, with a bar for each month or each week. It reads the whole year in large until a finger picks a bar, by a slide or a tap. A second tap opens its month, and a tap anywhere else brings the year back.
  const YEAR = "varv.year";
  let [yearBy, yearOf] = (() => { try { const l = (localStorage.getItem(YEAR) || "").split(" "); return [l.includes("weeks") ? "weeks" : "months", l.includes("time") ? "time" : "distance"]; } catch (e) { return ["months", "distance"]; } })(), yearOn = { key: "", i: -1 }, yearBars = [], yearAll = null;
  function yearScreen(y) {
    const d = all();
    if (!d) return start();
    const { now } = d, items = finished(d), y_ = now.slice(0, 4), first = items[0]?.day.slice(0, 4) || y_, last = [y_, items.at(-1)?.day.slice(0, 4) || ""].sort()[1], mine = items.filter(x => x.day.startsWith(y));
    if (!(y >= first && y <= last)) return location.replace("#stats");
    const parts = [], long = o => say(o.day, o.month ? { day: "numeric", month: "long" } : { day: "numeric" });
    if (yearBy === "months") for (let m = y + "-01"; m.startsWith(y); m = next(m, 1)) parts.push({ from: m + "-01", to: m + "-31", name: month(m + "-15"), month: m });
    else for (let a = y + "-01-01"; a.startsWith(y);) { const w = plus(a, 6 - (at(a).getDay() + 6) % 7), to = w.startsWith(y) ? w : y + "-12-31"; parts.push({ from: a, to, name: a === to ? long({ day: a, month: true }) : a.slice(0, 7) !== to.slice(0, 7) ? `${dm(a)} to ${dm(to)}` : `${long({ day: a })} to ${long({ day: to, month: true })}`, month: a.slice(0, 7) }); a = plus(to, 1); }
    // As on the run page: distance in bars with its numbers on the left, time as a line with its own on the right. Both start at zero, and the highest bar and the highest point of the line stand equally high, so a month where the line is above its bar was slower than the longest one. Under them the bars are mirrored, faintly.
    const big = v => { const m = Math.round(v / 60); return m < 60 ? `${m}<span>min</span>` : `${Math.floor(m / 60)}<span>h</span> ${String(m % 60).padStart(2, "0")}`; };
    const told = (l, name, rest) => { const km = sum(l, kmOf), t = l.reduce((a, y) => a + (y.run?.s || 0), 0); return { ...rest, name, km, t, big: `${km}<span>km</span>`, time: t ? big(t) : "", said: `${km} km${t ? `, ${hours(t)}` : ""}`, sub: l.length === 1 ? "1 run" : l.length ? l.length + " runs" : rest.later ? "no runs yet" : "no runs" }; };
    yearBars = parts.map(p => told(mine.filter(x => x.day >= p.from && x.day <= p.to), p.name, { month: p.month, later: p.from > now }));
    yearAll = told(mine, y === y_ ? "so far" : "all year", {});
    const key = y + yearBy; if (yearOn.key !== key) yearOn = { key, i: -1 };
    const top = Math.max(1, ...yearBars.map(b => b.km)),  to = (k, s) => k < first || k > last ? "" : `<a href="#year-${k}">${s}</a>`, bar = (v, of) => v ? `<i style="height:${v / of * 100}%"></i>` : "";
    const ROOM = .97, X = i => (i + .5) / yearBars.length * 100, marks = (most, steps, room, word) => { const s = steps.find(s => most / s < 4) || steps.at(-1), l = []; for (let v = s; v <= most / room * .94; v += s) l.push(`<small style="bottom:${v / most * room * 100}%">${word(v)}</small>`); return l.join(""); };
    // Week by week the time jumps too much for a line, so there each week is calmed by the two before it and the two after. The card has the week's own.
    const run_ = yearBars.filter(b => !b.later), calm = (b, i) => { if (yearBy === "months") return b.t; let t = 0, n = 0; for (let k = -2; k < 3; k++) if (run_[i + k]) { const w = 3 - Math.abs(k); t += run_[i + k].t * w; n += w; } return t / n; }, times = run_.map(calm), low = Math.max(1, ...times);
    run_.forEach((b, i) => b.y = 100 - times[i] / low * ROOM * 100);
    const line = run_.map((b, i) => [X(i), b.y]), some = mine.some(x => x.run?.s);
    const over = `<div class="over" aria-hidden="true">${some && line.length > 1 ? `<svg viewBox="0 0 100 100" preserveAspectRatio="none"><path d="${Chart.curve(line)}"/></svg>` : ""}<u${some && line.length === 1 ? ` class="only" style="left:${line[0][0]}%;top:${line[0][1]}%"` : " hidden"}></u><div class="km">${mine.length ? marks(top, [1, 2, 5, 10, 20, 25, 50, 100, 200], ROOM, v => v) : ""}</div><div class="h">${some ? marks(low / 3600, [.25, .5, 1, 2, 5, 10, 20, 50], ROOM, v => v < 1 ? v * 60 + "m" : v + "h") : ""}</div></div>`;
    app.innerHTML = `<header class="top"><a href="#home">‹ home</a></header><div class="head"><h1 class="month">${y} <span>stats</span></h1><nav>${to(String(y - 1), "‹ " + (y - 1))}${to(String(+y + 1), +y + 1 + " ›")}</nav></div>${opener(y, now)}
      <section class="span chart k-easy by-${yearBy}"><div class="read" aria-live="polite"></div><div class="key"><span>distance</span><span>time</span>${switches([["months", "weeks"]])}</div><div class="bars slide">${yearBars.map(b => `<a${b.later ? "" : ` href="#month-${b.month}"`} draggable="false" aria-label="${b.name}, ${b.said}, ${b.sub}"><span class="up">${bar(b.km, top / ROOM) || (b.later ? "" : '<i class="rest"></i>')}</span><span class="down">${bar(b.km, top / ROOM)}</span></a>`).join("")}${over}</div><div class="names" aria-hidden="true">${[..."jfmamjjasond"].map(c => `<span>${c}</span>`).join("")}</div></section>${foot("stats")}`;
    slider = { n: yearBars.length, read: readBar, on: () => yearOn.i, open: () => yearBars[yearOn.i]?.later === false ? "#month-" + yearBars[yearOn.i].month : "", twice: true };
    readBar(yearOn.i);
  }
  // One bar in large, or the whole year for -1
  function readBar(i) {
    const b = yearBars[i] || yearAll, box = $(".span");
    if (!b || !box) return;
    yearOn.i = i;
    // A bar you can open is a card, and all of it is the link. The whole year is laid out the same, without the card, so nothing moves.
    const open = b.later === false, t = open ? "a" : "div";
    box.querySelector(".read").innerHTML = `<${t} class="tile"${open ? ` href="#month-${b.month}"` : ""}><p>${b.name}</p><p class="sub">${b.sub}</p><div><b>${b.big}</b>${b.time ? `<b class="time">${b.time}</b>` : ""}</div>${open ? `<i aria-hidden="true">→</i>` : ""}</${t}>`;
    box.classList.toggle("whole", i < 0);
    box.querySelectorAll(".bars a").forEach((a, k) => a.classList.toggle("on", k === i));
    const dot = box.querySelector(".over u"); if (!dot.matches(".only")) { dot.hidden = !(b.t > 0 && i >= 0); dot.style.cssText = `left:${(i + .5) / yearBars.length * 100}%;top:${b.y}%`; }
    box.querySelectorAll(".names span").forEach((s, k) => s.classList.toggle("on", i >= 0 && k === Number(b.month.slice(5)) - 1));
  }
  const wholeYear = () => { if (yearOn.i >= 0 && $(".span")) readBar(-1); };
  // Sliding a finger over a graph of days, weeks or months. A short tap opens what is read, in a year only if it was read already. After a slide or a long look nothing opens.
  const barAt = (box, x) => { const r = box.getBoundingClientRect(); return Math.max(0, Math.min(slider.n - 1, Math.floor((x - r.left) / r.width * slider.n))); };
  app.addEventListener("pointerdown", e => { const box = e.target.closest(".slide"); const i = box && barAt(box, e.clientX); slid = box && { box, x: e.clientX, t: e.timeStamp, moved: false, fresh: slider.twice && i !== slider.on() }; if (box) slider.read(i); });
  // A tap beside the graph, on nothing that does something itself, brings the whole year back. Scrolling doesn't.
  let away = null;
  addEventListener("pointerdown", e => { away = e.target.closest?.(".slide, a, button") ? null : { x: e.clientX, y: e.clientY }; });
  addEventListener("pointerup", e => { if (away && Math.hypot(e.clientX - away.x, e.clientY - away.y) < 10) wholeYear(); away = null; });
  addEventListener("pointermove", e => {
    const box = slid?.box || e.target.closest?.(".slide");
    if (!box?.isConnected) { if (e.pointerType === "mouse" && !e.target.closest?.(".read")) wholeYear(); return; }
    if (slid && Math.abs(e.clientX - slid.x) > 8) slid.moved = true;
    const i = barAt(box, e.clientX); if (i !== slider.on()) slider.read(i);
  });
  for (const end of ["pointerup", "pointercancel"]) addEventListener(end, e => { if (slid?.box) { const over = slid = { read: slid.moved || slid.fresh || e.timeStamp - slid.t > 400 }; setTimeout(() => { if (slid === over) slid = null; }, 400); } });
  app.addEventListener("focusin", e => { const a = e.target.closest(".slide a"); if (a && !slid) slider.read([...a.parentElement.children].indexOf(a)); });
  app.addEventListener("click", e => {
    if (!e.target.closest(".slide")) return;
    e.preventDefault(); const read = slid?.read; slid = null;
    if (!read && slider.open()) location.hash = slider.open();
  });

  // The guide with the pace you set for this run
  const guideFor = (x, plan) => Guide(x.pace ? { ...plan, paces: { ...plan.paces, [x.kind === "long" ? "easy" : x.kind]: x.pace, ...(x.kind === "long" && { slow: x.pace + 15 }) } } : plan);
  const deep = (kind, x, guide) => { const k = guide.kinds[kind], p = (t, s) => `<h3>${t}</h3><p>${s}</p>`; return `<div class="more">${p("why", k.why)}${k.steps(x).map(([a, b, c]) => p(`${a}: ${b[0].toLowerCase() + b.slice(1)}`, c)).join("")}${Store.watch() ? p("on your watch", k.watch) : ""}${p("the trap", k.trap)}${p("before you go", k.before)}<p class="src">${k.from}</p></div>`; };
  const back = () => `<header class="top"><a href="#${from}">‹ ${from.startsWith("month-") ? month(from.slice(6) + "-15") : from.startsWith("look-") ? "look back" : from}</a></header>`;

  // Words in a note that say the pace was meant to change
  const WORKOUT = /on.?offs?|\breps?\b|repeat|ladder|stair|progression|tempo|up.?downs?|variation|\bhill|interval|benchmark|kickstart/i;
  // How hard a stretch was, from 0, easy, to 1, hard. Pace: from your easy pace to your race pace. Heart: from just under the easy limit to the top zone. Hills: a climb of 8% is as hard as it gets.
  // Steps, stride, bounce and time on the ground aren't easy or hard in themselves, so they have no grade. A guessed pace gives none either.
  const gradePace = plan => plan.guess || !(plan.paces?.easy > plan.paces?.race) ? null : s => (plan.paces.easy - s) / (plan.paces.easy - plan.paces.race);
  // Heights along the way, for a run or a course
  const hills = (c, more) => ({ any: true, title: "hills", span: 30, points: c.h.map((y, i, l) => ({ x: i * c.km * 1000 / (l.length - 1), y, at: `at ${(i * c.km / (l.length - 1)).toFixed(1)} km` })), fmt: v => Math.round(v) + " m", value: c.up + " m", sub: "up in all", ...more });
  // What the run says about you, for each measurement. On a treadmill the watch doesn't know the pace, so it says nothing about that.
  function remarks(run, plan, kind) {
    const l = run.track || (run.splits || []).filter(x => x[3] >= 100).map(([s, h, c, m]) => [m, s, h, c]), own = Store.runs().filter(r => r.from === "garmin" && r.bounce && r.id !== run.id), usual = f => own.length > 3 ? own.reduce((a, r) => a + r[f], 0) / own.length : 0, out = Plan.remarks(l, plan, { bounce: usual("bounce"), ground: usual("ground") }, kind);
    if (run.tread) delete out.pace;
    return out;
  }
  // How far back trends look: how many, and of what. It remembers the last number for each. Kept on this device only.
  const RANGE = "varv.trends", KINDS_ = { days: [3, 31], weeks: [1, 26], months: [1, 24], years: [1, 5] };
  function rangeOf(o) {
    // Before 0.25.0 it could also be this month or this year
    const kind = o?.kind === "month" ? "months" : o?.kind in KINDS_ ? o.kind : "months", each = { days: 14, weeks: 8, months: 12, years: 2, ...o?.each, ...(o?.kind === "month" ? { months: 1 } : o?.n && o.kind in KINDS_ && { [kind]: o.n }) };
    for (const k in KINDS_) each[k] = Math.max(KINDS_[k][0], Math.min(KINDS_[k][1], Math.round(each[k]) || 1));
    return { kind, each };
  }
  let range = (() => { try { return rangeOf(JSON.parse(localStorage.getItem(RANGE))); } catch (e) { return rangeOf(); } })();
  // Weight: the average of the last four weeks, so that one day never counts for much. No goal and no verdict.
  let weighing = null;
  // Starts at the last one, so that most days take a tap or two. The number can be typed too.
  function weighSheet() {
    const w = weighing, own = Store.weights().some(x => x.day === w.day && x.own);
    return `<div class="shade" data-shut></div><form id="kg-form" class="sheet k-easy" role="dialog" aria-label="log weight" novalidate><div class="sheet-top"><input id="kg-day" type="date" max="${today()}" value="${w.day}" aria-label="date">${own ? `<button type="button" data-unweigh="${w.day}">remove</button>` : ""}</div>
      <div class="conv"><button type="button" data-kg="-0.1" aria-label="less">−</button><label><input id="kg-now" inputmode="decimal" autocomplete="off" maxlength="6" value="${esc(w.kg)}" aria-label="weight in kg"><span>kg</span></label><button type="button" data-kg="0.1" aria-label="more">+</button></div>
      <p class="warn" role="status"></p><button class="do"><span>save</span></button></form>`;
  }
  const weighAt = day => { const l = Store.weights(), on = l.find(w => w.day === day), near = on || l.filter(w => w.day <= day).at(-1) || l[0]; return { day, kg: near ? near.kg.toFixed(1) : "" }; };
  // Trends: pace and heart rate in one graph, and steps, sleep and weight small under it, over the same days, weeks or months. Distance is in stats.
  function trends() {
    if (!all()) return start();
    app.innerHTML = `<header class="top"><a href="#home">‹ home</a></header><div class="titled"><h1 class="heading">trends</h1><div class="wheels"></div></div><div id="trends"></div>${weighing ? weighSheet() : foot("trends")}`;
    lately_();
    Wheels.put($(".wheels"), { kinds: KINDS_, kind: range.kind, each: range.each, change: kind => { range.kind = kind; try { localStorage.setItem(RANGE, JSON.stringify(range)); } catch (e) {} lately_(); } });
  }
  function lately_() {
    const d = all(), mean = l => l.length ? l.reduce((a, y) => a + y, 0) / l.length : 0, n = range.each[range.kind], now = d.now, runs = Store.runs().filter(r => r.day <= now), nights = Object.entries(d.sleep).map(([day, x]) => ({ day, v: x.min })).filter(x => x.day <= now), scales = Plan.steady(Store.weights());
    // Nothing is drawn from before the first run or night
    const first = [...runs.map(r => r.day), ...nights.map(x => x.day)].sort()[0] || now, since = Plan.since({ kind: range.kind, n }, now), parts = Plan.pieces(first > since ? first : since, now, { weeks: n, months: n, years: n * 12 }[range.kind]), unit = parts[0].unit, from = parts[0].from, inside = (w, l) => l.filter(x => x.day >= w.from && x.day <= w.to);
    const named = w => unit === "day" ? short(w.from) : unit === "week" ? "week of " + dm(w.from) : unit === "month" ? month(w.from) + " " + w.from.slice(0, 4) : `${say(w.from, { month: "short" })} to ${dm(w.to).split(" ")[1]} ${w.to.slice(0, 4)}`;
    const bars = parts.map((w, i) => {
      const r = inside(w, runs), s = inside(w, nights), at_ = w.from;
      return { from: i, to: i + 1, name: named(w), day: at_, pace: r.length ? r.reduce((a, x) => a + x.s, 0) / r.reduce((a, x) => a + x.km, 0) : 0, heart: mean(r.filter(x => x.hr).map(x => x.hr)), steps: mean(r.filter(x => x.spm).map(x => x.spm)), sleep: s.length > (unit === "day" ? 0 : 2) ? mean(s.map(x => x.v)) : 0, weight: inside(w, scales).at(-1)?.mean || 0 };
    });
    const mine = runs.filter(r => r.day >= from), slept_ = nights.filter(x => x.day >= from), last = scales.at(-1), rest = bars.filter(b => b.sleep).slice(-4);
  const label = b => unit === "day" || unit === "week" ? dm(b.day) : unit === "month" ? bars.length < 13 ? say(b.day, { month: "narrow" }) : say(b.day, { month: "short" }) : b.day.slice(0, 4);
    const graph = Ran.trends({ bars, label, every: unit === "month" && bars.length < 13, years: unit === "quarter", pace: mine.length && mine.reduce((a, r) => a + r.s, 0) / mine.reduce((a, r) => a + r.km, 0), beat: mean(mine.filter(r => r.hr).map(r => r.hr)), steps: mean(mine.filter(r => r.spm).map(r => r.spm)), sleep: mean(slept_.map(x => x.v)), weight: last?.mean }, { say: pace, slept: v => slept(Math.round(v)), grade: gradePace(d.plan) });
    const weight = `<button class="log-weight" data-weigh aria-label="log weight" title="log weight">${drawn("plus")}</button>`;
    $("#trends").innerHTML = `${graph.main}${mine.length ? "" : `<p class="word">${runs.length ? "No runs in this time." : "No runs yet."}</p>`}<div class="weighed">${graph.weight || `<p><span>weight</span>${last ? `<span><b>${last.mean.toFixed(1)}</b> kg</span>` : ""}</p>`}${weight}</div>${mine.length ? `<p class="word">${meaning(d, mine, rest.map(b => b.sleep), d.plan)}</p>` : ""}`;
  }
  // The one thing that matters most about these runs
  function meaning(d, runs, nights, plan) {
    const mean = l => l.reduce((a, y) => a + y, 0) / l.length, l = [...runs].sort((a, b) => a.day < b.day ? -1 : 1), own = l.filter(r => r.from === "garmin"), sure = r => !r.tread || r.fixed, turn = (l, f) => l.length < 8 ? 0 : mean(l.slice(-4).map(f)) / mean(l.slice(-8, -4).map(f)) - 1, paced = l.filter(sure).slice(-4), withHr = own.filter(r => r.hr);
    const beat = turn(withHr.filter(sure), r => r.km * 1000 / (r.s / 60) / r.hr), steps = turn(own.filter(r => r.spm), r => r.spm);
    return at(d.now) - at(l.at(-1).day) > 10 * 864e5 ? "The next run matters more than any run on this graph."
      : paced.length > 3 && mean(paced.map(r => r.s / r.km)) < plan.paces.easy - 40 ? "You only have a fast gear. Slower easy runs are progress."
      : withHr.slice(-8).filter(r => r.hr > plan.ceiling).length > 2 ? "Too many runs turn into hard ones. Break that habit first."
      : nights.length && mean(nights) < 390 ? "More sleep is probably your cheapest way to get fitter."
      : beat > .03 ? "Each heartbeat carries you further than before. Your engine is growing."
      : steps > .02 ? "Quicker steps, less load on your knees. Keep that."
      : paced.length > 3 ? "Slow on purpose. Keep it that way on easy days." : "";
  }

  // What the coach wrote, in full
  const analysis = c => `<h3>next time</h3><p>${esc(c.cue)}</p><details class="essay"><summary>the full analysis</summary>${c.sections.map(x => `<h3>${esc(x.title)}</h3><p>${esc(x.text)}</p>`).join("")}<h3>next time</h3><p>${esc(c.next)}</p></details><p class="src">from your coach, Claude</p>`;
  function weekScreen(monday) {
    const c = Store.coach().weeks[monday];
    if (!c) return location.replace("#stats");
    app.innerHTML = `${back()}<h1 class="big">week ${Plan.week(monday)}</h1><p class="sub">${dm(monday)} to ${dm(plus(monday, 6))}</p><p class="says">${esc(c.head)}</p><p>${esc(c.brief)}</p>${analysis(c)}`;
  }
  // A treadmill run: the watch guesses, you know
  function treadmill(run) {
    if (!run.tread) return "";
    return `<h3>what did the treadmill say?</h3>${run.fixed ? "" : `<p class="src" style="margin:.2rem 0 0">Indoors your watch only guesses the distance.</p>`}<form id="tread" data-id="${esc(run.id)}" data-s="${run.s}"><label><input id="tread-km" inputmode="decimal" autocomplete="off" value="${run.fixed ? +run.km.toFixed(2) : ""}" placeholder="–">km</label><span>or</span><label><input id="tread-kph" inputmode="decimal" autocomplete="off" value="${run.fixed ? kph(run.s / run.km) : ""}" placeholder="–">kph</label><button>save</button></form>`;
  }
  const kindOf = (run, d, x) => run.name ? "race" : x?.kind || saidToBe(d.ticks[d.key(run)]?.kind)?.kind || (WORKOUT.test(d.ticks[d.key(run)]?.note ?? run.words ?? "") ? "tempo" : "easy");
  // A run that was done: its name, one line about it, its graph, one sentence, your notes, the shoes, the sleep and the weight. Changing those, the other graphs and Garmin are a tap away, in the row at the foot.
  // What kind of run it was: the plan's word or yours, or else what you wrote about it
  const kindSaid = (run, d, x) => { if (x) return label(x); const t = d.ticks[d.key(run)]; return theKinds()[t?.kind] ? label({ kind: t.kind }) : Plan.kindOf(t?.note ?? run.words); };
  const planned = (d, key) => d.days.find(y => y.day === key);
  const titled = (run, d, x) => { const name = run.name || (x && ["race", "test"].includes(x.kind) ? nameOf(x, d.plan) : ""), far = `${+run.km.toFixed(1)} km`, kind = name ? "" : kindSaid(run, d, x); return { name, far, kind, all: name || far + (kind ? " " + kind : "") }; };
  const dated = run => `${dm(run.day)} ${run.day.slice(0, 4)}`;
  // One sentence: the coach's, which opens all it wrote, or what the run itself says
  function sentence(run, d, x) {
    const coach = d.coach.runs[run.id];
    if (coach) return `<a class="word" href="#coach-${esc(run.id)}">${esc(coach.head)} <i>›</i></a>`;
    const said = run.tread && !run.fixed ? {} : Plan.read(run, { planned: x || saidToBe(d.ticks[d.key(run)]?.kind), plan: d.plan }), own = remarks(run, d.plan, kindOf(run, d, x)), t = said.verdict ? `${said.main} ${said.next}` : own.pace || own.heart || said.next;
    return t ? `<p class="word">${t}</p>` : "";
  }
  const garminOf = run => /^garmin:\d+$/.test(run.garmin || run.id) ? "https://connect.garmin.com/modern/activity/" + (run.garmin || run.id).slice(7) : "", stravaOf = run => /^strava:\d+$/.test(run.id) ? "https://www.strava.com/activities/" + run.id.slice(7) : "";
  // What a run was planned as. A plan that learns your paces had only the runs before it to go by, so it's asked as it was that day.
  const AGAINST = "varv.against"; let against = localStorage.getItem(AGAINST) === "on";
  const plannedAs = (now_, d) => { const x = now_.was || now_, plan = Plan.tune(Store.plan(), Store.runs().filter(r => r.day < x.day), r => (d.ticks[r.id] || d.ticks[r.day])?.feel || 0); return { x, blocks: guideFor(x, plan).blocks(x.kind, x) }; };
  // Your notes, whole, the shoes and the sleep the night before: a tap opens the page where you change them. A night that looks too short, and that you haven't confirmed, is the watch's word.
  // The weight is that day's own, and a tap logs it right here. Without one, only the last few days ask for it.
  function told(run, d, got) {
    const note = (got.note ?? run.words ?? "").trim(), shoe = d.shoes[Plan.shoeOf(run, got, d.shoes)]?.name, night = d.sleep[run.day], kg = Store.weights().find(w => w.day === run.day)?.kg, row = (k, v, none = "") => v || none ? `<span>${k}</span><span${v ? "" : ' class="none"'}>${esc(v || none)}</span>` : "";
    const scale = row("weight", kg && kg.toFixed(1) + " kg", lately(run.day) && "log it"), rows = (!run.name && !kindSaid(run, d, planned(d, d.key(run))) && lately(run.day) ? row("kind", "", "pick one") : "") + row("notes", note) + row("shoes", shoe) + row("sleep", night?.min && slept(night.min) + (night.min < 300 && !night.at ? ", says Garmin" : ""));
    return rows || scale ? `<div class="yours">${rows ? `<a href="#yours-${esc(run.id)}">${rows}</a>` : ""}${scale ? `<button data-weigh="${run.day}">${scale}</button>` : ""}</div>` : "";
  }
  function ranScreen(d, run, x) {
    const t = titled(run, d, x), key = d.key(run), got = d.ticks[key] || {}, graph = Ran.graph(run, { say: pace, paces: Plan.paceZones(d.plan), plan: x && plannedAs(x, d), against }), out = garminOf(run) || stravaOf(run), icon = (k, href, label, more = "") => `<a href="${esc(href)}" aria-label="${label}" title="${label}"${more}>${drawn(k)}</a>`;
    // It asks one thing at a time, and only about the last few days: which run it was, then how hard it felt
    const ask = x && !got.run && couldBe(d, x.day).length > 1 ? which(d, x.day) : lately(run.day) && !got.feel ? `<h3>how hard did it feel?</h3>${feels(key, got)}` : "";
    app.innerHTML = `${back()}<h1 class="heading">${esc(t.name || t.far)}${t.kind ? ` <a href="#yours-${esc(run.id)}">${t.kind}</a>` : ""}</h1><p class="sub">${[dated(run), t.name && t.far, clock(run.s), !graph && pace(run.s / run.km) + " /km", !graph && run.hr && "heart " + run.hr].filter(Boolean).join(", ")}</p>${graph && Ran.hasPlan() ? `<button class="against" data-against aria-pressed="${against}"><i></i>plan</button>` : ""}
      ${graph}${Ran.detailed(run, Plan.paceZones(d.plan)) ? `<a class="more-graphs" href="#graphs-${esc(run.id)}">all graphs <i>›</i></a>` : ""}${sentence(run, d, x)}${ask ? `<div class="${x ? tone(x) : "k-easy"}">${ask}</div>` : ""}${told(run, d, got)}
      <nav class="foot few" aria-label="this run"><div>${icon("pencil", "#yours-" + run.id, "your notes")}${out ? icon("page", out, garminOf(run) ? "open on garmin" : "open on strava", ' target="_blank" rel="noopener"') : ""}</div></nav>${weighing ? weighSheet() : ""}`;
  }
  // A page that belongs to a run, with the way back to it
  function ofRun(id, show) {
    const d = all(), run = d && Store.runs().find(r => r.id === id);
    if (!run) return location.replace("#home");
    const key = d.key(run), x = key === id ? undefined : planned(d, key);
    show(d, run, x, `<header class="top"><a href="#${x ? "run" : "log"}-${esc(key)}">‹ run</a></header>`, `${esc(titled(run, d, x).all)}, ${dated(run)}`, key);
  }
  const movedScreen = id => ofRun(id, (d, run, x, top, about) => { const own = remarks(run, d.plan, kindOf(run, d, x)), t = own.steps || own.bounce || own.ground; app.innerHTML = `${top}<h1 class="heading">all graphs</h1><p class="sub">${about}</p>${Ran.went(run, { say: pace, paces: Plan.paceZones(d.plan) })}${Ran.zones(run, { say: pace, paces: Plan.paceZones(d.plan), all: Store.runs(), when: dm, month: day => say(day, { month: "short" }) })}${Ran.moved(run)}${t ? `<p class="word">${t}</p>` : ""}`; });
  const coachScreen = id => ofRun(id, (d, run, x, top, about) => {
    const c = d.coach.runs[id], part = (t, text, open) => `<details name="coach"${open ? " open" : ""}><summary>${esc(t)}</summary><p>${esc(text)}</p></details>`;
    if (!c) return location.replace("#log-" + id);
    app.innerHTML = `${top}<h1 class="heading">${esc(c.head)}</h1><p class="sub">${about}</p><div class="coached"><p>${esc(c.brief)}</p>${part("next time", `${c.cue} ${c.next}`, true)}${c.sections.map(s => part(s.title, s.text)).join("")}<p class="src">from your coach, Claude</p></div>`;
  });
  const yoursScreen = id => ofRun(id, (d, run, x, top, about, key) => {
    const night = d.sleep[run.day], short = night && night.min < 300 && !night.at;
    app.innerHTML = `${top}<h1 class="heading">your notes</h1><p class="sub">${about}</p>${yours(d, key, run, x ? tone(x) : "k-easy")}${treadmill(run)}
      ${night ? `<h3>sleep</h3>${short ? `<div class="ask"><p>Garmin says you slept ${slept(night.min)}. Right?</p><button data-slept="${night.min}" data-day="${run.day}">yes</button>${[4, 5, 6, 7, 8].filter(n => n * 60 > night.min).map(n => `<button data-slept="${n * 60}" data-day="${run.day}">${n}h</button>`).join("")}</div>` : `<p>${slept(night.min)} the night before</p>`}` : ""}
      ${x ? `<div class="${tone(x)}">${which(d, x.day)}</div>` : ""}${run.typed ? `<a class="sub twice" href="#add-${esc(run.id)}">change the km or the time</a>` : garminOf(run) && stravaOf(run) ? `<a class="sub twice" href="${stravaOf(run)}" target="_blank" rel="noopener">open on strava</a>` : ""}`;
  });
  // What only you know about a run: how hard it was, your notes, and the shoes. key is the planned day, or the run's id when it wasn't in the plan.
  function yours(d, key, run, cls) {
    const e = d.ticks[key] || {}, on = run && Plan.shoeOf(run, e, d.shoes), pairs = Object.entries(d.shoes).filter(([id, x]) => !x.gone || id === on), worn = d.shoeKm[on], s = d.shoes[on];
    return `<div class="${cls}"><h3>how hard did it feel?</h3>${feels(key, e)}<h3><label for="tell">notes</label></h3><form id="tell-form" data-day="${esc(key)}"><textarea id="tell" rows="2" maxlength="4000" placeholder="how it went, for you and your coach">${esc(e.note ?? run?.words ?? "")}</textarea><button hidden>save</button></form>
      ${kindPick(d, key, run)}${run ? eventPick(run) : ""}
      ${run && pairs.length ? `<h3>shoes</h3><div class="chips">${pairs.map(([id, x]) => `<button data-shoe="${esc(id)}" data-day="${esc(key)}" aria-pressed="${id === on}">${esc(x.name)}</button>`).join("")}</div>${s && worn > s.limit ? `<p class="src">${Math.round(worn)} km on these. Time to look for a new pair.</p>` : ""}` : ""}</div>`;
  }
  // Any finished run can be any kind but a race, which is an event. A tap on the one it has takes your word back.
  function kindPick(d, key, run) {
    const x = planned(d, key), t = d.ticks[key]?.kind, on = theKinds()[t] ? t : x?.as || x?.kind; if (run?.name || x?.kind === "race") return "";
    const l = inUse().filter(k => k.id !== "race"), k = theKinds()[on]; if (k && !l.includes(k)) l.unshift(k);
    return `<h3>kind of run</h3><div class="chips">${l.map(k => `<button data-as="${k.id}" data-day="${esc(key)}" aria-pressed="${k.id === on}">${k.name}</button>`).join("")}</div>`;
  }
  // The runs that could be this planned one: what it has now, and those from up to `reach` days away that belong to no other.
  // Folded out, it also offers runs that Varv itself gave to another day, but never one that you picked for another day.
  const couldBe = (d, day, reach = 1) => [...(d.done[day]?.run ? [d.done[day].run] : []), ...d.extra.filter(r => r.day >= plus(day, -reach) && r.day <= plus(day, reach))].sort((a, b) => a.day + (a.at || "") < b.day + (b.at || "") ? -1 : 1);
  // Always there, folded away unless there is something to ask.
  function which(d, day) {
    const taken = Object.entries(d.ticks).flatMap(([k, t]) => k !== day && t.run ? [t.run] : []), run = d.done[day]?.run, l = Store.runs().filter(r => r.id === run?.id || r.day >= plus(day, -3) && r.day <= plus(day, 3) && !taken.includes(r.id)).sort((a, b) => a.day + (a.at || "") < b.day + (b.at || "") ? -1 : 1), none = d.ticks[day]?.run === "none", when = r => `${r.day === day ? "" : say(r.day, { weekday: "short" }) + " "}${r.at ? r.at + ", " : ""}${+r.km.toFixed(1)} km`;
    if (!l.length) return "";
    const chips = `<div class="chips">${l.map(r => `<button data-pick="${esc(r.id)}" data-day="${day}" aria-pressed="${r.id === run?.id}">${when(r)}</button>`).join("")}<button data-pick="none" data-day="${day}" aria-pressed="${none}">none of these</button></div>`;
    return couldBe(d, day).length > 1 && !d.ticks[day]?.run ? `<h3>which run was this?</h3>${chips}` : `<details class="map"><summary>${run ? `matched with ${when(run)}` : "match a run"}</summary>${chips}</details>`;
  }
  // Which event a run was: those from the days around it
  function eventPick(run) {
    const runs = Store.runs(), l = Store.events().filter(e => e.day >= plus(run.day, -3) && e.day <= plus(run.day, 3)), on = l.find(e => Plan.runOf(e, runs)?.id === run.id);
    return `<h3>event</h3><div class="chips">${l.map(e => `<button data-evrun="${e === on ? "none" : esc(run.id)}" data-event="${esc(e.id)}" aria-pressed="${e === on}">${esc(e.name)}</button>`).join("")}<a href="#event-new">${l.length ? "another" : "add an event"}</a></div>`;
  }
  function runScreen(day) {
    const d = all(), x = d?.days.find(y => y.day === day);
    if (!x) return location.replace("#home");
    const got = d.done[day];
    if (got?.run) return ranScreen(d, got.run, x);
    const guide = guideFor(x, d.plan), past = day < d.now, more = (t, c) => `<a class="${c}" href="#why-${day}">${t} <span>›</span></a>`;
    app.innerHTML = `${back()}<h1 class="heading">${titleOf(x, d.plan)}</h1><p class="sub">${day === d.now ? "today" : day === plus(d.now, 1) ? "tomorrow" : `${wd(day)} ${dm(day)}`}${got ? ", done" : day >= d.now && guide.partsOf(x.kind, x) ? ", only this run" : ""}</p>
      ${got ? "" : ahead(x, d.plan, guide, day <= d.now, day >= d.now && { day, back: x.own && mended(x) ? "undo my change" : "" }) + (noteOn(x) ? `<h3 class="note-on">your note</h3><p class="noted">${noteOn(x)}</p>` : "") + more(guide.kinds[x.kind].quick(x).cue.replace(/<br>Heart rate.*/, "").replace(/<br>/g, " "), "cue")}
      <div class="${tone(x)}">${day <= d.now ? which(d, day) : ""}</div>
      ${got ? yours(d, day, null, tone(x)) : ""}
      <div class="${tone(x)}">${!got && day <= d.now ? doneFor(day, past ? "i did run it" : "done") + (Store.watch() ? `<a class="sub twice" href="#add-${day}">or type in km and time</a>` : "") : ""}${got ? `<button class="quiet" data-undo="${day}">undo</button>${more("how to run it", "cue")}` : ""}</div>`;
  }
  const titleOf = (x, plan) => x.kind === "race" ? `${esc(plan.race.name)}<span> ${plan.race.km} km</span>` : x.kind === "test" ? "10 km<span> test</span>" : `${x.reps ? sets(x) : x.min ? x.min + " min" : x.km + " km"}<span> ${label(x)}</span>`;
  // Whether a run's own parts or pace are other than its kind has them
  const mended = x => { const k = theKinds()[x.as || x.kind] || {}; return !!x.told || !!x.as && x.kind !== k.base; };
  // The run as a picture, and its steps in three or four lines. What repeats stands out.
  // own: whose intervals a tap changes, { day } for one run or { kind } in the guide, and what the way back is called, if there is one.
  function ahead(x, plan, guide, due, own) {
    if (own) framed = { due, own };
    const q = guide.kinds[x.kind].quick(x), calm = !hard(x.kind) && x.kind !== "strides", graph = rows => Ran.planned(guide.blocks(x.kind, x), { up: calm && guide.ceiling, guess: guide.guess, how: how(x, plan), rows: rows + (due ? 4 : 0) });
    if (!q.rows) return graph(own ? 6 : 4) + said(x, guide, own);
    const rows = q.rows.map(r => [q.out && /^km/.test(r[0]) ? `${r[0]}: ${r[1]}` : `${r[1]} ${r[0]}`, r[2] && !guide.guess ? `at ${r[2]}` : "", r[4]]);
    return graph(rows.length) + `<div class="ahead">${rows.map(([a, b, on]) => `<p${on ? ' class="on"' : ""}><span>${a}</span><span>${b}</span></p>`).join("")}</div>`;
  }

  // ---- A run as a sentence. Every number in it can be tapped, and then changed under it. ----
  let part = ""; // the one you tapped: a part of the run, "n", "pace" or "size"
  const PACED = { warm: 1, off: 1, cool: 1 };
  const many = p => p.each ? p.sets || 1 : p.n; // how often you do the rounds: a row of different lengths counts as one
  const nth = () => /^each\d/.test(part) ? Number(part.slice(4)) : -1; // which of the blocks, when they differ
  function said(x, guide, own) {
    const p = guide.partsOf(x.kind, x), fast = x.kind === "strides", G = guide.guess && !x.pace, sz = x.min ? x.min + " min" : x.km + " km", whole = own?.kind; // the guide doesn't say how long a run is
    const w = (k, t) => own ? `<button data-part="${k}" aria-pressed="${part === k}">${t}</button>` : `<b>${t}</b>`, len = k => w(k, Plan.amount(p[k])), way = k => w(k + "-way", p[k].walk ? "walk" : "jog"), set = own?.kind === "new" || x.as, // only your own kinds have an effort to choose
       at_ = G ? "" : ` at ${w("pace", pace(guide.paceOf(x.kind, "on", p)))}`;
    const text = fast ? `Run easy first. Then ${w("n", p.n)} times ${len("on")} fast, with ${len("off")} of walking between.`
      : p.n ? `Warm up with a ${way("warm")} for ${len("warm")}, then ${w("n", many(p) > 1 ? many(p) + " times" : "once")}: run at ${w("pace", EFFORT[x.kind])} effort for ${p.each ? `${Plan.row(p.each, (t, i) => w("each" + i, t))}, with a ${way("off")} for ${len("off")} after each` : `${len("on")}${p.n > 1 ? `, ${way("off")} for ${len("off")}` : ""}`}. Then cool down for ${len("cool")}.`
      : `Walk ${len("warm")}. ${p.on && p.first ? `Jog the first ${len("first")} slowly. ` : ""}Then jog ${p.on ? `${len("on")}${at_} and walk ${len("off")}, ${whole ? "again and again" : `until ${w("size", sz)}`}` : `${whole ? "" : w("size", sz)}${at_}, ${w("on", "without walks")}`}. Walk ${len("cool")} home.`;
    const to = own ? own.day ? ` data-of="${own.day}"` : ` data-of="${own.kind}"` : "", chosen = own && (part === "size" ? !whole : part === "pace" ? !G || p.n && set : part.endsWith("-way") ? p.n : part === "n" ? p.n : part === "on" || p[part] || p.each?.[nth()]);
    return `<div class="in-words ${tone(x)}"${to}><p>${text.replace(/(<button[^>]*>[^<]*<\/button>)([,.])/g, '<span class="with-comma">$1$2</span>')}</p>${chosen ? turning(x, guide, p, set) : ""}${own?.back ? `<button class="quiet" data-own-back>${own.back}</button>` : ""}</div>`;
  }
  const byTime = (on, none) => `<span class="by-what">${[...(none ? [["none", "no walks"]] : []), ["s", "time"], ["m", "distance"]].map(([k, t]) => `<button data-unit="${k}" aria-pressed="${k === on}">${t}</button>`).join("")}</span>`;
  // A number to turn, beside what it counts in. Its rows come from rowsOf, once the page stands.
  const wheel = (k, name) => `<div class="dial" data-dial="${k}" tabindex="0" role="spinbutton" aria-label="${name}"></div>`, turner = (label, k, name, paced) => `<div class="this turn">${label}<span class="dials">${k ? wheel(k, name) : ""}${paced ? wheel("pace", "pace") : ""}</span></div>`;
  function turning(x, guide, p, set) {
    const i = nth(), piece = (k, t) => `<button data-piece="${k}">${t}</button>`, differ = p.n && x.kind !== "strides" ? `<div class="pieces">${piece("differ", "different lengths")}</div>` : "";
    if (i >= 0) return turner(byTime(p.each[i].m >= 0 ? "m" : "s"), "much", "how much") + `<div class="pieces">${p.each.length < 15 ? piece("add", "add one") : ""}${p.each.length > 2 ? piece("remove", "remove") : ""}${piece("same", "all the same")}</div>`;
    if (part === "n") return turner("<span>times</span>", "much", "times") + (p.each ? "" : differ);
    const choice = (k, l, on) => `<span class="by-what">${l.map(([v, t]) => `<button data-${k}="${v}" aria-pressed="${v === on}">${t}</button>`).join("")}</span>`, among = (...a) => `<div class="this turn">${choice(...a)}</div>`;
    if (part === "pace") return turner(p.n && set ? choice("effort", Object.entries(EFFORT), x.kind) : "<span>pace</span>", "", "", !guide.guess);
    if (part.endsWith("-way")) return among("way", [["walk", "walk"], ["jog", "jog"]], p[part.slice(0, -4)].walk ? "walk" : "jog");
    if (part === "size") return turner(byTime(x.min ? "s" : "m"), "much", "how far");
    const a = p[part], s = a && (PACED[part] && p.n || part === "first") && !guide.guess ? guide.paceOf(x.kind, part, p) : 0;
    return turner(byTime(!a ? "none" : a.m >= 0 ? "m" : "s", part === "on" && !p.n), a && "much", "how much", s) + (part === "on" ? differ : "");
  }
  // Small steps for short parts and larger ones for long ones. The part you run can't be nothing, the others can.
  function nudge(a, by, k) {
    const up = by > 0, { s, m } = a, size = m >= 0 ? [[200, 10], [1000, 50], [5000, 100], [Infinity, 500]] : [[60, 5], [180, 15], [600, 30], [Infinity, 60]], v = m >= 0 ? m : s, by_ = size.find(([top]) => up ? v < top : v <= top)[1], lo = k === "on" ? m >= 0 ? 50 : 10 : 0;
    return { ...a, [m >= 0 ? "m" : "s"]: step(v, by, by_, lo, m >= 0 ? 42000 : 14400) };
  }
  // What a wheel can stand on, as [number, text], with the number it has now among them
  function rowsOf(x, guide, k) {
    const p = guide.partsOf(x.kind, x), list = (from, next) => { const l = [from]; for (let v; (v = next(l.at(-1))) > l.at(-1);) l.push(v); return l; }, even = (lo, hi, by) => list(lo, v => Math.min(hi, v + by));
    const put = (l, now, say) => { if (!l.includes(now)) l = [...l, now].sort((a, b) => a - b); return { rows: l.map(v => [v, say(v)]), at: l.indexOf(now) }; };
    if (k === "pace") return put(even(180, 900, 5), guide.paceOf(x.kind, part === "pace" ? "on" : part, p), v => part === "pace" ? pace(v) : `at ${pace(v)}`);
    if (part === "n") return put(even(1, p.each ? 10 : 30, 1), many(p), String);
    if (part === "size") return x.min ? put(even(5, 600, 5), x.min, v => v + " min") : put(list(1, v => Math.min(100, v + (v < 10 ? .5 : 1))), x.km, v => v + " km");
    const i = nth(), a = i >= 0 ? p.each[i] : p[part], u = a.m >= 0 ? "m" : "s", on = i >= 0 ? "on" : part;
    return put(list(nudge({ [u]: 0 }, -1, on)[u], v => nudge({ [u]: v }, 1, on)[u]), a[u], v => Plan.amount({ [u]: v }));
  }
  // The same part by time or by distance, as near as it comes in round numbers
  function other(a, unit, sec) {
    const { s, m, ...rest } = a; if ((m >= 0) === (unit === "m")) return a;
    if (unit === "m") { const v = s / sec * 1000, r = v < 300 ? 50 : 100; return { m: s ? Math.max(r, Math.round(v / r) * r) : 0, ...rest }; }
    const v = m * sec / 1000, r = v < 120 ? 15 : v < 600 ? 30 : 60; return { s: m ? Math.max(r, Math.round(v / r) * r) : 0, ...rest };
  }
  // One tap under the sentence, as what changes in the run
  function retell(x, guide, { to, unit, paced, piece, way, effort }) {
    const p = guide.partsOf(x.kind, x), put = a => ({ parts: { ...p, [part]: a } }), sec = k => guide.paceOf(x.kind, k, p), same = a => ({ ...a, [a.m >= 0 ? "m" : "s"]: to });
    if (effort) return { kind: effort, pace: undefined, parts: p };
    // You cool down the way you warm up
    if (way) { const go = k => { const { walk, pace, ...a } = p[k]; return way === "walk" ? { ...a, walk: true } : a; }, k = part.slice(0, -4); return { parts: { ...p, [k]: go(k), ...(k === "warm" && { cool: go("cool") }) } }; }
    if (part === "pace") return { pace: to };
    // Blocks that differ start as a pyramid. A new one is like the one you're on, and comes after it.
    const i = nth(), each = (l, sets = p.each && p.sets || 1) => { const { sets: _, ...q } = p; return { parts: { ...q, each: l, n: l.length * sets, on: l[0], ...(sets > 1 && { sets }) } }; };
    if (piece === "differ") { part = "each0"; return each(p.on.m >= 0 ? [200, 400, 600, 400, 200].map(m => ({ m })) : [60, 120, 180, 120, 60].map(s => ({ s }))); }
    if (piece === "same") { const { each: l, sets, ...rest } = p; part = "on"; return { parts: { ...rest, on: l[i] } }; }
    if (piece === "add") { part = "each" + (i + 1); return each([...p.each.slice(0, i + 1), ...p.each.slice(i)]); }
    if (piece === "remove") { part = "each" + Math.max(0, i - 1); return each(p.each.filter((_, k) => k !== i)); }
    if (i >= 0) return each(unit ? p.each.map(a => other(a, unit, sec("on"))) : p.each.map((a, k) => k === i ? same(a) : a));
    if (paced) return put({ ...p[part], pace: to });
    if (part === "n" && p.each) return each(p.each, to);
    if (part === "n") return { parts: { ...p, n: to } };
    if (part === "size") return x.min ? { min: to } : { km: to };
    if (unit === "none") return { parts: { warm: p.warm, on: null, cool: p.cool } };
    if (part === "on" && !p.on) return { parts: { ...p, on: unit === "m" ? { m: 1000 } : { s: 300 }, off: unit === "m" ? { m: 100 } : { s: 60 } } };
    return put(unit ? other(p[part], unit, sec(part) || (x.kind === "strides" && part === "on" ? sec("on") || 340 : 655)) : same(p[part]));
  }
  // While a wheel turns, only the picture and the sentence follow, or the phone would lose the wheel that the finger is on. It's kept once the wheel stands still, or as soon as you touch something else.
  let turned = null, framed = null, leaving = false; // the run as it is on the wheel, and how its picture was drawn
  function runOf(of) { const d = all(), day = d?.days.find(x => x.day === of), x = day || sample(of), plan = d?.plan || thePlan(); return { of, d, day, x, plan, guide: guideFor(x, plan) }; }
  function keepTold({ of, d, day, x }, more) {
    if (day) return alter(x, d, part === "size" ? more : { ...more, told: true });
    const { parts, pace } = { ...x, ...more }, now = { parts, pace, km: parts?.n ? sized({ ...x, ...more }, thePlan()).km : undefined, ...(more.kind && { base: more.kind }) }; if (of === "new") Object.assign(draft, now); else Store.setKind(of, now);
  }
  function keepTurned() { if (!turned) return; const { of, more } = turned; turned = null; if (of !== "new" || draft) { const t = runOf(of); if (t.x) keepTold(t, more); } }
  function follow(el, x, plan) {
    const words = el.closest(".in-words"), fresh = document.createElement("template"); fresh.innerHTML = ahead(x, plan, guideFor(x, plan), framed.due, framed.own);
    const now = fresh.content.querySelector(".in-words"); words.previousElementSibling.replaceWith(now.previousElementSibling); words.querySelector("p").innerHTML = now.querySelector("p").innerHTML;
  }
  function spin() {
    if (!part) return; // the page may still be the one before, on its way to another
    for (const el of document.querySelectorAll(".in-words[data-of] .dial")) {
      const of = el.closest("[data-of]").dataset.of, k = el.dataset.dial, t = runOf(of), { rows, at } = rowsOf(t.x, t.guide, k);
      Wheels.dial(el, rows.map(r => r[1]), at, {
        change(n) {
          if (turned && turned.k !== k) keepTurned();
          const t = runOf(of), more = retell(t.x, t.guide, { to: rows[n][0], paced: k === "pace" }), x = t.day ? { ...t.x, ...sized({ ...t.x, ...more }, t.plan) } : { ...t.x, ...more }; turned = { of, k, more };
          if (!leaving) follow(el, x, t.plan);
        },
        rest() { if (!Wheels.busy()) { keepTurned(); const on = document.activeElement === el; route(true); if (on) refocus(`[data-dial=${k}]`); } },
      });
    }
  }
  // Something else touched while a wheel rolls: it stops where it was going. The sentence waits until the tap is over, or the word under the finger would be a new one and the tap lost.
  addEventListener("pointerdown", e => {
    const on = e.target.closest?.(".dial"); if (!turned || on?.dataset.dial === turned.k) return;
    const was = $(`.in-words .dial[data-dial=${turned.k}]`), { of } = turned; leaving = true; Wheels.stop(on); leaving = false; keepTurned();
    setTimeout(() => { if (!was?.isConnected || Wheels.busy() || turned) return; if (/^kind-/.test(document.activeElement?.id || "")) { const t = runOf(of); follow(was, t.x, t.plan); } else route(true); }, 450);
  }, true);
  // In a few words, for under the week
  function madeOf(x, guide) {
    const p = guide.partsOf(x.kind, x), a = Plan.amount;
    return p.n ? `${p.each ? Plan.rounds(p) : a(p.on)}${p.sets > 1 ? "" : ` at ${EFFORT[x.kind]} effort`}${p.each || p.n < 2 ? "" : `, ${p.off.walk ? "walk" : "jog"} ${a(p.off)}`}` : p.on ? `jog ${a(p.on)}, walk ${a(p.off)}` : "without walks";
  }
  // The long version: why, each step in full, and what to look out for
  function whyScreen(day) {
    const d = all(), x = d?.days.find(y => y.day === day);
    if (!x) return location.replace("#home");
    const guide = guideFor(x, d.plan);
    app.innerHTML = `<header class="top"><a href="#run-${day}">‹ run</a></header><h1 class="heading">${titleOf(x, d.plan)}</h1><p class="sub">${guide.kinds[x.kind].line}</p>${deep(x.kind, x, guide)}`;
  }
  function logScreen(id) {
    const d = all(), run = d && Store.runs().find(r => r.id === id);
    if (!run) return location.replace("#home");
    const key = d.key(run);
    ranScreen(d, run, key === id ? undefined : planned(d, key));
  }

  // ---- Runs and pace: what each kind of run looks like, and a pace to slide. The address is still #guide. ----
  const SAMPLE = { easy: { km: 5, week: 99 }, long: { km: 10, week: 99 }, tempo: { reps: [4, 3] }, intervals: { reps: [5, 3] }, strides: {}, test: {}, race: {} };
  // A kind of run as the guide shows it: your own intervals when you gave it some, or else Varv's
  const sample = id => { const k = id === "new" ? draft : theKinds()[id]; return { ...SAMPLE[k.base], ...(k.parts && { parts: k.parts }), ...(k.pace && { pace: k.pace }), ...(k.mine && { as: id }), kind: k.base }; }, pictured = (id, plan) => { const x = sample(id); return guideFor(x, plan).blocks(x.kind, x); };
  function guidePage() {
    const plan = thePlan();
    if (!plan) return start();
    const guide = Guide(plan), gone = Object.values(theKinds()).filter(k => k.gone), view = k => `<button data-view="${k}" aria-pressed="${k === kinds_}">${k}</button>`;
    const row = id => { const l = pictured(id, plan), x = sample(id), main = l.find(b => b.main), much = main?.pace || (x.kind === "strides" ? Plan.amount(guide.partsOf(x.kind, x).on) : ""); return `<a href="#kind-${id}"><span><b>${label({ kind: id })}</b>${much ? `<small>${much}</small>` : ""}</span>${picture(l)}</a>`; };
    app.innerHTML = `<header class="top"><a href="#home">‹ home</a></header><div class="named-event"><h1 class="heading views">${view("runs")}${view("pace")}</h1>${kinds_ === "runs" ? `<a class="pencil" href="#kind-new" aria-label="make a kind of run">${drawn("plus")}</a>` : ""}</div>${kinds_ === "runs" ? `<div class="kinds-of" style="--n:${Math.max(7, inUse().length)}">${inUse().map(k => row(k.id)).join("")}</div>${gone.length ? `<div class="deleted"><h2>deleted</h2>${gone.map(k => `<p><span>${k.name}</span><button data-revive="${k.id}">bring back</button></p>`).join("")}</div>` : ""}`
      : `<div class="pace-line" role="slider" tabindex="0" aria-label="pace" aria-valuemin="0" aria-valuemax="100"></div><div class="takes"></div><div class="miles"><label><input id="km" inputmode="decimal" autocomplete="off" value="${km}">km</label><span>=</span><label><input id="mi" inputmode="decimal" autocomplete="off" value="${+(km / 1.609344).toFixed(2)}">miles</label></div>`}${foot("guide")}`;
    if (kinds_ === "pace") { secs ||= plan.paces.easy; drawPace(); }
  }
  // The line goes from slower than your easy pace to 3:00, and your own paces stand on it
  let paceOf = null;
  function drawPace() {
    const box = $(".pace-line"), plan = thePlan(), P = plan.paces, W = box.clientWidth, lo = 180, hi = Math.ceil((P.easy + 60) / 30) * 30, X = s => (hi - s) / (hi - lo) * W, y = 134, pc = s => (X(s) / W * 100).toFixed(1) + "%";
    secs = Math.max(lo, Math.min(hi, secs)); paceOf = x => hi - Math.max(0, Math.min(1, x / W)) * (hi - lo);
    let s = `<defs><linearGradient id="effort"><stop offset="${pc(P.easy)}" stop-color="var(--calm)"/><stop offset="${pc((P.easy + P.tempo) / 2)}" stop-color="var(--long)"/><stop offset="${pc(P.tempo)}" stop-color="var(--tough)"/></linearGradient></defs>`;
    for (let q = hi; q >= lo; q -= 10) { s += `<path class="tick" d="M${X(q).toFixed(1)} ${y + 13}v${q % 60 ? 4 : 9}"/>`; if (q % 60 === 0) s += `<text x="${Math.max(13, Math.min(W - 13, X(q))).toFixed(1)}" y="${y + 38}" text-anchor="middle">${pace(q)}</text>`; }
    // Two names that stand close lean away from each other, and one right beside another goes
    const own = plan.guess ? [] : [["easy", P.easy, "calm"], ["tempo", P.tempo, "tough"], ["race", P.race, "tough"]].filter(([, q]) => q).sort((a, b) => b[1] - a[1]).filter(([, q], i, l) => !i || X(q) - X(l[i - 1][1]) > 14), near = i => own[i] && own[i + 1] && X(own[i + 1][1]) - X(own[i][1]) < 42;
    own.forEach(([n, q, c], i) => { const lean = near(i) ? "end" : near(i - 1) ? "start" : "middle"; s += `<text class="own" x="${(X(q) + { end: 6, start: -6, middle: 0 }[lean]).toFixed(1)}" y="${y - 19}" text-anchor="${lean}" style="fill:color-mix(in srgb, var(--${c}) 65%, var(--ink))">${n}</text><path d="M${X(q).toFixed(1)} ${y - 13}v6" style="stroke:var(--${c});opacity:.6"/>`; });
    box.innerHTML = `<div class="both-ways"><p><b>${pace(secs)}</b><span>per km</span></p><p><b>${kph(secs)}</b><span>kph on a treadmill</span></p></div><svg width="${W}" height="${y + 44 - 84}" viewBox="0 84 ${W} ${y + 44 - 84}" aria-hidden="true">${s}<rect x="0" y="${y}" width="${W}" height="6" rx="3" fill="url(#effort)" opacity=".5"/><circle cx="${X(secs).toFixed(1)}" cy="${y + 3}" r="11"/></svg>`;
    box.setAttribute("aria-valuenow", Math.round(X(secs) / W * 100)); box.setAttribute("aria-valuetext", `${pace(secs)} per km, ${kph(secs)} kph`);
    // Up to a km every second counts, and over 100 m half of one.
    const brief = k => secs * k < 60 ? `${Math.round(secs * k * 2) / 2} sec` : pace(secs * k);
    $(".takes").innerHTML = [["100 m", .1], ["500 m", .5], ["1 km", 1], ["5 km", 5], ["10 km", 10], ["15 km", 15], ["21.1 km", 21.0975], ["42.2 km", 42.195]].map(([t, k]) => `<p><span>${t}</span><b>${k > 1 ? hours(secs * k) : brief(k)}</b></p>`).join("");
  }
  const toPace = s => { s = Math.round(s / 5) * 5; if (s !== secs) { secs = s; drawPace(); } };
  app.addEventListener("pointerdown", e => { const box = e.target.closest(".pace-line"); if (!box || !e.target.closest("svg, .pace-line")) return; const pick = e => toPace(paceOf(e.clientX - box.getBoundingClientRect().left)), stop = () => { box.onpointermove = null; }; pick(e); box.setPointerCapture?.(e.pointerId); box.onpointermove = pick; box.onpointerup = box.onpointercancel = stop; });
  app.addEventListener("keydown", e => { const by = { ArrowRight: -5, ArrowUp: -5, ArrowLeft: 5, ArrowDown: 5 }[e.key]; if (by && e.target.matches(".pace-line")) { e.preventDefault(); toPace(secs + by); } });
  // Making a kind of your own: its name, a shape to start from, and the sentence. What you have so far is kept until you leave the page.
  let draft = null;
  // A new kind starts like this, and every part of its sentence can be changed
  const FIRST = { base: "tempo", parts: { warm: { s: 300, walk: true }, n: 4, on: { s: 180 }, off: { s: 90, walk: true }, cool: { s: 300, walk: true } } };
  const nameField = v => `<input id="kind-name" class="heading" value="${esc(v)}" placeholder="name it" maxlength="20" autocomplete="off" autocapitalize="none" enterkeyhint="done" aria-label="its name">`;
  // Your note on a kind: what it's for, or how to run it. It also stands on a planned run of that kind.
  const noteField = (id, v) => `<h3 class="note-on"><label for="kind-note">your note</label></h3><textarea id="kind-note" data-on="${id}" rows="1" maxlength="500" placeholder="what it's for, or how to run it">${esc(v || "")}</textarea>`;
  const jot = f => { const id = f.dataset.on, note = f.value.trim() || undefined; if (id === "new") { if (draft) draft.note = note; } else if (note !== Store.kinds()[id]?.note) { Store.setKind(id, { note }); known = null; } };
  const taken = (name, id) => Object.values(theKinds()).some(k => k.id !== id && k.name.toLowerCase() === name.toLowerCase());
  function kindScreen(id, whole) {
    const plan = thePlan(), fresh_ = id === "new", K = fresh_ ? draft ||= { name: "", ...FIRST } : theKinds()[id];
    if (!K || !plan) return location.replace("#guide");
    const x = sample(id), guide = guideFor(x, plan), k = guide.kinds[x.kind], q = k.quick(), fixed = ["race", "test"].includes(id), yoursIs = `yours, ${EFFORT[K.base]} effort`, reach_ = `every coming ${K.mine || ["easy", "long", "tempo"].includes(id) ? K.name + " run" : "run of this kind"}`; // what a change here applies to
    if (whole === true) { app.innerHTML = `<header class="top"><a href="#kind-${id}">‹ ${K.name}</a></header><h1 class="heading">${K.name}</h1><p class="sub">${K.mine ? yoursIs : k.line}</p>${deep(x.kind, x.parts ? { parts: x.parts } : null, guide)}`; return; }
    const head = fresh_ ? `${nameField(K.name)}`
      : `<div class="named-event">${revising && !fixed ? nameField(K.name) : `<h1 class="heading">${K.name}</h1>`}<button class="pencil" data-revise aria-label="${fixed ? "delete" : "rename or delete"}" aria-pressed="${revising}">${drawn("pencil")}</button></div>${revising ? `<p class="manage"><button data-delete-kind="${id}">${K.gone ? "" : "delete"}</button></p>` : `<p class="sub">${fixed ? k.line : reach_}</p>`}`
    app.innerHTML = `<header class="top"><a href="#guide">‹ runs</a></header>${head}<p class="warn" role="status"></p>${ahead(x, plan, guide, false, { kind: id, back: !K.mine && !fresh_ && (K.parts || K.pace) ? "back to varv's own" : "" })}${noteField(id, K.note)}${fresh_ ? `<div class="${tone(x)}"><button class="do" data-keep-kind><span>keep it</span></button></div>` : `<a class="cue" href="#how-${id}">${q.cue.replace(/<br>Heart rate.*/, "").replace(/<br>/g, " ")} <span>›</span></a>`}`;
  }
  // Saves a name as soon as you leave its field. An empty one, or one that another kind has, changes nothing.
  function rename(f) {
    const id = decodeURIComponent(location.hash).replace("#kind-", ""), name = clean(f.value), note = $(".warn"), twice = name && taken(name, id);
    if (note) note.textContent = twice ? "Another kind has that name." : "";
    if (id === "new") draft.name = name; else if (name && !twice && name !== theKinds()[id]?.name) { Store.setKind(id, { name: name === id ? undefined : name }); known = null; }
    return !!name && !twice;
  }

  // ---- A run typed in: km and time, for a day, or for one typed in before ----
  function addScreen(id) {
    const old = Store.runs().find(r => r.id === id && r.typed), day = old?.day || id, d = all();
    if (!d || !/^\d{4}-\d\d-\d\d$/.test(day)) return location.replace("#home");
    const t = old ? d.ticks[d.key(old)] : d.ticks[day], max = d.now;
    app.innerHTML = `${back()}<h1 class="big">how did it go?</h1><form id="add-form" class="k-easy" data-id="${esc(old?.id || "")}" data-feel="${t?.feel || ""}" novalidate><label class="when"><input id="add-day" type="date" max="${max}" value="${day > max ? max : day}" aria-label="date"></label><div class="three duo"><label><input id="add-km" inputmode="decimal" autocomplete="off" value="${old ? old.km : ""}">km</label><label><input id="add-time" data-clock inputmode="numeric" autocomplete="off" placeholder="27:00" value="${old ? clock(old.s) : ""}">time</label></div>
      <p class="sub">how hard did it feel?</p><div class="feel">${Array.from({ length: 10 }, (_, i) => `<button type="button" data-hard="${i + 1}" aria-pressed="${t?.feel === i + 1}">${i + 1}</button>`).join("")}</div><p class="message" role="status"></p><button class="do"><span>save</span></button></form>${old ? `<button class="quiet" data-unlog="${esc(old.id)}">remove this run</button>` : ""}`;
  }

  // ---- A new plan: what for, how much now, which days ----
  let q = null;
  const kmLately = now => { const l = Store.runs().filter(r => r.day > plus(now, -42)), far = [...l].filter(r => r.day > plus(now, -30)).sort((a, b) => b.km - a.km)[0]; return { n: l.length, far }; };
  function fresh_(id) {
    const e = id && Store.events().find(x => x.id === id), old = Store.plan(), l = kmLately(today());
    return { id: id || "", step: e ? 1 : 0, kind: e ? "event" : "", event: e?.id || "", name: "", day: "", km: "", time: "", far: "5", level: l.n >= 12 ? "weekly" : l.n ? "some" : "", long: l.far ? String(+l.far.km.toFixed(1)) : "", mins: l.far ? String(Math.round(l.far.s / 60)) : "", days: old?.pick || [] };
  }
  const num_ = v => parseFloat(String(v).replace(",", ".")) || 0;
  function goalOf() {
    if (q.kind === "keep") return { kind: "keep" };
    if (q.kind === "distance") return num_(q.far) >= 1 && num_(q.far) <= 100 ? { kind: "distance", km: num_(q.far) } : null;
    if (q.kind !== "event") return null;
    const e = Store.events().find(x => x.id === q.event);
    if (e) return { kind: "event", id: e.id, name: e.name, day: e.day, km: e.km };
    return q.name.trim() && q.day > today() && num_(q.km) >= 1 ? { kind: "event", id: "", name: q.name.trim(), day: q.day, km: num_(q.km), pace: Plan.duration(q.time, num_(q.km)) / num_(q.km) || 0 } : null;
  }
  function made() {
    const d = all(), now = today(), ran = d ? !!d.done[now] || d.extra.some(r => r.day === now) : Store.runs().some(r => r.day === now);
    // What you ran under the plan before stays where it was, with its notes
    return Make.plan({ goal: goalOf(), level: q.level, km: num_(q.long), min: num_(q.mins), days: q.days, now, old: d?.plan, past: ranUnder(d), ran });
  }
  function newPlan(id) {
    if (!q || q.id !== (id || "")) q = fresh_(id);
    const now = today(), top = `<header class="top">${q.step > (q.id ? 1 : 0) ? `<button class="s-back" data-step-back>‹ back</button>` : `<a href="#${Store.plan() ? q.id ? "event-" + esc(q.id) : "plans" : "home"}">‹ ${Store.plan() ? q.id ? "event" : "my plans" : "home"}</a>`}</header>`;
    const opt = (key, v, t, sub) => `<button class="opt" data-set="${key}" data-v="${v}" aria-pressed="${q[key] === v}"><b>${t}</b><small>${sub}</small></button>`, f = (k, l, extra = "") => `<label><input id="nw-${k}" data-q="${k}" autocomplete="off" value="${esc(q[k])}" ${extra}>${l}</label>`, go = t => `<p class="message" role="status"></p><button class="do k-easy" data-next><span>${t}</span></button>`;
    if (q.step === 0) {
      const l = Store.events().filter(e => e.day > now && e.id !== Store.raceId());
      app.innerHTML = `${top}<h1 class="big">what are you running for?</h1><div class="opts k-easy">${opt("kind", "keep", "to keep running", "no date, a little more over time")}${opt("kind", "event", "an event", "a race, or a day you picked")}${q.kind === "event" ? `${l.length ? `<div class="chips">${l.map(e => `<button data-set="event" data-v="${esc(e.id)}" aria-pressed="${q.event === e.id}">${esc(e.name)}</button>`).join("")}<button data-set="event" data-v="" aria-pressed="${!q.event}">another</button></div>` : ""}${q.event ? "" : `<div class="three duo">${f("name", "name", 'maxlength="60"')}${f("day", "date", `type="date" min="${plus(now, 1)}"`)}${f("km", "km", 'inputmode="decimal"')}${f("time", "target time, if any", 'data-clock inputmode="numeric" placeholder="1:50"')}</div>`}` : ""}${opt("kind", "distance", "a distance", "my first 5 km, or a longer one")}${q.kind === "distance" ? `<div class="three duo">${f("far", "km", 'inputmode="decimal"')}</div>` : ""}</div>${go("next")}`;
    } else if (q.step === 1) {
      app.innerHTML = `${top}<h1 class="big">how much do you run now?</h1><div class="opts k-easy">${opt("level", "none", "not yet", "starts with running and walking")}${opt("level", "some", "now and then", "starts short and easy")}${opt("level", "weekly", "every week", "starts from what you do")}</div>${q.level && q.level !== "none" ? `<div class="three duo k-easy">${f("long", "km, longest lately", 'inputmode="decimal"')}${f("mins", "minutes, about", 'inputmode="numeric"')}</div>` : ""}${go("next")}`;
    } else {
      const m = q.days.length ? made() : null, b = Store.plan(), g = goalOf();
      app.innerHTML = `${top}<h1 class="big">which days?</h1><div class="grid seven">${[...DAYS].map((c, i) => `<button class="col" data-wday="${i}" aria-pressed="${q.days.includes(i)}" aria-label="${say(plus("2024-01-01", i), { weekday: "long" })}">${c}</button>`).join("")}</div>
        <p class="sub count">${m ? plainly(q.days.length, q.level !== "weekly") : "Tap the days that fit your week."}</p>${m && !m.error ? `<p class="says">${m.weeks === 1 ? "One week" : m.weeks + " weeks"}, until ${dm(m.end)}.</p><p>${m.short ? `That's short for ${g.km} km. The longest run before it is ${m.longest} km, so plan to walk parts of it, or pick a later one.` : g.kind === "event" ? `The longest run before it is ${m.longest} km.` : g.kind === "distance" ? `You get to ${m.longest} km a little at a time. A missed week just comes back.` : `Your longest run goes from ${q.level === "none" ? 2 : m.plan.normal[0][3]} to ${m.longest} km, a little at a time.`}</p>` : m ? `<p class="says">${m.error}</p>` : ""}
        ${b && m && !m.error ? `<p class="sub">It takes the place of ${b.race ? `your plan for ${esc(b.race.name)}` : "the plan you have now"}. You can bring that one back later.</p>` : ""}${m && !m.error ? go("make my plan") : ""}`;
    }
  }
  function nextStep() {
    const oops = t => { $(".message").textContent = t; };
    if (q.step === 0) { const g = goalOf(); if (!q.kind) return oops("Pick one."); if (!g) return oops(q.kind === "event" ? "It needs a name, a day after today and a distance." : "Write a distance from 1 to 100 km."); }
    if (q.step === 1) { if (!q.level) return oops("Pick one."); if (q.level !== "none") { const km = num_(q.long), min = num_(q.mins); if (!(km > 0 && min > 0)) return oops("About is fine: how far, and how long did it take?"); if (min * 60 / km < 150 || min * 60 / km > 1200) return oops("Those two don't fit together. Check the km and the minutes."); } }
    if (q.step < 2) { q.step++; newPlan(q.id); return scrollTo(0, 0); }
    const g = goalOf(); let id = g.id, m = made();
    if (m.error) return;
    if (g.kind === "event") { id ||= "e" + Date.now(); Store.event(id, { ...(g.id ? {} : { name: g.name, day: g.day, km: g.km, pace: g.pace, link: "", details: "" }), status: "in" }); m.plan.race.event = id; }
    Store.setPlan(m.plan, kept(all())); q = null; location.hash = "#home";
  }

  // ---- Settings ----
  const BACK = `<header class="top"><a href="#settings">‹ settings</a></header>`, row = (href, label, note = "") => `<a class="s-row" href="${href}"><span>${label}</span><span class="s-note">${note} &nbsp;→</span></a>`;
  function settings() {
    const plan = Store.plan();
    app.innerHTML = `<div class="settings"><header class="top"></header><h1 class="heading">settings</h1>
      ${VarvTheme.available ? `<div class="s-group">${row("#customize", "customize", Looks.name(VarvTheme))}</div>` : ""}
      <div class="s-group">${row("#sync", "github sync", Store.hasToken() ? "connected" : "not connected")}${row("/", "launchpad", "your other apps")}</div>
      ${plan ? row("#plan", "plan", "your days and runs") : ""}
      ${plan ? row("#shoes", "shoes", esc(Store.shoes()[Plan.shoeOf({ day: today() }, null, Store.shoes())]?.name || "none yet")) : ""}
      <div class="s-group">${row("#versions", `varv ${VERSION}`, "release notes")}${row("#sources", "sources")}</div></div>`;
  }
  function shoes() {
    const d = all();
    if (!d) return start();
    const list = Object.entries(d.shoes), on = Plan.shoeOf({ day: d.now }, null, d.shoes), pair = ([id, x]) => { const km = d.shoeKm[id]; return `<div class="pair${x.gone ? " gone" : ""}"><p><b>${esc(x.name)}</b><em>${Math.round(km)} km</em></p>${x.model ? `<small>${esc(x.model)}</small>` : ""}${x.gone ? "" : `<i style="--f:${Math.min(100, km / x.limit * 100)}%"${km > x.limit ? ' class="old"' : ""}></i><p class="act"><span>${km > x.limit ? "time for a new pair" : `about ${Math.round((x.limit - km) / 10) * 10} km left`}</span>${id === on ? "<span>on your feet</span>" : `<button data-wear="${esc(id)}">wear these</button>`}<button data-retire="${esc(id)}">retire</button></p>`}</div>`; };
    app.innerHTML = `${BACK}<h1 class="heading">shoes</h1><p class="body">New runs go on the pair on your feet. Change it for a single run on that run's page.</p>${list.filter(([, x]) => !x.gone).sort(([a], [b]) => a === on ? -1 : b === on ? 1 : d.shoeKm[b] - d.shoeKm[a]).map(pair).join("")}
      <h3>a new pair</h3><form id="new-shoe"><input id="shoe-name" maxlength="40" autocomplete="off" placeholder="name" aria-label="name"><input id="shoe-km" inputmode="decimal" autocomplete="off" placeholder="km so far" aria-label="km so far"><button>add</button></form>
      <p class="src">Shoes last about 500 to 800 km, so Varv counts to 700. A rule of thumb: go by how they feel.</p>${list.some(([, x]) => x.gone) ? `<h3>retired</h3>${list.filter(([, x]) => x.gone).map(pair).join("")}` : ""}`;
  }
  function customize() { if (!VarvTheme.available) return settings(); app.innerHTML = `<div class="settings">${BACK}<h1 class="heading">customize</h1><div id="looks"></div></div>`; Looks.show($("#looks"), VarvTheme); }
  function sources() {
    app.innerHTML = `<div class="settings">${BACK}<h1 class="heading">sources</h1>
      <p class="s-print">Much of the training advice follows <a href="https://fellrnr.com/wiki/Main_Page" target="_blank" rel="noopener">Fellrnr</a>, in Varv's own words. The page says where each part comes from, and what is only a rule of thumb.</p>
      <p class="s-print">The advice on steps follows <a href="https://pubmed.ncbi.nlm.nih.gov/20581720/" target="_blank" rel="noopener">Heiderscheit and others</a>. None of this is medical advice.</p>
      <p class="s-print">Runs are typed in, or come from Garmin with the sleep and the weight, for personal use, through a job in your own private repo. The coach is Claude, asked by the same job. It gets your Garmin runs, sleep, plan and what you tell it, and nothing from Strava. It never gets your weight. Its advice is judgment, not medicine. Varv isn't connected with Garmin or Strava.</p>
      <p class="s-print">The <a href="https://github.com/ivaturi/varv" target="_blank" rel="noopener">code</a> is MIT licensed. The typefaces are <a href="/fonts/Lora-OFL.txt">Lora</a>, <a href="/fonts/SpaceGrotesk-OFL.txt">Space Grotesk</a> and <a href="fonts/Inter-OFL.txt">Inter</a> (SIL Open Font License).</p>
      <p class="s-print">The quotes are out of copyright in the US, except short lines by J.R.R. Tolkien (© The Tolkien Estate), Arthur C. Clarke, Ursula K. Le Guin, C.S. Lewis, Terry Pratchett, Douglas Adams and Eric Thomas, which the MIT license doesn't cover.</p>
      <p class="s-print">Nothing you do here is counted, or sent anywhere except to your own GitHub.</p></div>`;
  }
  function syncScreen(message = "", asks) {
    const on = Store.hasToken(), last = Store.lastSync();
    app.innerHTML = `${BACK}<form id="connect"><h1 class="heading">github sync</h1><div class="body">${on ? `<p>Your plan, runs, sleep, ticks and the coach's notes are in <a href="https://github.com/${esc(Store.repo())}" target="_blank" rel="noopener">${esc(Store.repo().split("/")[1])}</a>, your private repo. Varv syncs when you open it and when you tick a run.</p><p>${last ? `Last synced ${new Date(last).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}.` : "Not synced yet."}</p>${asks ? "" : "<p>Disconnecting clears your runs from this device. They stay in your repo.</p>"}`
      : `<ol class="how"><li><a href="https://github.com/new?name=varv-log&visibility=private" target="_blank" rel="noopener">Create an empty private repo</a>. Skip this if you have one.</li><li><a href="https://github.com/settings/personal-access-tokens/new?name=varv&contents=write" target="_blank" rel="noopener">Create a token</a> for only that repo: under “Repository access” pick “Only select repositories”, then the repo.</li><li>Under “Permissions”, give it Contents: read and write. If a Garmin job runs there, Actions too.</li><li>Copy it and paste it here, once on each device.</li></ol><input id="token" name="password" type="password" autocomplete="current-password" autocapitalize="off" spellcheck="false" placeholder="github_pat_…" aria-label="GitHub token">${Store.left() && !asks ? `<p class="edit">Runs from your last connection are still on this device.</p>` : ""}`}
      <p class="message" role="status">${esc(message)}</p></div><div class="row">${on ? `<button type="button" id="off" class="quiet">disconnect from github sync</button><button type="button" id="now" class="main">sync now</button>` : `${Store.left() ? `<button type="button" id="off" class="quiet">clear this device</button>` : "<span></span>"}<button class="main">connect &nbsp;→</button>`}</div></form>`;
    const why = e => e.status === 0 ? "Couldn't reach GitHub. Check that you're online and try again." : e.status === 401 ? "GitHub didn't accept that token. Check that you copied all of it." : e.status === 403 || e.status === 404 ? "That token doesn't open a private repo. It needs one, with Contents: read and write." : "GitHub had a problem. Try again in a while.";
    const busy = t => { app.querySelectorAll(".row button").forEach(b => b.disabled = true); $(".message").textContent = t; }, stay = t => { if (location.hash === "#sync") syncScreen(t); };
    $("#connect").onsubmit = e => { e.preventDefault(); if (on) return; const token = $("#token").value.trim(); if (!token) return $("#token").focus(); busy("Connecting…"); Store.connect(token).then(() => { if (location.hash === "#sync") location.hash = "#home"; }, e => { if (e.status !== 300) return stay(why(e)); if (location.hash !== "#sync") return; stay(""); $("#token").value = token; $(".message").innerHTML = `It opens several. Which one is for Varv?<span class="chips k-easy">${e.repos.slice(0, 12).map(r => `<button type="button" data-repo="${esc(r)}">${esc(r)}</button>`).join("")}</span>`; app.querySelectorAll("[data-repo]").forEach(b => b.onclick = () => { busy("Connecting…"); Store.connect(token, b.dataset.repo).then(() => { location.hash = "#home"; }, e => stay(why(e))); }); }); };
    if (on) { $("#now").onclick = () => { busy("Syncing…"); Store.sync().then(() => stay("Synced."), e => stay(why(e))); }; }
    // Clears the device. What GitHub doesn't have yet is saved first, and if that fails you choose.
    const gone = () => { forget(); if (location.hash === "#sync") syncScreen(on ? "Disconnected. Your runs are no longer on this device. They're still in your repo." : "Cleared. Your runs are no longer on this device."); else route(true); };
    const off = () => { busy(on && Store.unsaved() ? "Saving your last changes…" : ""); Store.disconnect().then(gone, e => {
      if (location.hash !== "#sync") return;
      syncScreen(e.unsaved === "aside" ? "Changes for another repo you used here never reached GitHub. Clearing this device now deletes them for good." : `${e.status === 0 ? "Couldn't reach GitHub, so your" : e.status === 401 ? "GitHub no longer accepts your token, so your" : "Your"} last changes aren't ${e.status === 0 || e.status === 401 ? "saved there" : "on GitHub yet"}. ${on ? "Disconnecting" : "Clearing this device"} now deletes them for good.`, true);
      $(".row").innerHTML = `<button type="button" id="anyway" class="quiet">${on ? "disconnect anyway" : "clear anyway"}</button><button type="button" id="keep" class="main">${on ? "stay connected" : "keep them"}</button>`;
      $("#anyway").onclick = () => Store.disconnect(true).then(gone); $("#keep").onclick = () => syncScreen(); }); };
    if ($("#off")) $("#off").onclick = off;
  }
  // The versions are read straight from CHANGELOG.md, so the history is written once.
  function versions() {
    const head = `${BACK}<h1 class="heading">versions</h1>`;
    app.innerHTML = head;
    fetch(`CHANGELOG.md?v=${VERSION}`).then(r => r.ok ? r.text() : Promise.reject()).then(md => head + md.split(/^## /m).slice(1).map(part => {
      const [, n, title, date] = part.match(/^(\S+) · (.+?)(?: \((\d{4}-\d\d-\d\d)\))?\s*\n/) || [], news = (part.split(/^\*\*.+\*\*\s*$/m)[1] || "").split("\n").filter(l => l.startsWith("- ")).map(l => l.slice(2));
      return `<section class="version"><h2><span>${esc(n)}</span><span>${esc(title)}</span><span class="v-date">${date ? dm(date) : ""}</span></h2><ul>${news.map(l => `<li>${esc(l)}</li>`).join("")}</ul></section>`;
    }).join(""), () => head + `<p class="body">Couldn't load it. Check that you're online and try again.</p>`).then(html => { if (location.hash === "#versions") app.innerHTML = html; });
  }

  function route(keep) {
    const jotting = $("#kind-note"); if (jotting) jot(jotting); // also when you swipe back in the middle of a note
    keepTurned();
    known = null;
    if (keep !== true && !location.hash.startsWith("#wrapped-")) wrap.key = "";
    if (keep !== true && !/^#new/.test(location.hash)) q = null;
    if (keep !== true) { part = ""; if (location.hash !== "#kind-new") draft = null; trouble = ""; revising = false; panel = null; editing = weighing = null; sure = ""; }
    const hash = decodeURIComponent(location.hash.slice(1)) || "home", [, kind, id] = hash.match(/^(run|log|kind|week|month|year|wrapped|event|new|add|graphs|yours|coach|why|how|plan|look)-(.+)$/) || [], y = scrollY;
    if (hash === "plan" && from === "plan" && /^run-/.test(last) && last.slice(4) >= today() && keep !== true) opening = last.slice(4);   // back from a run of the week, with its day still open
    const cameFrom = from;
    if (hash === "home" || hash === "plan" || hash === "timeline" || hash === "stats" || kind === "month" || kind === "look") from = hash;
    if (kind === "look" && !/^(run|log|graphs|yours|coach|why)-/.test(last) && keep !== true) { seenWeek = ""; delete spots[hash]; }
    // A run opens at its top, but coming back from a page of its own you are where you left
    if (/^(run|log)$/.test(kind) && !/^(graphs|yours|coach|why)-/.test(last) && keep !== true) delete spots[hash];
    // The timeline opens at today, but coming back from a run or an event you are where you left
    if (hash === "timeline" && !/^(run|log|event)-/.test(last) && keep !== true) delete spots[hash];
    if (keep !== true) yearOn.key = "";   // a year always opens on its totals
    // The plan opens at the next run from anywhere, but coming back from a page that you opened there it has the week you had open. cameFrom: the main page before this one.
    if (hash === "plan" && !/^plan-/.test(last) && !(cameFrom === "plan" && /^(run|log|event)-|^plans$/.test(last)) && keep !== true) { delete spots[hash]; openWeek = ""; planFrom = "home"; }
    if (hash === "plan" && opening) { editing = opening; opening = null; sizing = 0; delete spots[hash]; }
    if (hash === "guide" && !last.startsWith("kind-") && keep !== true) kinds_ = "runs";
    last = hash;
    app.className = "";
    if (kind) ({ run: runScreen, log: logScreen, kind: kindScreen, week: weekScreen, month: monthScreen, year: yearScreen, wrapped, event: eventScreen, new: newPlan, add: addScreen, graphs: movedScreen, yours: yoursScreen, coach: coachScreen, why: whyScreen, how: id => kindScreen(id, true), look: lookScreen, plan: id => { const day = id.replace("run-", ""), one = day !== id; [opening, planFrom] = one ? [day, "timeline"] : [null, "home"]; openWeek = /^\d{4}-\d\d-\d\d$/.test(day) ? mondayOf(day) : ""; location.replace("#plan"); } })[kind](id); else ({ timeline, stats, guide: guidePage, lookup: guidePage, trends, shoes, events: () => location.replace("#timeline"), new: () => newPlan(), plan: planScreen, plans: plansScreen, settings, customize, sync: () => syncScreen(), versions, sources }[hash] || home)();
    for (const f of [$("#tell"), $("#kind-note")]) if (f) grow(f);
    spin();
    if (keep === true) scrollTo(0, y); else scrollTo(0, spots[hash] ?? (hash === "timeline" ? todayAt() : 0));
    if (hash === "plan" && editing && keep !== true) reach();
    sayYear();
    // A screen in the run's color takes the bar around the page with it
    document.querySelector("meta[name=theme-color]").content = getComputedStyle(document.documentElement).getPropertyValue("--paper").trim();
  }
  // After "done": GitHub's job asks Garmin, which takes a minute or two.
  let round = 0;
  async function look(day) {
    if (!Store.watch()) return;
    const mine = ++round;   // a later tap takes over from an earlier one
    if (!Store.hasToken() || !await Store.fetchRun()) return;
    looking = all()?.done[day]?.run ? "your coach is reading it…" : "looking for your run on garmin…"; quietly();
    const before = Store.coach().runs[all()?.done[day]?.run?.id]?.at;
    for (const wait of [50, 30, 45, 60, 90]) { await new Promise(r => setTimeout(r, wait * 1000)); await Store.sync().catch(() => {}); if (mine !== round) return; const run = all()?.done[day]?.run, at = Store.coach().runs[run?.id]?.at; if (run) looking = "your coach is reading it…"; if (run && at !== before) break; quietly(); }
    looking = ""; quietly();
  }
  // After disconnecting: nothing of the last runs stays in the open page either
  const forget = () => { round++; looking = ""; from = "home"; spots = {}; range = rangeOf(); openWeek = seenWeek = ""; against = false; [yearBy, yearOf] = ["months", "distance"]; };
  // Redraws without a word, but not a screen you may be typing or reading in.
  const quietly = () => { if (!$(".wheels.open") && !Wheels.busy() && !/^(tell|shoe-|tread-|ev-|kg-|kind-)/.test(document.activeElement?.id || "") && /^(home|plan|plans|timeline|stats|trends|shoes|(run|month|year)-.+)?$/.test(location.hash.slice(1))) route(true); };

  addEventListener("scroll", () => { if (/^#(timeline|plan$|month-|run-|log-)/.test(location.hash)) spots[decodeURIComponent(location.hash.slice(1))] = scrollY; sayYear(); }, { passive: true });
  addEventListener("input", e => { const v = parseFloat(e.target.value.replace(",", ".")); if (e.target.id === "km") { km = v || 0; $("#mi").value = v >= 0 ? +(v / 1.609344).toFixed(2) : ""; } if (e.target.id === "mi") { km = +((v || 0) * 1.609344).toFixed(2); $("#km").value = v >= 0 ? km : ""; } });
  app.addEventListener("click", e => {
    if (e.target.closest("[data-shut]")) { editing = weighing = null; return route(true); }
    if (e.target.closest(".wrap")) { const go = e.clientX < innerWidth / 3 ? -1 : 1; wrap.i += go; return wrapped(wrap.key); }
    const b = e.target.closest("button"), s = b?.dataset;
    if (!s) return;
    if (s.done) { b.disabled = true; b.classList.add("on"); if (!b.matches(".tick")) b.firstElementChild.textContent = "✓"; setTimeout(() => { Store.tick(s.done, true); if (location.hash.startsWith("#run-") && s.done === today()) location.hash = "#home"; else route(true); if (s.done >= plus(today(), -1)) look(s.done); }, 800); }
    else if (s.undo) { Store.tick(s.undo, false); route(true); }
    else if (s.feel) { Store.feel(s.day, Number(s.feel)).then(() => lately(s.day) && look(s.day)); route(true); }
    else if (s.onward) { onward(s.onward); route(true); }
    else if (s.edit) { editing = editing === s.edit ? null : s.edit; sizing = 0; drawWeek(); refocus(`[data-edit="${s.edit}"]`); reach(true); }
    else if (s.turn) { toWeek(weeks_.i + Number(s.turn)); refocus(`[data-turn="${s.turn}"]`); }
    else if (s.kind) { setKind(editing, s.kind); route(true); refocus(`[data-kind=${s.kind}]`); reach(true); }
    else if ("keepKind" in s) { const f = $("#kind-name"); if (!rename(f)) return f.focus(); const { name, base, parts, pace } = draft, km = sized(sample("new"), thePlan()).km, note = $("#kind-note").value.trim(); Store.setKind("o" + Date.now().toString(36), { name, base, parts, ...(parts?.n && { km }), ...(pace && { pace }), ...(note && { note }) }); draft = null; location.hash = "#guide"; }
    else if (s.deleteKind) { Store.setKind(s.deleteKind, { gone: true }); location.hash = "#guide"; }
    else if (s.revive) { Store.setKind(s.revive, { gone: undefined }); route(true); }
    else if (s.as) { const t = Store.done()[s.day]?.kind, x = planned(all(), s.day), had = x?.was || x; Store.as(s.day, s.as === t || s.as === (had?.as || had?.kind) ? undefined : s.as); route(true); refocus(`[data-as="${s.as}"]`); }
    else if (s.part) { part = part === s.part ? "" : s.part; route(true); refocus(`[data-part=${s.part}]`); }
    else if (s.unit || s.piece || s.way || s.effort || "ownBack" in s) {
      const of = b.closest("[data-of]").dataset.of, t = runOf(of), { d, day, x, plan, guide } = t;
      if ("ownBack" in s) { part = ""; if (!day) Store.setKind(of, { parts: undefined, pace: undefined, km: undefined }); else { const was = shape(d).under.find(u => u.day === of), { parts, pace, reps, told, ...rest } = x, k = theKinds()[x.as || x.kind]; Store.setRun(of, !x.as && was?.kind === x.kind ? null : sized({ ...rest, ...(x.as && k && { kind: k.base }), ...(inBlocks(x.kind) && { reps: SAMPLE[x.kind].reps }), parts: k?.parts, pace: k?.pace }, plan), true); } route(true); return; }
      if (day && part === "size") { if ((s.unit === "s") !== !!x.min) otherSize(x, d); }
      else keepTold(t, retell(x, guide, { unit: s.unit, piece: s.piece, way: s.way, effort: s.effort }));
      route(true); refocus(s.way ? `[data-way=${s.way}]` : s.effort ? `[data-effort=${s.effort}]` : s.piece ? `[data-part=${part}]` : `[data-unit=${s.unit}]`);
    }
    else if (s.less || s.more || s.size) {
      const key = ["less", "more", "size"].find(k => s[k]), d = all(), x = d.days.find(x => x.day === s[key]);
      if (x) ({ less: () => resize(x, d, -1), more: () => resize(x, d, 1), size: () => otherSize(x, d) })[key]();
      route(true); refocus(`[data-${key}]`);
    }
    else if (s.backTo) { Store.setRun(s.backTo, null); route(true); }
    else if ("aim" in s) { Store.aim(s.aim); revising = false; route(true); }
    else if ("putAway" in s) { emptyPlan(); route(true); scrollTo(0, 0); }
    else if ("empty" in s) { emptyPlan(); openWeek = ""; location.hash = "#plan"; }
    else if (s.bring) { Store.bringBack(s.bring, kept(all())); openWeek = ""; location.hash = "#plan"; }
    else if (s.dropPlan) { if (sure === s.dropPlan) { Store.dropPlan(sure); sure = ""; } else sure = s.dropPlan; route(true); }
    else if (s.inplan) { const e = Store.events().find(x => x.id === s.inplan); Store.setRun(e.day, { kind: "long", km: e.km, ...(e.pace && { pace: Math.round(e.pace) }) }); route(true); }
    else if (s.set) { q[s.set] = s.v; newPlan(q.id); }
    else if (s.wday) { const i = Number(s.wday); q.days = q.days.includes(i) ? q.days.filter(x => x !== i) : [...q.days, i]; newPlan(q.id); }
    else if ("stepBack" in s) { q.step--; newPlan(q.id); }
    else if ("next" in s) nextStep();
    else if (s.hard) { const f = $("#add-form"), same = f.dataset.feel === s.hard; f.dataset.feel = same ? "" : s.hard; app.querySelectorAll("[data-hard]").forEach(x => x.setAttribute("aria-pressed", !same && x === b)); }
    else if (s.unlog) { Store.logged(s.unlog, { gone: true }); location.hash = "#timeline"; }
    else if ("revise" in s) { revising = !revising; panel = null; route(true); scrollTo(0, 0); $(".pencil").focus({ preventScroll: true }); }
    else if (s.panel) { panel = b.getAttribute("aria-expanded") === "true" ? "" : s.panel; route(true); $(`[data-panel="${s.panel}"]`)?.focus({ preventScroll: true }); }
    else if (s.status) { Store.event(s.event, { status: s.status }); route(true); }
    else if (s.evrun) { Store.event(s.event, { run: s.evrun }); route(true); }
    else if (s.ranit) { const r = Store.runs().find(x => x.id === s.ranit); if (r?.hills) { trouble = ""; panel = null; Store.event(s.event, { course: r.hills }); route(true); } }
    else if (s.nocourse) { Store.event(s.nocourse, { course: null }); revising = false; route(true); }
    else if (s.drop) { if (b.dataset.sure) { Store.event(s.drop, { gone: true }); location.hash = "#timeline"; } else { b.dataset.sure = "1"; b.textContent = "tap again to remove it"; } }
    else if (s.pick) { Store.pick(s.day, s.pick).then(() => lately(s.day) && look(s.day)); route(true); }
    else if (s.shoe) { Store.wore(s.day, s.shoe); route(true); }
    else if (s.wear) { Store.shoe(s.wear, { since: today(), gone: false }); route(true); }
    else if (s.retire) { Store.shoe(s.retire, { gone: true, since: "" }); route(true); }
    else if (s.slept) { Store.slept(s.day, Number(s.slept)); route(true); }
    else if ("weigh" in s) { weighing = weighAt(s.weigh || today()); route(true); if (!weighing.kg) $("#kg-now").focus({ preventScroll: true }); }
    else if (s.kg) { const v = num($("#kg-now").value); if (!(v > 0)) return $("#kg-now").focus(); $("#kg-now").value = weighing.kg = (Math.round(v * 10 + Number(s.kg) * 10) / 10).toFixed(1); $(".warn").textContent = ""; }
    else if (s.unweigh) { Store.weigh(s.unweigh, null); weighing = null; route(true); }
    else if ("against" in s) { against = !against; try { localStorage.setItem(AGAINST, against ? "on" : "off"); } catch (e) {} $("[data-against]").setAttribute("aria-pressed", against); Ran.against(against); }
    else if (s.by) { if (/distance|time/.test(s.by)) yearOf = s.by; else yearBy = s.by; try { localStorage.setItem(YEAR, `${yearBy} ${yearOf}`); } catch (e) {} route(true); $(`[data-by=${s.by}]`).focus({ preventScroll: true }); }
    else if (s.step) { wrap.i += Number(s.step); wrapped(wrap.key); app.querySelector(`[data-step="${s.step}"]:not(:disabled), .wrap-nav a`)?.focus({ preventScroll: true }); }
    else if (s.view) { kinds_ = s.view; guidePage(); $(`[data-view=${kinds_}]`).focus({ preventScroll: true }); }
  });
  const refocus = q => $(q)?.focus({ preventScroll: true });
  const num = v => parseFloat(String(v).replace(",", "."));
  // A pace or a time is typed as digits, 630, and the colon comes by itself: 6:30. It runs before the fields that follow each other.
  const colon = (v, done) => { const n = v.replace(/\D/g, "").slice(0, 6); return n.length > 4 ? `${n.slice(0, -4)}:${n.slice(-4, -2)}:${n.slice(-2)}` : n.length > 2 ? `${n.slice(0, -2)}:${n.slice(-2)}` : done && +n > 0 ? n + ":00" : n; };
  addEventListener("input", e => {
    const f = e.target;
    if (!f.matches?.("[data-clock]")) return;
    const after = f.value.slice(f.selectionEnd).replace(/\D/g, "").length, v = colon(f.value);
    if (v === f.value) return;
    let i = v.length; for (let n = after; n > 0 && i > 0;) if (/\d/.test(v[--i])) n--;
    f.value = v; f.setSelectionRange(i, i);
  }, true);
  addEventListener("focusout", e => { const f = e.target; if (f.matches?.("[data-clock]") && /^\d{1,2}$/.test(f.value)) { f.value = colon(f.value, true); f.dispatchEvent(new Event("input", { bubbles: true })); } });
  addEventListener("input", e => { const k = e.target.dataset?.q; if (k && q) { q[k] = e.target.value; $(".message").textContent = ""; } });
  // The file is read here on the phone. Only the hills in it are kept.
  addEventListener("change", async e => {
    const id = e.target.dataset?.course, file = id && e.target.files[0], here = location.hash;
    if (!file) return;
    try { if (file.size > 3e7) throw new Error("That file is too big to be a course."); const c = Hills.gpx(await file.text()); trouble = ""; panel = null; Store.event(id, { course: c }); }
    catch (x) { trouble = /^(That|There)/.test(x.message) ? x.message : "That file couldn't be read."; }
    if (location.hash === here) route(true);
  });
  addEventListener("keydown", e => { if (e.key === "Escape" && (editing || weighing)) { editing = weighing = null; route(true); } });
  addEventListener("input", e => { if (e.target.id === "kind-name" && draft) draft.name = e.target.value; if (e.target.id === "kind-note") { if (draft) draft.note = e.target.value; grow(e.target); } });
  addEventListener("change", e => { if (e.target.id === "kind-name") { if (draft) draft.name = clean(e.target.value); else rename(e.target); } if (e.target.id === "kind-note") jot(e.target); });
  // Leaving the app in the middle of a note keeps it
  document.addEventListener("visibilitychange", () => { const f = $("#kind-note"); if (document.hidden && f) jot(f); if (document.hidden) keepTurned(); });
  addEventListener("keydown", e => { if (e.key === "Enter" && e.target.id === "kind-name") { const f = e.target; e.preventDefault(); if (rename(f)) { f.blur(); if (revising) { revising = false; route(true); } } } });
  addEventListener("input", e => { if (e.target.id === "kg-now" && weighing) { weighing.kg = e.target.value; $(".warn").textContent = ""; } });
  addEventListener("change", e => { if (e.target.id === "kg-day" && weighing) { const day = e.target.value; if (day && day <= today()) weighing = weighAt(day); e.target.blur(); route(true); } });
  // Pace and time follow each other
  addEventListener("input", e => {
    const km = num($("#ev-km")?.value), p = $("#ev-pace"), t = $("#ev-time"), m = p?.value.match(/^(\d+)[:.]([0-5]\d)$/);
    if (!(km > 0) || !/^ev-(pace|time|km)$/.test(e.target.id)) return;
    if (e.target === t) { const s = Plan.duration(t.value, km); if (s) p.value = pace(s / km); } else if (m) t.value = time((m[1] * 60 + Number(m[2])) * km);
  });
  addEventListener("input", e => { const v = num(e.target.value), s = Number(e.target.form?.dataset.s); if (e.target.id === "tread-km") $("#tread-kph").value = v > 0 ? (v / s * 3600).toFixed(1) : ""; if (e.target.id === "tread-kph") $("#tread-km").value = v > 0 ? +(v * s / 3600).toFixed(2) : ""; });
  const lately = key => /^\d{4}-/.test(key) && key >= plus(today(), -3);
  app.addEventListener("submit", e => {
    if (e.target.id === "tell-form") { e.preventDefault(); const { day } = e.target.dataset, text = $("#tell").value.trim(); $("#tell").blur(); $("#tell-form button").textContent = "saved"; Store.note(day, text).then(() => lately(day) && look(day)); }
    if (e.target.id === "tread") { e.preventDefault(); const km = num($("#tread-km").value); if (!(km > .2 && km < 100)) return $("#tread-km").focus(); const { id } = e.target.dataset; Store.distance(id, Math.round(km * 100) / 100).then(() => { const d = all(), key = d && d.key({ id }); if (key && lately(key)) look(key); }); document.activeElement?.blur(); route(true); }
    if (e.target.id === "add-form") {
      e.preventDefault();
      const f = e.target, km = num($("#add-km").value), s = Plan.duration($("#add-time").value.includes(":") ? $("#add-time").value : $("#add-time").value + ":00", km), day = $("#add-day").value, bad = t => { $("#add-form .message").textContent = t; };
      if (!(km > .2 && km < 150) || !(s > 60)) return bad("It needs km and time.");
      if (s / km < 150 || s / km > 1500) return bad("Those two don't fit together. Check the km and the time.");
      if (!day || day > today()) return bad("Pick a day up to today.");
      const id = f.dataset.id || "mine:" + Date.now(), feel = Number(f.dataset.feel) || 0;
      document.activeElement?.blur();
      Store.logged(id, { day, km: Math.round(km * 100) / 100, s: Math.round(s) });
      const d = all(), key = d.key({ id }); if (feel) Store.feel(key, feel);
      location.hash = day === today() ? "#home" : key === id ? "#log-" + id : "#run-" + key;
    }
    if (e.target.id === "kg-form") {
      e.preventDefault(); const kg = Math.round(num($("#kg-now").value) * 10) / 10;
      if (!(kg >= 20 && kg <= 300)) { $(".warn").textContent = "It needs a weight in kg."; return $("#kg-now").focus(); }
      document.activeElement?.blur(); Store.weigh(weighing.day, kg); weighing = null; route(true);
    }
    if (e.target.id === "event-form") {
      e.preventDefault();
      const id = e.target.dataset.id, v = q => $(q)?.value.trim() || "", link = v("#ev-link"), out = { link: link && !/^https?:\/\//i.test(link) ? "https://" + link : link, details: v("#ev-details") }, oops = t => { $("#event-form .message").textContent = t; };
      if (!$("#ev-name")) {
        const km = Number(v("#ev-km")), p = v("#ev-pace").match(/^(\d+)[:.]([0-5]\d)$/), t = Plan.duration(v("#ev-time"), km);
        if (v("#ev-pace") && !p) return oops("That pace doesn't add up. Seconds go up to 59.");
        const to = t && !(p && v("#ev-time") === time((p[1] * 60 + Number(p[2])) * km)) ? t / km : p ? p[1] * 60 + Number(p[2]) : 0, was = Store.events().find(x => x.id === id);
        // Untouched, the exact target stays: what's shown is rounded
        if (to && !(was && v("#ev-time") === target(was))) out.pace = to;
      }
      if ($("#ev-name")) {
        const km = num(v("#ev-km"));
        if (!v("#ev-name") || !v("#ev-day") || !(km > 0)) return oops("It needs a name, a date and a distance.");
        const p = v("#ev-pace").match(/^(\d+)[:.]([0-5]\d)$/);
        if (v("#ev-pace") && !p) return oops("That pace doesn't add up. Seconds go up to 59.");
        Object.assign(out, { name: v("#ev-name"), day: v("#ev-day"), km, pace: p ? p[1] * 60 + Number(p[2]) : 0 });
        const t = Plan.duration(v("#ev-time"), km); if (t && !(out.pace && v("#ev-time") === time(out.pace * km))) out.pace = t / km;   // a time shown for the pace you typed is rounded, so the pace counts
      }
      const to = id || "e" + Date.now(); if (!id) out.status = "interested";
      Store.event(to, out); document.activeElement?.blur(); if (id) { route(); scrollTo(0, 0); } else location.replace("#event-" + to);
    }
    if (e.target.id === "new-shoe") { e.preventDefault(); const name = $("#shoe-name").value.trim(), km = parseFloat($("#shoe-km").value.replace(",", ".")) || 0; if (!name) return $("#shoe-name").focus(); Store.shoe("s" + Date.now(), { name, base: Math.max(0, km), since: today(), limit: 700 }); route(true); }
  });
  addEventListener("input", e => { if (e.target.id === "tell") { const b = $("#tell-form button"); b.hidden = false; b.textContent = "save"; e.target.style.height = "auto"; e.target.style.height = e.target.scrollHeight + "px"; } });
  addEventListener("hashchange", () => route());
  route();
  const refresh = () => Store.hasToken() && Store.sync().then(quietly).catch(() => {});
  refresh();
  document.addEventListener("visibilitychange", () => { if (!document.hidden) { quietly(); refresh(); } });
})();
