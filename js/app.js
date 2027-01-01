// The screens: home (the goal and one run), the timeline (one line with every run), stats (a year in one graph, and its months), a run, the guide, and settings with its pages.
(() => {
  const VERSION = "0.23.0", app = document.getElementById("app"), $ = q => app.querySelector(q);
  const { at, iso, plus, pace, kph } = Plan, esc = t => String(t).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
  const figures = t => esc(t).replace(/\d[\d.:×]*/g, `<span class="num">$&</span>`); // the numbers in a title
  const say = (day, o) => at(day).toLocaleDateString("en-GB", o).toLowerCase(), wd = d => say(d, { weekday: "long" }), dm = d => say(d, { day: "numeric", month: "short" }), short = d => say(d, { weekday: "short" }) + " " + at(d).getDate(), month = d => say(d, { month: "long" });
  const clock = s => { s = Math.round(s); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), two = n => String(n).padStart(2, "0"); return h ? `${h}:${two(m)}:${two(s % 60)}` : `${m}:${two(s % 60)}`; };
  const today = () => iso(new Date()), slept = min => `${Math.floor(min / 60)}h ${String(min % 60).padStart(2, "0")}`;
  let from = "home", mill = false, secs = 0, kmh = 0, km = 10, spots = {}, looking = "", last = "", wrap = { key: "", i: 0 };

  // The plan, with paces from your own runs when it started from a guess
  const thePlan = () => { const t = Store.done(); return Plan.tune(Store.plan(), Store.runs(), r => (t[r.id] || t[r.day])?.feel || 0); };
  // Everything the screens need: the plan's days, each with the run that belongs to it, and the runs that belong to none.
  function all() {
    const plan = thePlan();
    if (!plan) return null;
    const now = today(), runs = Store.runs(), ticks = Store.done(), own = Store.own(), picks = Object.fromEntries(Object.entries(ticks).flatMap(([day, t]) => t.run ? [[day, t.run]] : []));
    // The plan moves with what's done, and what's done is matched to the plan: twice is enough to settle it, since the days stay the same.
    let days = Plan.days(plan, {}, plan.start, own), done = {};
    for (let i = 0; i < 2; i++) {
      const { by, used } = Plan.match(days, runs, picks);
      done = Object.fromEntries(days.flatMap(x => { const t = ticks[x.day], r = by[x.day]; return r ? [[x.day, { run: r, km: r.km, feel: t?.feel, note: t?.note }]] : t?.on ? [[x.day, { feel: t.feel, note: t.note }]] : []; }));
      days = Plan.days(plan, done, now, own);
      var extra = runs.filter(r => !used.has(r.id));
    }
    const slot = Object.fromEntries(Object.entries(done).flatMap(([day, g]) => g.run ? [[g.run.id, day]] : [])), key = run => slot[run.id] || run.id;
    return { plan, now, days, done, extra, ticks, key, shoes: Store.shoes(), shoeKm: Plan.shoeKm(runs, r => ticks[key(r)], Store.shoes()), sleep: Store.sleep(), coach: Store.coach(), guide: Guide(plan), own };
  }
  const hard = k => ["tempo", "intervals", "test", "race"].includes(k), tone = x => "k-" + (hard(x.kind) ? "hard" : x.kind === "long" ? "long" : "easy"), aim = (x, plan) => x.pace || plan.paces[x.kind] || (x.kind === "intervals" ? plan.paces.tempo - 20 : plan.paces.easy), at2 = s => `@ ${pace(s)} (${kph(s)} kph)`;
  // Until there are a few runs to go by, a pace would only be a guess, so it says how it should feel
  const how = (x, plan) => plan.guess && !x.pace ? hard(x.kind) ? x.kind === "race" ? "your own pace" : "hard, but steady" : "slow enough to talk" : at2(aim(x, plan));
  const nameOf = (x, plan) => x.kind === "race" ? plan.race.name : x.kind === "test" ? "10 km test" : x.reps ? `${x.reps[0]} × ${x.reps[1]} min ${x.kind}` : `${x.kind} ${x.km} km`;
  const line = (x, plan) => x.kind === "race" ? "Hold back for 5 km." : x.kind === "test" ? "As hard as you can hold evenly." : x.reps ? `${x.reps[0]} times ${x.reps[1]} minutes hard.` : x.walk ? `Jog ${x.walk[0]} min, walk ${x.walk[1]}, and repeat.` : x.week <= plan.walkWeeks && x.kind === "easy" ? plan.guess ? "Jog 5 min, walk 1, and repeat." : "Jog 5, walk 1. Slow enough to talk." : plan.guess ? "Walk whenever you want to. It still counts." : "Slow enough to talk.";
  // What the coach said to do on this run, after the one before
  const tip = (d, x) => esc(Object.values(d.coach.runs).filter(n => n.for === x.day && n.day < x.day).sort((a, b) => a.at < b.at ? 1 : -1)[0]?.cue || "");

  // ---- Plan: one line through time, like the events, with a row for each week. A tap opens a week: a date is a run or none, and a number is that run. ----
  let openWeek = "", editing = null;
  const weekday = day => (at(day).getDay() + 6) % 7, mondayOf = day => plus(day, -weekday(day)), DAYS = "mtwtfss";
  // What a week is made of. In the weeks that the plan can still shape, it spreads the runs over the days you pick. In any other week, before, after or the race's own, each day is on its own.
  function shape(d) {
    const { plan, now, days, done, own } = d, stop = plan.race?.day || days.filter(x => !x.after).at(-1).day, this_ = mondayOf(now), under = Plan.days(plan, done, now, { ...own, runs: {} });
    const inWeek = (l, m) => l.filter(x => x.day >= m && x.day <= plus(m, 6)), on = l => [...new Set(l.map(x => weekday(x.day)))].sort((a, z) => a - z);
    const shaped = m => m > this_ && m >= plan.start && m <= mondayOf(stop) && !(plan.race && m === mondayOf(stop));
    return { stop, this_, under, shaped, on: m => on(inWeek(days, m)), picked: m => own.weeks[m] && !own.weeks[m].none ? own.weeks[m].days : on(inWeek(under, m)) };
  }
  function planScreen() {
    const d = all();
    if (!d) return start();
    const { plan, now, days, done } = d, w = shape(d), { this_ } = w, runs = Store.runs(), evs = Store.events(), at_ = Object.fromEntries(days.map(x => [x.day, x])), b = Store.first();
    // From the plan's first week to your last event, and always some empty weeks after the plan
    const first = [mondayOf(days[0]?.day || now), this_].sort()[0], end = [plus(mondayOf(w.stop), 56), plus(this_, 56), mondayOf(evs.at(-1)?.day || now), mondayOf(days.at(-1)?.day || now)].sort().at(-1), mondays = [];
    for (let m = first; m <= end; m = plus(m, 7)) mondays.push(m);
    const info = day => {
      const x = at_[day], run = done[day]?.run, extra = !x && runs.find(r => r.day === day), ev = !x && !extra && day >= now && evs.find(e => e.day === day && e.status === "in"), ran = !!(done[day] || extra);
      return { x, ran, fixed: ran || !!ev || day < now || x?.kind === "race", cls: (ev ? "k-hard" : x || extra ? tone(x || {}) : "") + (ran ? " got" : x && day < now ? " gone" : ""), href: x ? "#run-" + day : extra ? "#log-" + extra.id : ev ? "#event-" + ev.id : "", text: x ? run ? +run.km.toFixed(1) : x.reps ? x.reps.join("×") : x.km : extra ? +extra.km.toFixed(1) : ev ? ev.km : "", what: x ? nameOf(x, plan) : extra ? "a run" : ev ? ev.name : "" };
    };
    const row = m => {
      const l = Array.from({ length: 7 }, (_, i) => ({ day: plus(m, i), ...info(plus(m, i)) })), past = m < this_, full = l.some(c => c.text), here = evs.filter(e => e.day >= m && e.day <= plus(m, 6)), open = openWeek === m;
      const is = past ? l.some(c => c.ran) ? "done" : "none" : here.length ? here.some(e => e.status === "in") ? "in" : "maybe" : m === this_ ? "dash" : full ? "full" : "none", names = here.length ? `<small>${here.map(e => `${esc(e.name)}, ${short(e.day)}`).join("<br>")}</small>` : "";
      const label = `<span>${m === this_ ? "now" : dm(m)}</span><i></i>`, said = `week ${Plan.week(m)}, from ${dm(m)}: ${l.filter(c => c.what).map(c => `${say(c.day, { weekday: "long" })} ${c.what}`).join(", ") || "nothing planned"}`;
      const cls = `${is}${past ? " past" : ""}${m === this_ ? " now" : ""}${open ? " open" : ""}`;
      if (past && !full) return `<li class="${cls}"><div class="line">${label}${names}</div></li>`;
      const head = `<button class="line" data-week="${m}" aria-expanded="${open}" aria-label="${esc(said)}">${label}${open ? `<em>week ${Plan.week(m)}</em>` : `<div class="seven">${l.map(c => `<b class="${c.cls}">${c.text}</b>`).join("")}</div>`}${names}</button>`;
      if (!open) return `<li class="${cls}">${head}</li>`;
      const shaped = w.shaped(m), on = w.on(m), later = shaped && on.length && mondays.some(k => k > m && w.shaped(k) && w.picked(k).join() !== on.join());
      return `<li class="${cls}">${head}<div class="inside"><div class="seven which">${l.map(c => c.fixed ? `<b${c.day === now ? ' class="today"' : ""}>${at(c.day).getDate()}</b>` : `<button data-on="${c.day}" aria-pressed="${!!c.x}" aria-label="${wd(c.day)} ${dm(c.day)}">${at(c.day).getDate()}</button>`).join("")}</div>
        <div class="seven">${l.map(c => !c.text ? "<b></b>" : c.fixed ? `<a class="${c.cls}" href="${esc(c.href)}" aria-label="${esc(`${wd(c.day)}, ${c.what}`)}">${c.text}</a>` : `<button class="${c.cls}${editing === c.day ? " sel" : ""}" data-edit="${c.day}" aria-label="${esc(`change ${wd(c.day)}, ${c.what}`)}">${c.text}</button>`).join("")}</div>
        ${shaped && on.length ? `<p class="sub">${counsel(on.length, d)}</p>` : ""}${later ? `<button class="quiet" data-onward="${m}">use these days from here on</button>` : ""}</div></li>`;
    };
    app.innerHTML = `<header class="top"><a href="#home">‹ home</a></header><div class="plan-head"><h1 class="heading">plan</h1><a href="#new">make a new plan</a></div>${!plan.race && plan.name ? `<p class="sub">${esc(plan.name)}</p>` : ""}${Store.made() && b ? `<button class="quiet" data-first>back to the plan for ${esc(b.race?.name || "before")}</button>` : ""}
      <div class="weeks-key seven" aria-hidden="true">${[...DAYS].map(c => `<b>${c}</b>`).join("")}</div>
      <ol class="weeks">${mondays.map((m, n) => `${n && mondays[n - 1].slice(0, 4) === m.slice(0, 4) ? "" : `<li class="year${m <= this_ ? " past" : ""}">${m.slice(0, 4)}</li>`}${row(m)}`).join("")}</ol>${editing && at_[editing]?.kind !== "race" ? sheet(editing, at_[editing], d) : foot("plan")}`;
  }
  // A tap on a date: a run there, or none
  function flip(day) {
    const d = all(), w = shape(d), m = mondayOf(day), i = weekday(day), x = d.days.find(x => x.day === day), mine = d.own.runs[day], under = w.under.some(x => x.day === day), l = w.picked(m);
    if (w.shaped(m)) {
      const next = x ? l.filter(k => k !== i) : [...new Set([...l, i])].sort((a, z) => a - z);
      // A day you put in by hand goes by itself, and the plan's last day becomes a rest day
      if (x && !l.includes(i)) return Store.setRun(day, null);
      return next.length ? Store.setWeeks({ [m]: next }, [day]) : Store.setRun(day, { rest: true });
    }
    if (x) return Store.setRun(day, under ? { rest: true } : null);
    if (under && mine?.rest) return Store.setRun(day, null);
    // As long as the easy run before it
    const before = d.days.filter(x => x.kind === "easy" && x.day < day).at(-1);
    return Store.setRun(day, { kind: "easy", km: before?.km || 4 });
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
  const KINDS = ["easy", "long", "tempo", "intervals", "rest"];
  let draft = null;
  function sheet(day, x, d) {
    if (draft?.day !== day) draft = { day, kind: x?.kind || "easy", km: x && !x.reps ? x.km : 4, reps: x?.reps || [4, 3], pace: x ? aim(x, d.plan) : d.plan.paces.easy, was: !!x };
    const k = draft, blocks = ["tempo", "intervals"].includes(k.kind), field = (id, v, l) => `<label><input id="${id}" ${id === "pl-pace" ? "data-clock " : ""}inputmode="${id === "pl-pace" ? "numeric" : "decimal"}" autocomplete="off" value="${v}">${l}</label>`, minutes = Math.round(k.km * k.pace / 60);
    const own = d.own.runs[day] && !d.own.runs[day].none && !x?.after;
    return `<div class="shade" data-shut></div><form id="plan-form" class="sheet ${k.kind === "rest" ? "k-easy" : tone(k)}" role="dialog" aria-label="${wd(day)} ${dm(day)}"><div class="sheet-top"><span>${wd(day)} ${dm(day)}</span>${own ? `<button type="button" data-back-to="${day}">as planned</button>` : ""}</div>
      <div class="kinds">${(k.kind === "test" ? ["test", ...KINDS] : KINDS).map(v => `<button type="button" data-kind="${v}" aria-pressed="${k.kind === v}">${v}</button>`).join("")}</div>
      ${k.kind === "rest" ? "" : `<div class="three">${blocks ? field("pl-n", k.reps[0], "times") + field("pl-m", k.reps[1], "minutes") : field("pl-km", k.km, "km")}${field("pl-pace", pace(k.pace), "per km")}${blocks ? "" : field("pl-min", minutes, "minutes")}</div>`}
      <p class="warn">${warn(k, d)}</p><button class="do"><span>done</span></button></form>`;
  }
  // One sentence when a change is a bigger step than it looks. It never stops you.
  function warn(k, d) {
    if (k.kind === "rest") return "";
    const runs = Store.runs(), best = Math.max(0, ...runs.filter(r => r.day > plus(d.now, -30)).map(r => r.km), ...d.days.filter(x => x.day >= d.now && x.day < k.day).map(x => x.km)), isHard = x => x && ["tempo", "intervals", "test", "long"].includes(x.kind), near = d.days.filter(x => x.day === plus(k.day, 1) || x.day === plus(k.day, -1));
    if (["tempo", "intervals"].includes(k.kind) && runs.filter(r => r.day > plus(k.day, -42)).length + d.days.filter(x => x.day >= d.now && x.day < k.day && x.day > plus(k.day, -42)).length < 12) return "Tendons come back slower than lungs. Give them a few more easy weeks first.";
    if (["easy", "long"].includes(k.kind) && best && k.km > best * 1.3 + .5) return `That's a big step up from ${+best.toFixed(1)} km. Halfway there is plenty.`;
    if (isHard(k) && near.some(isHard)) return "That's two demanding days in a row. Put an easy or empty day between them.";
    return "";
  }

  // ---- Events ----
  const time = s => { const m = Math.round(s / 60); return m >= 60 ? `${Math.floor(m / 60)}:${String(m % 60).padStart(2, "0")}` : clock(s); }, target = e => e.pace ? time(e.pace * e.km) : "";
  const until = day => { const n = Math.round((at(day) - at(today())) / 864e5); return n > 1 ? n + " days" : n === 1 ? "tomorrow" : n ? "" : "today"; };
  // Where to open the timeline and the plan: at the top when today is in sight, or else with today a third of the way down
  const todayAt = () => { const row = $(":is(.log, .weeks) .now") || $(".log .ran") || [...app.querySelectorAll(".weeks li:not(.year)")].find(r => !r.matches(".past")); const y = row ? row.getBoundingClientRect().top + scrollY : 0; return y > innerHeight * .6 ? y - innerHeight / 3 : 0; };
  const goals = e => `<div class="two"><label>target pace<input id="ev-pace" data-clock inputmode="numeric" autocomplete="off" placeholder="6:30" value="${e.pace ? pace(e.pace) : ""}"></label><label>or time<input id="ev-time" data-clock inputmode="numeric" autocomplete="off" placeholder="1:50" value="${target(e)}"></label></div>`;
  const form = (e, fixed) => `<form id="event-form" data-id="${esc(e.id || "")}">${fixed ? `<input id="ev-km" type="hidden" value="${e.km}">${goals(e)}` : `<label>name<input id="ev-name" maxlength="60" autocomplete="off" required value="${esc(e.name || "")}"></label><div class="two"><label>date<input id="ev-day" type="date" required value="${esc(e.day || "")}"></label><label>km<input id="ev-km" inputmode="decimal" autocomplete="off" required value="${e.km || ""}"></label></div>
      ${goals(e)}`}
      <label>link<input id="ev-link" inputmode="url" autocapitalize="off" autocomplete="off" placeholder="the event's page" value="${esc(e.link || "")}"></label><label>sign-up details<textarea id="ev-details" rows="2" maxlength="3000" placeholder="start number, start group, where to pick it up…">${esc(e.details || "")}</textarea></label><p class="message" role="status"></p><button class="do k-easy"><span>save</span></button></form>`;
  // What you can do with an event, one under another: a drawing and a word or two each
  const DRAWN = { timeline: '<path d="M6.5 3.5v2M6.5 10v4M6.5 18.5v2M12 7.75h8M12 16.25h8"/><circle cx="6.5" cy="7.75" r="2.25"/><circle cx="6.5" cy="16.25" r="2.25"/>', stats: '<path d="M5.5 20v-6.5M12 20V4.5M18.5 20V10"/>', trends: '<path d="M3.5 17l5.5-5.5 4 3L20.5 7M15.5 6.5h5v5"/>', guide: '<path d="M12 6.5C9.8 5 7 4.5 3.5 4.8v13.4c3.5-.3 6.3.2 8.5 1.8 2.2-1.6 5-2.1 8.5-1.8V4.8C17 4.5 14.2 5 12 6.5zM12 6.5V20"/>', plan: '<rect x="4" y="5.5" width="16" height="14.5" rx="2.5"/><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4"/>', ticked: '<rect x="4" y="5.5" width="16" height="14.5" rx="2.5"/><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4M9 15l2.2 2.2L15.2 13"/>', page: '<path d="M19 13.5V18a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h4.5M14.5 4H20v5.5M20 4l-9 9"/>', hills: '<path d="M4 18.5l5.5-10.5 3.5 6 2-3 5 7.5z"/>', watch: '<circle cx="12" cy="13.5" r="7"/><path d="M12 13.5V9.5M9.5 3h5M12 3v3.5"/>', link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3A4 4 0 0 0 13 5.3l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3A4 4 0 0 0 11 18.7l1-1"/>', plus: '<path d="M12 4.5v15M4.5 12h15"/>', pencil: '<path d="M4.5 19.5l1-4.5L16 4.5a2.1 2.1 0 0 1 3 0l.5.5a2.1 2.1 0 0 1 0 3L9 18.5zM14 6.5l3.5 3.5"/>' };
  const drawn = k => `<svg viewBox="0 0 24 24" aria-hidden="true">${DRAWN[k]}</svg>`, act = (k, word, how) => { const tag = how.startsWith("href") ? "a" : "button"; return `<${tag} ${how}>${drawn(k)}<span>${word}</span></${tag}>`; };
  // A shorter one before the race you train for is part of that plan. Any other can have a plan of its own.
  const inside = (e, p) => p.race && e.day < p.race.day && e.km < p.race.km ? (r => r && !r.none && r.km === e.km ? act("ticked", "in your plan", `href="#run-${e.day}"`) : act("plan", "add to plan", `data-inplan="${esc(e.id)}"`))(Store.own().runs[e.day]) : act("plan", "make a plan", `href="#new-${esc(e.id)}"`);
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
      app.innerHTML = `${top}<div class="event">${head}${mine ? `<p class="src">A new target moves the race pace, and the 10 km test when there is one. Your easy runs stay, since they follow what you can do now. For another date or distance, make a new plan.</p>` : ""}${runs_ && run ? `<p class="src">your run that day</p>${runs_}` : ""}${form(e, mine)}${e.course ? `<button class="quiet" data-nocourse="${esc(id)}">remove the course</button><br>` : ""}${mine ? "" : `<button class="quiet" data-drop="${esc(id)}">remove this event</button>`}</div>`;
      return;
    }
    const open = panel ?? (runs_ && !run && e.run !== "none" ? "connect" : ""), opens = k => `data-panel="${k}" aria-expanded="${open === k}"`;
    const acts = [run && act("watch", "your run", `href="#log-${esc(run.id)}"`), runs_ && !run && act("link", "connect a run", opens("connect")), mine && !run && act("watch", "how to run it", `href="#run-${e.day}"`), e.day > now && !mine && inside(e, p), ahead && !e.course && act("hills", "add course", opens("course")), /^https?:\/\//.test(e.link || "") && act("page", "event page", `href="${esc(e.link)}" target="_blank" rel="noopener"`)].filter(Boolean);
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
    if (!x) { app.innerHTML = `<header class="top"><h1 class="brand">varv</h1></header><div class="home" hidden></div>${goal}<section class="now-run"><p class="tell">The plan is done. Look how far you came.</p><a class="do" href="#new"><span>what's next?</span></a></section>${foot()}`; return; }
    const got = did && done[now], when = did ? "done today" : x.day === now ? "today" : x.day === plus(now, 1) ? "tomorrow" : `${wd(x.day)} ${dm(x.day)}`, ran = got?.run, big = ran ? +ran.km.toFixed(1) : x.reps ? x.reps.join("×") : x.km;
    app.innerHTML = `<header class="top"><h1 class="brand">varv</h1></header><div class="home" hidden></div>${goal}
      <section class="now-run ${tone(x)}"><small>${when}</small><a class="huge${String(big).length > 3 ? " wide" : ""}" href="#run-${x.day}">${big}<span>${x.reps && !ran ? "min" : "km"}</span><em>${x.kind}</em></a>
      ${did ? `<p class="at">${got.run ? at2(ran.s / ran.km) : "done"}</p>${ran?.tread && !ran.fixed ? `<a class="sub twice" href="#run-${x.day}">on a treadmill? put in the real distance</a>` : ""}${!got.feel ? `<div class="after"><p>how hard did it feel?</p>${feels(x.day, got)}</div>` : d.coach.runs[ran?.id] ? `<a class="after coach" href="#run-${x.day}">${esc(d.coach.runs[ran.id].head)}</a>` : ""}<p class="sub">${looking || (got.run ? "" : watch ? "your run shows here once garmin has it" : "")}</p>${got.run ? "" : `<a class="sub twice" href="#add-${x.day}">type in km and time</a>`}${got.run && couldBe(d, x.day).filter(r => r.day === x.day).length > 1 && !d.ticks[x.day]?.run ? `<a class="sub twice" href="#run-${x.day}">you ran twice today. right one?</a>` : ""}${next ? `<p class="sub">next: ${nameOf(next, plan)}, ${short(next.day)}</p>` : ""}<div class="lasts">${weighDay(d)}${got.run ? "" : `<button class="quiet" data-undo="${x.day}">undo</button>`}</div>`
        : `<p class="at">${how(x, plan)}</p>${weighDay(d) || `<p class="sub">${tip(d, x) || line(x, plan)}</p>`}${x.day === now ? doneFor(x.day, "done") : ""}`}</section>${!did ? quote(Quotes.of(i)) : ""}${weighing ? weighSheet() : foot()}`;
  }
  // A day you ran is also the day to step on the scale. It comes after the run, so that nothing stands beside the run before it, and always at the same moment. It goes once today has a weight, and never comes to someone who doesn't log any.
  const weighDay = d => { const l = Store.weights(); return l.length && l.at(-1).day < d.now && (d.done[d.now] || Store.runs().some(r => r.day === d.now)) ? `<button class="quiet scale-day" data-weigh>log weight</button>` : ""; };
  // Until the run is done, a quote sits at the foot.
  const quote = ([words, who, work]) => `<figure class="quote"><blockquote>${words.split("|").map(t => `<span>${esc(t)}</span>`).join(" ")}</blockquote><figcaption>${esc(who)}, ${esc(work)}</figcaption></figure>`;
  // With a watch the run comes by itself. Without one you type it in.
  const doneFor = (day, t) => Store.watch() ? `<button class="do" data-done="${day}"><span>${t}</span></button>` : `<a class="do" href="#add-${day}"><span>${t}</span></a>`;
  const feels = (day, got) => `<div class="feel">${Array.from({ length: 10 }, (_, i) => `<button data-feel="${i + 1}" data-day="${day}" aria-pressed="${got.feel === i + 1}">${i + 1}</button>`).join("")}</div>`;
  // The menu at the foot, in drawings. Each page says its own name, and the one you're on is marked.
  const MENU = ["plan", "timeline", "stats", "trends", "guide"];
  const foot = on => `<nav class="foot" aria-label="pages"><div>${MENU.map(k => `<a href="#${k}" aria-label="${k}" title="${k}"${k === on ? ' aria-current="page"' : ""}>${drawn(k)}</a>`).join("")}</div></nav>`;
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
  // Everything on one line, the latest at the top: the events to come, today, and every run you've done. Left of the line is when, right of it is what.
  // The line swells at a run, and more for a longer one. It is the same drawing for each, as wide as the run is long.
  const SWELL = (l => `M0 -40${l.map(([x, y]) => `L${x} ${y}`).join("")}L0 40${l.toReversed().map(([x, y]) => `L${-x} ${y}`).join("")}Z`)(Array.from({ length: 41 }, (_, i) => i * 2 - 40).map(y => [Math.exp(-((y / 13) ** 2) / 2).toFixed(3), y]));
  function timeline() {
    const d = all();
    if (!d) return start();
    const { plan, now } = d, done = finished(d).reverse(), runs = Store.runs();
    // An event goes once you've run it, since the run is there then. One you signed up for stays a week, so that its run can still be connected.
    const events = Store.events().filter(e => !(e.day <= now && Plan.runOf(e, runs)) && (e.day >= now || e.status === "in" && e.run !== "none" && e.day >= plus(now, -7))).map(e => ({ day: e.day, e }));
    const rows = [...events, ...done, ...([...events, ...done].some(y => y.day === now) ? [] : [{ day: now, today: true }])].sort((a, b) => a.day < b.day ? 1 : a.day > b.day ? -1 : 0);
    const months = y => y.day.slice(0, 4) * 12 + +y.day.slice(5, 7);
    const row = (y, n) => {
      const { day, x, run, e } = y, up = rows[n - 1], next = rows[n + 1], first = !up || months(up) !== months(y), same = up?.day === day, [date, mon] = dm(day).split(" ");
      // A month without a run or an event is only a longer stretch of line
      const gap = next ? Math.min(3, Math.max(0, months(y) - months(next) - 1)) * (day > now ? 0 : 2.1) + (day <= now && !y.today && months(next) !== months(y) ? 1.25 : 0) : 0;
      const when = `<span class="date"><b>${first ? mon : ""}</b><em>${same ? "" : date}</em></span>`, li = (is, inside) => `${up && up.day !== now && up.day.slice(0, 4) !== day.slice(0, 4) ? `<li class="year">${day.slice(0, 4)}</li>` : ""}<li class="${is}${day === now ? " now" : ""}" data-year="${day.slice(0, 4)}" style="--gap:${gap}rem${is === "ran" ? `;--w:${Math.min(20, kmOf(y) * .6).toFixed(1)}px` : ""}">${inside}</li>`;
      if (y.today) return li("here", `<div>${when}<i></i><strong>today</strong></div>`);
      if (e) return li(e.status === "in" ? "in" : "maybe", `<a href="#event-${esc(e.id)}">${when}<i></i><strong class="name">${esc(e.name)}</strong><small>${e.day < now ? "connect your run" : until(e.day)}</small></a>`);
      const name = run?.name || (x && ["race", "test"].includes(x.kind) ? nameOf(x, plan) : ""), far = `${+kmOf(y).toFixed(1)} km`, kind = name ? "" : x ? x.kind : Plan.kindOf(d.ticks[d.key(run)]?.note ?? run.words);
      return li("ran", `<a href="#${x ? "run-" + day : "log-" + esc(run.id)}">${when}<svg viewBox="-1 -40 2 80" preserveAspectRatio="none" aria-hidden="true"><path d="${SWELL}"/></svg>${name ? `<strong class="name">${esc(name)}</strong>` : `<strong>${far}${kind ? ` <span>${kind}</span>` : ""}</strong>`}<small>${[name && far, ...(run ? [clock(run.s), pace(run.s / run.km) + " /km"] : ["done"])].filter(Boolean).join(", ")}</small></a>`);
    };
    app.innerHTML = `<header class="top"><a href="#home">‹ home</a><span class="in-year" aria-hidden="true"></span></header><div class="named-event"><h1 class="heading">timeline</h1><a class="pencil" href="#event-new" aria-label="add an event">${drawn("plus")}</a></div><ol class="log">${rows.map(row).join("")}</ol>${done.length ? "" : `<p class="sub">Your runs gather here, one by one.</p>`}${foot("timeline")}`;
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
  // A month is two graphs over the same days: how far with how fast on top of it, and how it adds up next to the month before. A finger reads both, and a tap opens the run.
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
      days_.push({ day, n: Number(day.slice(8)), much, ok: !!big, later: day >= now && !big, up, past: upTo(Number(day.slice(8))), pace: s && far ? s / far : 0, name, href: big ? big.x ? "#run-" + day : "#log-" + big.run.id : "",
        tone: big ? big.x ? tone(big.x) : big.run.name ? "k-hard" : big.run.km >= 13 ? "k-long" : "k-easy" : "" });
    }
    const key = m, today_ = days_.findIndex(x => x.day === now), ran = days_.filter(x => x.ok), lead = ran.length ? days_.indexOf(ran.at(-1)) : Math.max(0, today_);
    if (dayOn.key !== key) dayOn = { key, i: today_ >= 0 && days_[today_].ok ? today_ : lead };
    const n = days_.length, X = x => (x.n - .5) / n * 100, top = Math.max(timed ? 1800 : 5, ...days_.map(x => x.much)), timedRuns = days_.filter(x => x.pace && x.much);
    // Every dot stays inside its own bar, all on one scale: it is as tall as the bars allow. A bar too short for its dot has none, and a finger still reads its pace.
    const slow = Math.max(...timedRuns.map(x => x.pace)), wide = Math.max(40, slow - Math.min(...timedRuns.map(x => x.pace))), fast = x => (slow - x.pace) / wide, room = x => Math.max(4, x.much / top * 100) - 14, reach_ = Math.min(80, ...timedRuns.filter(x => fast(x) > .05 && room(x) / fast(x) >= 14).map(x => room(x) / fast(x))), up_ = x => 7 + fast(x) * reach_, paced = timedRuns.filter(x => up_(x) <= room(x) + 7.01), P = x => 100 - up_(x);
    const peak = Math.max(1, days_.at(-1).up, oldAll), U = v => 97 - v / peak * 94, line = l => l.map(([x, v], i) => `${i ? "L" : "M"}${X({ n: x }).toFixed(2)} ${U(v).toFixed(2)}`).join(""), so = days_.filter(x => !x.later), old_ = days_.filter(x => plus(before + "-01", x.n - 1).startsWith(before)).map(x => [x.n, x.past]);
    // Two dates side by side don't fit, so of two days in a row only the longer run has its date
    const dated = []; for (const x of days_.filter(x => x.much).sort((a, b) => b.much - a.much || a.n - b.n)) if (!dated.some(y => Math.abs(y.n - x.n) === 1)) dated.push(x);
    // The four numbers
    const t = add(mine, secs), four = mine.length ? [[mine.length, mine.length === 1 ? "run" : "runs"], ...(timed ? [[sum(mine, kmOf) + " km", "distance"]] : t ? [[hours(t), "running"]] : []), ...(t ? [[pace(t / add(mine.filter(secs), kmOf)), "per km"]] : []), [words(Math.max(...mine.map(of_))), "longest"]] : [];
    // One line from elsewhere at most: the wrapped, the coach on the latest week, or the checkpoint once it's reached
    const said = Object.keys(d.coach.weeks).filter(w => plus(w, 6).startsWith(m)).sort().at(-1), check = plan.extra?.checkpoint?.startsWith(m) && (l => l.length && l.filter(y => done[y.day]).length)(days.filter(y => y.week > 0 && y.day <= plan.extra.checkpoint)), due = check !== false && check !== undefined && days.filter(y => y.week > 0 && y.day <= plan.extra.checkpoint).length;
    const word = opener(m, now) || (said ? `<a class="aside" href="#week-${said}">${esc(d.coach.weeks[said].head)} &nbsp;→</a>` : due && check === due ? `<a class="aside" href="#plan">All ${due} done, kept easy, nothing hurting? Then add a fourth day &nbsp;→</a>` : "");
    const to = (k, s) => k < first || k > last ? "" : `<a href="#month-${k}">${s}</a>`, sum_ = mine.length ? whole(add(mine, of_)) : "no runs";
    app.innerHTML = `<header class="top"><a href="#year-${m.slice(0, 4)}">‹ ${m.slice(0, 4)}</a></header><div class="head"><h1 class="month">${month(m + "-15")}</h1><nav>${to(before, "‹ " + sh(before))}${to(next(m, 1), sh(next(m, 1)) + " ›")}</nav><small>${sum_}${m <= now.slice(0, 7) ? `<a href="#add-${m === now.slice(0, 7) ? now : m + "-01"}">add a run</a>` : ""}</small></div>${word}
      ${four.length ? `<div class="four">${four.map(([v, w]) => `<div><b>${v}</b><span>${w}</span></div>`).join("")}</div>` : ""}
      ${!mine.length ? "" : `<section class="days chart" aria-label="${month(m + "-15")}, day by day">${switches([["distance", "time"]])}<div class="slide">
        <div class="told first" data-of="km"><b></b><span></span></div><div class="both"><div class="bars">${days_.map(x => `${x.href ? `<a href="${x.href}" draggable="false" aria-label="${esc(`${wd(x.day)} ${x.n}, ${x.much ? words(x.much) : ""} ${x.name}`)}"` : "<span"} class="${x.tone}">${x.much ? `<i style="height:${Math.max(4, x.much / top * 100)}%"></i>` : x.later ? "" : `<i class="rest"></i>`}${x.href ? "</a>" : "</span>"}`).join("")}</div>${paced.length ? `<div class="points" aria-hidden="true"><svg viewBox="0 0 100 100" preserveAspectRatio="none"><path d="${Chart.curve(paced.map(x => [X(x), P(x)]))}"/></svg>${paced.map(x => `<u data-n="${x.n}" style="left:${X(x)}%;top:${P(x).toFixed(1)}%"></u>`).join("")}</div>` : ""}</div>
        <div class="dates" aria-hidden="true">${dated.map(x => `<span class="${x.tone}${x.day === now ? " now" : ""}" data-n="${x.n}" style="left:${X(x)}%">${x.n}</span>`).join("")}</div>
        <div class="told" data-of="up"><b></b><span></span></div><div class="sums"><svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">${oldAll ? `<path class="past" d="${line(old_)}"/>` : ""}${so.length ? `<path d="${line(so.map(x => [x.n, x.up]))}"/>` : ""}</svg><u></u></div>
      </div></section>`}${foot("stats")}`;
    slider = { n, read: readDay, on: () => dayOn.i, open: () => days_[dayOn.i].href };
    monthScale = { X, U, before: month(before + "-15"), any: !!oldAll, words, whole, timed };
    readDay(dayOn.i);
  }
  let monthScale = null;
  function readDay(i) {
    const x = days_[i], box = $(".days"), tell = (k, a, b) => { const e = box.querySelector(`[data-of=${k}]`); if (e) { e.querySelector("b").innerHTML = a; if (b != null) e.querySelector("span").textContent = b; } };
    if (!x || !box) return;
    dayOn.i = i;
    const { words, whole, timed } = monthScale, diff = timed ? Math.round((x.up - x.past) / 60) : Math.round(x.up) - Math.round(x.past);
    tell("km", x.much ? `<i class="much">${words(x.much)}</i>${x.pace ? `<em>${pace(x.pace)}${x.name ? "" : "<i> per km</i>"}</em>` : ""}` : x.ok ? "done" : x.later ? "–" : "no run", `${short(x.day)}${x.name ? ", " + x.name : ""}`);
    tell("up", whole(x.up), x.later ? "so far" : !monthScale.any ? "added up" : diff ? `${timed ? hours(Math.abs(diff) * 60) : Math.abs(diff)} ${diff > 0 ? "more" : "less"} than ${monthScale.before} by then` : `the same as ${monthScale.before} by then`);
    box.querySelectorAll(".bars > *").forEach((e, k) => e.classList.toggle("on", k === i));
    box.querySelectorAll("[data-n]").forEach(e => e.classList.toggle("on", Number(e.dataset.n) === x.n));
    const dot = box.querySelector(".sums u"); if (dot) dot.style.cssText = `left:${monthScale.X(x)}%;top:${monthScale.U(x.up)}%`;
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
    else for (let a = y + "-01-01"; a.startsWith(y);) { const w = plus(a, 6 - (at(a).getDay() + 6) % 7), to = w.startsWith(y) ? w : y + "-12-31"; parts.push({ from: a, to, name: a === to ? long({ day: a, month: true }) : `${long({ day: a, month: a.slice(0, 7) !== to.slice(0, 7) })} to ${long({ day: to, month: true })}`, month: a.slice(0, 7) }); a = plus(to, 1); }
    // Distance grows up and time grows down, each on its own scale
    const big = v => { const m = Math.round(v / 60); return m < 60 ? `${m}<span>min</span>` : `${Math.floor(m / 60)}<span>h</span> ${String(m % 60).padStart(2, "0")}`; };
    const told = (l, name, rest) => { const km = sum(l, kmOf), t = l.reduce((a, y) => a + (y.run?.s || 0), 0); return { ...rest, name, km, t, big: `${km}<span>km</span>`, time: t ? big(t) : "", said: `${km} km${t ? `, ${hours(t)}` : ""}`, sub: l.length === 1 ? "1 run" : l.length ? l.length + " runs" : rest.later ? "no runs yet" : "no runs" }; };
    yearBars = parts.map(p => told(mine.filter(x => x.day >= p.from && x.day <= p.to), p.name, { month: p.month, later: p.from > now }));
    yearAll = told(mine, y === y_ ? "so far" : "all year", {});
    const key = y + yearBy; if (yearOn.key !== key) yearOn = { key, i: -1 };
    const top = Math.max(1, ...yearBars.map(b => b.km)), low = Math.max(1, ...yearBars.map(b => b.t)), to = (k, s) => k < first || k > last ? "" : `<a href="#year-${k}">${s}</a>`, bar = (v, of) => v ? `<i style="height:${v / of * 100}%"></i>` : "";
    app.innerHTML = `<header class="top"><a href="#home">‹ home</a></header><div class="head"><h1 class="month">${y} <span>stats</span></h1><nav>${to(String(y - 1), "‹ " + (y - 1))}${to(String(+y + 1), +y + 1 + " ›")}</nav></div>${opener(y, now)}
      <section class="span chart k-easy by-${yearBy}"><div class="read" aria-live="polite"></div><div class="key"><span>distance</span><span>time</span>${switches([["months", "weeks"]])}</div><div class="bars slide">${yearBars.map(b => `<a${b.later ? "" : ` href="#month-${b.month}"`} draggable="false" aria-label="${b.name}, ${b.said}, ${b.sub}"><span class="up">${bar(b.km, top) || (b.later ? "" : '<i class="rest"></i>')}</span><span class="down">${bar(b.t, low)}</span></a>`).join("")}</div><div class="names" aria-hidden="true">${[..."jfmamjjasond"].map(c => `<span>${c}</span>`).join("")}</div></section>${foot("stats")}`;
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
  const card = (kind, x, guide) => { const q = guide.kinds[kind].quick(x), row = ([a, b, o, m, h]) => `<div class="q${h ? " hard" : ""}"><b>${a}</b><span>${b}</span><em>${guide.guess ? "" : mill && !q.out ? m : o}</em></div>`;
    return `${q.out || guide.guess ? "" : `<button class="unit" data-flip>${mill ? "kph, treadmill" : "min per km, outside"} ⇄</button>`}${q.rows.map(w => w.times ? `<div class="loop"><p>${w.times}</p>${w.rows.map(row).join("")}</div>` : row(w)).join("")}<p class="tell">${q.cue}</p>`; };
  const deep = (kind, x, guide) => { const k = guide.kinds[kind], p = (t, s) => `<h3>${t}</h3><p>${s}</p>`; return `<div class="more">${p("why", k.why)}${k.steps(x).map(([a, b, c]) => p(`${a}: ${b[0].toLowerCase() + b.slice(1)}`, c)).join("")}${Store.watch() ? p("on your watch", k.watch) : ""}${p("the trap", k.trap)}${p("before you go", k.before)}<p class="src">${k.from}</p></div>`; };
  const back = () => `<header class="top"><a href="#${from}">‹ ${from.startsWith("month-") ? month(from.slice(6) + "-15") : from}</a></header>`;

  // Words in a note that say the pace was meant to change
  const WORKOUT = /on.?offs?|\breps?\b|repeat|ladder|stair|progression|tempo|up.?downs?|variation|\bhill|interval|benchmark|kickstart/i;
  // A row for each lap of the watch: how far, how fast and at what heart rate. Longer is faster, and the fastest full lap is in bold. Green to red is how hard it was, as in the graphs.
  // On a treadmill the watch doesn't know the speed, so there the bar is the heart rate.
  const lapsOf = run => (run.laps?.length ? run.laps : run.splits || []).filter(x => x[3] >= 50 && x[0] >= 10);
  // How hard a stretch was, from 0, easy, to 1, hard. Pace: from your easy pace to your race pace. Heart: from just under the easy limit to the top zone. Hills: a climb of 8% is as hard as it gets.
  // Steps, stride, bounce and time on the ground aren't easy or hard in themselves, so they have no grade. A guessed pace gives none either.
  const gradePace = plan => plan.guess || !(plan.paces?.easy > plan.paces?.race) ? null : s => (plan.paces.easy - s) / (plan.paces.easy - plan.paces.race);
  const gradeHeart = plan => plan.ceiling ? b => (b - plan.ceiling + 7) / ((plan.zones?.[3] || plan.ceiling + 29) - plan.ceiling + 7) : null;
  function laps(run, plan) {
    const l = lapsOf(run);
    if (l.length < 2) return "";
    const p = x => x[0] / x[3] * 1000, beat = run.tread, of = l.map(x => beat ? x[1] : -Math.min(900, p(x))), hi = Math.max(...of), lo = Math.min(...of), big = l.map((x, i) => x[3] >= 400 ? of[i] : -Infinity), top = beat ? -1 : big.indexOf(Math.max(...big)), long = x => x[3] >= 950 && x[3] <= 1050, grade = beat ? gradeHeart(plan) : gradePace(plan), tone = x => !grade || beat && !x[1] ? "" : `background:${Chart.shade(grade(beat ? x[1] : p(x)))};`;
    return `<div class="laps"><h3>laps</h3>${l.map((x, i) => `<div class="lap${i === top ? " on" : ""}"><span>${l.every((y, j) => long(y) || j === l.length - 1) && long(x) ? i + 1 : (x[3] / 1000).toFixed(x[3] < 995 || x[3] > 1005 ? 2 : 0) + " km"}</span><span><i style="${tone(x)}width:${(30 + (hi > lo ? (of[i] - lo) / (hi - lo) : 1) * 70).toFixed(0)}%"></i></span><b>${beat ? clock(x[0]) : pace(p(x))}</b><em>${x[1] || ""}</em></div>`).join("")}<p class="lap-key"><span></span><span></span><span>${beat ? "time" : "per km"}</span><span>heart</span></p></div>`;
  }
  // Heights along the way, for a run or a course
  const hills = (c, more) => ({ any: true, title: "hills", span: 30, points: c.h.map((y, i, l) => ({ x: i * c.km * 1000 / (l.length - 1), y, at: `at ${(i * c.km / (l.length - 1)).toFixed(1)} km` })), fmt: v => Math.round(v) + " m", value: c.up + " m", sub: "up in all", ...more });
  // The lines you last picked for a run's graph. Kept on this device only.
  const LINES = "varv.lines";
  let picked = (() => { try { const l = JSON.parse(localStorage.getItem(LINES)); return Array.isArray(l) && l.length ? l : 0; } catch (e) { return 0; } })() || ["hills", "pace"];
  // The run's own graphs, over its length: one with the lines you pick, or each on its own, one below another. A run from before the watch's finer data has a point for each km.
  function graphs(run, plan, kind, apart) {
    const fine = run.track, l = fine || (run.splits || []).filter(x => x[3] >= 100).map(([s, h, c, m]) => [m, s, h, c]);
    let gone = 0, lap = 0;
    // Where each lap ended, on the same metres as the graphs
    const round = lapsOf(run), full = l.reduce((a, x) => a + x[0], 0), scale = full / (round.reduce((a, x) => a + x[3], 0) || 1), marks = round.length > 1 ? round.map(x => lap += x[3] * scale).slice(0, -1) : [];
    const where = at => `${marks.length ? `lap ${marks.filter(m => m <= at).length + 1}, ` : ""}at ${(at / 1000).toFixed(1)} km`, pts = l.map(x => { const at = gone + x[0] / 2; gone += x[0]; return { x: at, at: where(at), v: x }; }), of = f => pts.map(p => ({ x: p.x, at: p.at, y: f(p.v) })), own = Store.runs().filter(r => r.from === "garmin" && r.bounce && r.id !== run.id), usual = f => own.length > 3 ? own.reduce((a, r) => a + r[f], 0) / own.length : 0, say = Plan.remarks(l, plan, { bounce: usual("bounce"), ground: usual("ground") }, kind);
    if (run.tread) delete say.pace;
    const line = (key, title, f, fmt, span, value, more) => ({ key, title, points: of(f), fmt, span, value, sub: "average", soft: true, note: say[key], ...more }), h = run.hills && hills(run.hills), byY = f => f && (q => f(q.y));
    // How steep it is around each height, over some 200 m
    const steep = h && h.points.map((_, i, a) => { const n = Math.max(1, Math.round(100 / (run.hills.km * 1000 / (a.length - 1)))), b = a[Math.min(a.length - 1, i + n)], c = a[Math.max(0, i - n)]; return (b.y - c.y) / (b.x - c.x || 1) / .08; });
    const lines = [
      !run.tread && line("pace", "pace", x => Math.min(900, x[1] / x[0] * 1000), pace, 60, pace(run.s / run.km), { down: true, grade: byY(gradePace(plan)) }),
      // The heights are spread over the same metres, since the watch's two lengths can differ a little
      !run.tread && h && { ...h, key: "hills", value: "↑ " + h.value, grade: q => q.steep, points: h.points.map((p, i, a) => ({ ...p, steep: steep[i], x: i * full / (a.length - 1), at: where(i * full / (a.length - 1)) })) },
      line("heart", "heart", x => x[2], v => String(Math.round(v)), 30, run.hr, { line: plan.ceiling, grade: byY(gradeHeart(plan)), sub: `average, easy up to ${plan.ceiling}` }),
      line("steps", "steps", x => x[3], v => String(Math.round(v)), 20, run.spm, { sub: "a minute, on average" }),
      // How far each step carries you, worked out from pace and steps. Indoors the distance is only a guess, so this would be too.
      !run.tread && line("stride", "stride", x => x[3] > 0 ? x[0] / (x[1] / 60 * x[3]) : 0, v => v.toFixed(2) + " m", .15, (run.stride || run.km * 1000 / (run.s / 60 * run.spm)).toFixed(2) + " m", { sub: "each step, on average" }),
      fine && line("bounce", "bounce", x => x[4], v => v.toFixed(1) + " cm", 2, run.bounce + " cm"),
      fine && line("ground", "ground", x => x[5], v => Math.round(v) + " ms", 40, run.ground + " ms", { sub: "time on the ground each step, on average" })].filter(Boolean);
    const long = { heart: "heart rate", steps: "steps a minute", stride: "stride length", ground: "time on the ground" }, each = { hills: { value: h?.value, sub: "up in all" }, steps: { sub: "average" }, stride: { sub: "average" }, ground: { sub: "average, each step" } };
    if (apart) return `<div class="charts">${lines.map(l => Chart.draw("run-" + l.key, { ...l, title: long[l.key] || l.title, marks, ...each[l.key] })).join("")}</div>`;
    // A pick on a run without some of the lines leaves those as they were for the next run
    const pick = on => { picked = [...picked.filter(k => !lines.some(l => l.key === k)), ...on]; try { localStorage.setItem(LINES, JSON.stringify(picked)); } catch (e) {} };
    return `<div class="charts">${Chart.many("run", { lines, on: picked, to: full, marks, pick })}<a class="each" href="#graphs-${esc(run.id)}">see each graph ›</a></div>`;
  }
  // How far back trends look. Kept on this device only.
  const RANGE = "varv.trends";
  let range = (() => { try { return JSON.parse(localStorage.getItem(RANGE)) || {}; } catch (e) { return {}; } })(), rangeOpen = false;
  if (!["month", "year", "months", "years"].includes(range.kind)) range = { kind: "months", n: 12 };
  const rangeName = ({ kind, n }) => kind === "month" ? "this month" : kind === "year" ? "this year" : n === 1 ? `the last ${kind.slice(0, -1)}` : `the last ${n} ${kind}`;
  function ranges() {
    const pick = (kind, text) => `<button data-range="${kind}" aria-pressed="${range.kind === kind}">${text}</button>`, count = kind => { const n = range.kind === kind ? range.n : kind === "years" ? 2 : 3; return `<div class="${range.kind === kind ? "on" : ""}"><button data-range="${kind}" data-n="${n}" aria-pressed="${range.kind === kind}">the last ${n} ${n === 1 ? kind.slice(0, -1) : kind}</button><span><button data-range="${kind}" data-n="${Math.max(1, n - 1)}" aria-label="fewer ${kind}">−</button><button data-range="${kind}" data-n="${Math.min(kind === "years" ? 10 : 24, n + 1)}" aria-label="more ${kind}">+</button></span></div>`; };
    return `<button class="far" data-ranges aria-expanded="${rangeOpen}">${rangeName(range)} <em>${rangeOpen ? "–" : "+"}</em></button>${rangeOpen ? `<div class="ranges">${pick("month", "this month")}${pick("year", "this year")}${count("months")}${count("years")}</div>` : ""}`;
  }
  // Weight: the average of the last four weeks, so that one day never counts for much. No goal and no verdict.
  let weighing = null;
  const heavy = v => v.toFixed(1) + " kg";
  function weightGraph(from, x, date) {
    const l = Plan.steady(Store.weights()), shown = l.filter(w => w.day >= from), last = l.at(-1), four = last && last.day > plus(today(), -28), log = `<button class="out" data-weigh>log weight</button>`;
    const now = last && heavy(last.mean), sub = !last ? "" : l.filter(w => w.day > plus(last.day, -28)).length === 1 ? date(last.day) : four ? "average, last 4 weeks" : `average, 4 weeks to ${date(last.day)}`;
    return Chart.draw("t-weight", { title: "weight", points: shown.map(w => ({ x: x(w.day), y: w.kg, mean: w.mean, at: date(w.day) })), fmt: heavy, span: 6, value: now, sub, key: "weight", after: log })
      || `<figure class="chart"><figcaption><span>weight</span><b>${now || ""}</b><small>${sub}</small></figcaption>${log}</figure>`;
  }
  // Starts at the last one, so that most days take a tap or two. The number can be typed too.
  function weighSheet() {
    const w = weighing, own = Store.weights().some(x => x.day === w.day && x.own);
    return `<div class="shade" data-shut></div><form id="kg-form" class="sheet k-easy" role="dialog" aria-label="log weight" novalidate><div class="sheet-top"><input id="kg-day" type="date" max="${today()}" value="${w.day}" aria-label="date">${own ? `<button type="button" data-unweigh="${w.day}">remove</button>` : ""}</div>
      <div class="conv"><button type="button" data-kg="-0.1" aria-label="less">−</button><label><input id="kg-now" inputmode="decimal" autocomplete="off" maxlength="6" value="${esc(w.kg)}" aria-label="weight in kg"><span>kg</span></label><button type="button" data-kg="0.1" aria-label="more">+</button></div>
      <p class="warn" role="status"></p><button class="do"><span>save</span></button></form>`;
  }
  const weighAt = day => { const l = Store.weights(), on = l.find(w => w.day === day), near = on || l.filter(w => w.day <= day).at(-1) || l[0]; return { day, kg: near ? near.kg.toFixed(1) : "" }; };
  function trends() {
    const d = all();
    if (!d) return start();
    const t = day => at(day).getTime() / 864e5, mean = l => l.reduce((a, y) => a + y, 0) / l.length, date = day => dm(day) + (day.slice(0, 4) === d.now.slice(0, 4) ? "" : " " + day.slice(0, 4)), top = `<header class="top"><a href="#home">‹ home</a></header><div class="titled"><h1 class="big">trends</h1>${latest(d.now).slice(0, 1).map(k => `<a href="#wrapped-${k}">${k.length === 4 ? k : month(k + "-15")} wrapped</a>`).join("")}</div>${ranges()}`, bottom = weighing ? weighSheet() : foot("trends");
    const every = [...Store.runs()].sort((a, b) => a.day < b.day ? -1 : 1), start0 = Plan.since(range, d.now), from = every[0]?.day > start0 && range.kind.endsWith("s") ? every[0].day : start0, runs = every.filter(r => r.day >= from), own = runs.filter(r => r.from === "garmin");
    if (runs.length < 2) { app.innerHTML = `${top}<p class="sub">${runs.length ? "One run so far." : "No runs yet."} Graphs start at two.</p><div class="charts">${weightGraph(start0, t, date)}</div>${bottom}`; return; }
    const per = (l, f) => l.map(r => ({ x: t(r.day), y: f(r), at: date(r.day) }));
    let km = 0; const up = [{ x: t(from), y: 0, at: date(from) }, ...runs.map(r => ({ x: t(r.day), y: km += r.km, at: date(r.day) }))]; up.push({ x: t(d.now), y: km, at: "today" });
    const parts = Plan.pieces(from, d.now), unit = parts[0].unit, inside = (w, day) => day >= w.from && day <= w.to, named = w => unit === "day" ? date(w.from) : unit === "week" ? `week ${Plan.week(w.from)}, from ${dm(w.from)}` : `${month(w.from)} ${w.from.slice(0, 4)}`;
    const wk = parts.map(w => ({ x: t(w.from), y: runs.filter(r => inside(w, r.day)).reduce((a, r) => a + r.km, 0), at: named(w) })), nights = parts.map(w => { const l = Object.entries(d.sleep).filter(([day]) => inside(w, day)).map(([, n]) => n.min); return { x: t(w.from), y: l.length > (unit === "day" ? 0 : 3) ? mean(l) : 0, at: named(w) }; });
    const secs = runs.reduce((a, r) => a + r.s, 0), beat = r => r.km * 1000 / (r.s / 60) / r.hr, sure = r => !r.tread || r.fixed, paced = runs.filter(sure), withHr = own.filter(r => r.hr), beats = withHr.filter(sure), steps = own.filter(r => r.spm), box = (v, n) => `<div><b>${v}</b><span>${n}</span></div>`, m2 = v => v.toFixed(2) + " m";
    // What to make of each graph, from the last four runs or weeks against the four before
    const turn = (l, f) => l.length < 8 ? 0 : mean(l.slice(-4).map(f)) / mean(l.slice(-8, -4).map(f)) - 1, away = Math.round(t(d.now) - t(runs.at(-1).day)), often = wk.filter(w => w.y).length / wk.length, b4 = turn(beats, beat), s4 = turn(steps, r => r.spm), high = withHr.slice(-8).filter(r => r.hr > d.plan.ceiling).length, rest = nights.filter(n => n.y).slice(-4);
    const says = {
      km: away > 10 ? "The next run matters more than any run on this graph." : "",
      week: unit !== "week" || wk.length < 8 ? "" : often < .6 ? "You've had the big weeks. What's missing is the small ones in between." : "This is what fitness is made of.",
      pace: paced.length < 4 ? "" : mean(paced.slice(-4).map(r => r.s / r.km)) < d.plan.paces.easy - 40 ? "You only have a fast gear. The easy runs should pull this down, and that's progress." : "Slow on purpose. Keep it that way on easy days.",
      beat: `How far one heartbeat carries you. ${b4 > .03 ? "Your engine is growing." : b4 < -.03 ? "A dip can be heat, tiredness or short nights. Give it a few weeks." : "This is the one to watch as the easy km add up."}`,
      heart: withHr.length < 4 ? "" : high > 2 ? "Too many runs turn into hard ones. Break that habit first." : "Your easy days are easy. Good.",
      steps: steps.length < 4 ? "" : s4 > .02 ? "Quicker steps, less load on your knees. Keep that." : "Quicker, shorter steps would take load off your knees.",
      sleep: rest.length && mean(rest.map(n => n.y)) < 390 ? "Probably your cheapest way to get fitter, even if the watch misses a few hours." : "" };
    app.innerHTML = `${top}
      <div class="stats sum">${box(Math.round(km), "km")}${box(hours(secs), "running")}${box(pace(secs / km), "per km")}</div><div class="charts">
      ${Chart.draw("t-km", { title: "distance, added up", points: up, fmt: v => Math.round(v) + " km", sub: `${runs.length} runs`, note: says.km })}
      ${Chart.draw("t-week", { title: `km each ${unit}`, points: wk, fmt: v => Math.round(v) + " km", bars: true, sub: unit === "day" ? "today" : "this " + unit, note: says.week })}
      ${weightGraph(start0, t, date)}
      ${Chart.draw("t-pace", { gap: 21, title: "pace", sub: "each dot is a run, the line is their average", points: per(paced, r => r.s / r.km), fmt: pace, down: true, span: 60, note: says.pace })}
      ${Chart.draw("t-beat", { gap: 21, title: "metres per heartbeat", points: per(beats, beat), fmt: m2, span: .3, note: says.beat })}
      ${Chart.draw("t-heart", { gap: 21, title: "heart rate", points: per(withHr, r => r.hr), fmt: Math.round, span: 30, note: says.heart, line: d.plan.ceiling })}
      ${Chart.draw("t-steps", { gap: 21, title: "steps a minute", points: per(steps, r => r.spm), fmt: Math.round, span: 20, note: says.steps })}
      ${Chart.draw("t-feel", { gap: 21, title: "how hard it felt", points: runs.map(r => ({ x: t(r.day), y: d.ticks[d.key(r)]?.feel || 0, at: date(r.day) })), fmt: v => Math.round(v) + " of 10", span: 6 })}
      ${Chart.draw("t-sleep", { title: unit === "day" ? "sleep" : `sleep a night, by ${unit}`, points: nights, fmt: v => slept(Math.round(v)), span: 120, note: says.sleep })}</div>${bottom}`;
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
    const form = `<form id="tread" data-id="${esc(run.id)}" data-s="${run.s}"><label><input id="tread-km" inputmode="decimal" autocomplete="off" value="${run.fixed ? +run.km.toFixed(2) : ""}" placeholder="–">km</label><span>or</span><label><input id="tread-kph" inputmode="decimal" autocomplete="off" value="${run.fixed ? kph(run.s / run.km) : ""}" placeholder="–">kph</label><button>save</button></form>`;
    return run.fixed ? `<details class="map"><summary>treadmill, by your numbers</summary>${form}</details>` : `<h3>what did the treadmill say?</h3><p class="src" style="margin:.2rem 0 0">Indoors your watch only guesses the distance.</p>${form}`;
  }
  const kindOf = (run, d, x) => run.name ? "race" : x?.kind || (WORKOUT.test(d.ticks[d.key(run)]?.note ?? run.words ?? "") ? "tempo" : "easy");
  // A run that was measured: the numbers, what they say, its shape.
  function measured(run, d, x) {
    const coach = d.coach.runs[run.id], guess = run.tread && !run.fixed, said = guess ? {} : Plan.read(run, { planned: x, plan: d.plan }), night = d.sleep[run.day];
    const stat = (v, l) => v ? `<div><b>${v}</b><span>${l}</span></div>` : "";
    return `<div class="stats">${stat(clock(run.s), "time")}${stat(pace(run.s / run.km), kph(run.s / run.km) + " kph")}${stat(run.hr, "heart rate")}${stat(night && slept(night.min), "slept")}</div>
      ${treadmill(run)}
      ${night && night.min < 300 && !night.at ? `<div class="ask"><p>Garmin says you slept ${slept(night.min)}. Right?</p><button data-slept="${night.min}" data-day="${run.day}">yes</button>${[4, 5, 6, 7, 8].filter(n => n * 60 > night.min).map(n => `<button data-slept="${n * 60}" data-day="${run.day}">${n}h</button>`).join("")}</div>` : ""}
      ${coach ? `<p class="says">${esc(coach.head)}</p><p>${esc(coach.brief)}</p>` : said.verdict ? `<p class="says">${said.main}</p>` : ""}
      ${coach ? analysis(coach) : run.splits?.length && said.next ? `<h3>try this</h3><p>${said.next}</p>` : ""}
      ${laps(run, d.plan)}
      ${graphs(run, d.plan, kindOf(run, d, x))}`;
  }
  // Where else the run is. Garmin comes first, and Strava only for a run that was brought over from there.
  const link = run => {
    const garmin = /^garmin:\d+$/.test(run.garmin || run.id) && (run.garmin || run.id).slice(7), strava = /^strava:\d+$/.test(run.id) && run.id.slice(7), out = (url, name) => `<a class="out" href="${url}" target="_blank" rel="noopener">open on ${name} ↗</a>`;
    if (run.typed) return `<div class="outs"><a class="out" href="#add-${esc(run.id)}">edit</a></div>`;
    return `<div class="outs">${garmin ? out("https://connect.garmin.com/modern/activity/" + garmin, "garmin") : ""}${strava ? out("https://www.strava.com/activities/" + strava, "strava") : ""}</div>`;
  };
  // What only you know about a run: how hard it was, your notes, and the shoes. key is the planned day, or the run's id when it wasn't in the plan.
  function yours(d, key, run, cls) {
    const e = d.ticks[key] || {}, on = run && Plan.shoeOf(run, e, d.shoes), pairs = Object.entries(d.shoes).filter(([id, x]) => !x.gone || id === on), worn = d.shoeKm[on], s = d.shoes[on];
    return `<div class="${cls}"><h3>how hard did it feel?</h3>${feels(key, e)}<h3><label for="tell">notes</label></h3><form id="tell-form" data-day="${esc(key)}"><textarea id="tell" rows="2" maxlength="4000" placeholder="how it went, for you and your coach">${esc(e.note ?? run?.words ?? "")}</textarea><button hidden>save</button></form>
      ${run ? eventPick(run) : ""}
      ${run && pairs.length ? `<h3>shoes</h3><div class="chips">${pairs.map(([id, x]) => `<button data-shoe="${esc(id)}" data-day="${esc(key)}" aria-pressed="${id === on}">${esc(x.name)}</button>`).join("")}</div>${s && worn > s.limit ? `<p class="src">${Math.round(worn)} km on these. Time to look for a new pair.</p>` : ""}` : ""}</div>`;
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
    const got = d.done[day], ask = got ? yours(d, day, got.run, tone(x)) : "";
    app.innerHTML = `${back()}<h1 class="big">${figures(nameOf(x, d.plan))}</h1><p class="sub">${wd(day)} ${dm(day)}${got?.run ? `, ran ${got.run.km} km` : got ? ", done" : ""}</p>${got ? "" : `<p class="at">${how(x, d.plan)}</p>`}
      <div class="${tone(x)}">${day <= d.now ? which(d, day) : ""}</div>
      ${got?.run ? measured(got.run, d, x) + ask + link(got.run) : ask}
      <div class="${tone(x)}">${got ? "" : card(x.kind, x, guideFor(x, d.plan))}${!got && day <= d.now ? doneFor(day, day < d.now ? "i did run it" : "done") + (Store.watch() ? `<a class="sub twice" href="#add-${day}">or type in km and time</a>` : "") : ""}${got && !got.run ? `<button class="quiet" data-undo="${day}">undo</button>` : ""}${deep(x.kind, x, guideFor(x, d.plan))}</div>`;
  }
  // Every graph of a run, one below another
  function graphScreen(id) {
    const d = all(), run = d && Store.runs().find(r => r.id === id);
    if (!run) return location.replace("#home");
    const key = d.key(run);
    app.innerHTML = `<header class="top"><a href="#${key === id ? "log" : "run"}-${esc(key)}">‹ run</a></header><h1 class="big">graphs</h1><p class="sub">${wd(run.day)} ${dm(run.day)}, ${run.km.toFixed(1)} km</p>${graphs(run, d.plan, kindOf(run, d, d.days.find(x => x.day === key)), true)}`;
  }
  function logScreen(id) {
    const d = all(), run = d && Store.runs().find(r => r.id === id);
    if (!run) return location.replace("#home");
    app.innerHTML = `${back()}<h1 class="big">${run.name ? esc(run.name) : figures(run.km.toFixed(1) + " km")}</h1><p class="sub">${wd(run.day)} ${dm(run.day)} ${run.day.slice(0, 4)}${run.name ? `, ${run.km.toFixed(1)} km` : ""}</p>${measured(run, d)}${yours(d, d.key(run), run, "k-easy")}${link(run)}`;
  }

  function guidePage() {
    const plan = thePlan();
    if (!plan) return start();
    const guide = Guide(plan);
    if (!secs) { secs = plan.paces.easy; kmh = 3600 / secs; }
    app.innerHTML = `<header class="top"><a href="#home">‹ home</a></header><h1 class="big">guide</h1><h2 class="month">pace</h2>
      <div class="conv"><button data-sec="-5" aria-label="5 seconds faster">−</button><div><b>${pace(secs)}</b><span>min per km</span></div><button data-sec="5" aria-label="5 seconds slower">+</button></div>
      <div class="conv"><button data-kmh="-.1" aria-label="slower">−</button><div><b>${kmh.toFixed(1)}</b><span>kph</span></div><button data-kmh=".1" aria-label="faster">+</button></div>
      <div class="dist"><label><input id="km" inputmode="decimal" autocomplete="off" value="${km}">km</label><label><input id="mi" inputmode="decimal" autocomplete="off" value="${+(km / 1.609344).toFixed(2)}">miles</label></div>
      <h2 class="month">runs</h2>${Object.entries(guide.kinds).map(([id, k]) => `<a class="pick" href="#kind-${id}">${id} <small>${k.line}</small></a>`).join("")}
      <h2 class="month">questions</h2>${guide.notes.map(([q, a, f]) => `<details><summary>${q}</summary>${[a].flat().map(t => `<p>${t}</p>`).join("")}<p class="src">${f}</p></details>`).join("")}${foot("guide")}`;
  }
  function kindScreen(id) {
    const plan = Store.plan(), guide = plan && Guide(plan), k = guide?.kinds[id];
    if (!k) return location.replace("#guide");
    app.innerHTML = `<header class="top"><a href="#guide">‹ guide</a></header><h1 class="big">${id}</h1><p class="sub">${k.line}${k.not ? ", not in the plan" : ""}</p><div class="${tone({ kind: k.not ? "tempo" : id })}">${card(id, null, guide)}${deep(id, null, guide)}</div>`;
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
    const past = d ? d.days.filter(x => d.done[x.day] && x.day <= now).map(({ day, kind, km, reps }) => ({ day, kind: kind === "race" ? "long" : kind, km, ...(reps && { reps }) })) : [];
    return Make.plan({ goal: goalOf(), level: q.level, km: num_(q.long), min: num_(q.mins), days: q.days, now, old: d?.plan, past, ran });
  }
  function newPlan(id) {
    if (!q || q.id !== (id || "")) q = fresh_(id);
    const now = today(), top = `<header class="top">${q.step > (q.id ? 1 : 0) ? `<button class="s-back" data-step-back>‹ back</button>` : `<a href="#${Store.plan() ? q.id ? "event-" + esc(q.id) : "plan" : "home"}">‹ ${Store.plan() ? q.id ? "event" : "plan" : "home"}</a>`}</header>`;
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
        ${b && m && !m.error ? `<p class="sub">It takes the place of your plan${b.race ? ` for ${esc(b.race.name)}` : ""}.${Store.first() ? " You can go back to that one later." : ""}</p>` : ""}${m && !m.error ? go("make my plan") : ""}`;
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
    Store.setPlan(m.plan); q = null; location.hash = "#home";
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
      <p class="s-print">The quotes are out of copyright, except short lines by J.R.R. Tolkien (© The Tolkien Estate) and Eric Thomas, which the MIT license doesn't cover.</p>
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
    if (keep !== true && !location.hash.startsWith("#wrapped-")) wrap.key = "";
    if (keep !== true && !/^#new/.test(location.hash)) q = null;
    if (keep !== true) { trouble = ""; revising = false; panel = null; editing = draft = weighing = null; }
    const hash = decodeURIComponent(location.hash.slice(1)) || "home", [, kind, id] = hash.match(/^(run|log|kind|week|month|year|wrapped|event|new|add|graphs)-(.+)$/) || [], y = scrollY;
    if (hash === "home" || hash === "timeline" || hash === "stats" || kind === "month") from = hash;
    // A run opens at its top, but coming back from its graphs you are where you left
    if (/^(run|log)$/.test(kind) && !last.startsWith("graphs-") && keep !== true) delete spots[hash];
    // The timeline opens at today, but coming back from a run or an event you are where you left
    if (hash === "timeline" && !/^(run|log|event)-/.test(last) && keep !== true) delete spots[hash];
    if (keep !== true) yearOn.key = "";   // a year always opens on its totals
    // The plan too, with the week that you had open
    if (hash === "plan" && !/^(run|log|event)-/.test(last) && keep !== true) { delete spots[hash]; openWeek = ""; }
    last = hash;
    app.className = "";
    if (kind) ({ run: runScreen, log: logScreen, kind: kindScreen, week: weekScreen, month: monthScreen, year: yearScreen, wrapped, event: eventScreen, new: newPlan, add: addScreen, graphs: graphScreen })[kind](id); else ({ timeline, stats, guide: guidePage, lookup: guidePage, trends, shoes, events: () => location.replace("#timeline"), new: () => newPlan(), plan: planScreen, settings, customize, sync: () => syncScreen(), versions, sources }[hash] || home)();
    const tell = $("#tell"); if (tell) tell.style.height = tell.scrollHeight + 1 + "px";
    if (keep === true) scrollTo(0, y); else scrollTo(0, spots[hash] ?? (/^(timeline|plan)$/.test(hash) ? todayAt() : 0));
    sayYear();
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
  const forget = () => { round++; looking = ""; from = "home"; spots = {}; range = {}; openWeek = ""; picked = ["hills", "pace"]; [yearBy, yearOf] = ["months", "distance"]; };
  // Redraws without a word, but not a screen you may be typing or reading in.
  const quietly = () => { if (!/^(tell|shoe-|tread-|ev-|pl-|kg-)/.test(document.activeElement?.id || "") && /^(home|plan|timeline|stats|trends|shoes|(run|month|year)-.+)?$/.test(location.hash.slice(1))) route(true); };

  addEventListener("scroll", () => { if (/^#(timeline|plan$|month-|run-|log-)/.test(location.hash)) spots[decodeURIComponent(location.hash.slice(1))] = scrollY; sayYear(); }, { passive: true });
  addEventListener("input", e => { const v = parseFloat(e.target.value.replace(",", ".")); if (e.target.id === "km") { km = v || 0; $("#mi").value = v >= 0 ? +(v / 1.609344).toFixed(2) : ""; } if (e.target.id === "mi") { km = +((v || 0) * 1.609344).toFixed(2); $("#km").value = v >= 0 ? km : ""; } });
  app.addEventListener("click", e => {
    if (e.target.closest("[data-shut]")) { editing = draft = weighing = null; return route(true); }
    if (e.target.closest(".wrap")) { const go = e.clientX < innerWidth / 3 ? -1 : 1; wrap.i += go; return wrapped(wrap.key); }
    const b = e.target.closest("button"), s = b?.dataset;
    if (!s) return;
    if (s.done) { b.disabled = true; b.classList.add("on"); b.firstElementChild.textContent = "✓"; setTimeout(() => { Store.tick(s.done, true); if (location.hash.startsWith("#run-") && s.done === today()) location.hash = "#home"; else route(true); if (s.done >= plus(today(), -1)) look(s.done); }, 800); }
    else if (s.undo) { Store.tick(s.undo, false); route(true); }
    else if (s.feel) { Store.feel(s.day, Number(s.feel)).then(() => lately(s.day) && look(s.day)); route(true); }
    else if (s.week) {
      // The row you tapped stays under your finger, also when a week above it closes
      const top = b.getBoundingClientRect().top; openWeek = openWeek === s.week ? "" : s.week; route(true);
      scrollBy(0, $(`[data-week="${s.week}"]`).getBoundingClientRect().top - top);
    }
    else if (s.on) { flip(s.on); route(true); }
    else if (s.onward) { onward(s.onward); route(true); }
    else if (s.edit) { editing = s.edit; draft = null; route(true); app.querySelector(".sheet .kinds [aria-pressed=true]")?.focus({ preventScroll: true }); const low = $(".weeks .sel")?.getBoundingClientRect().bottom + 16 - $(".sheet")?.getBoundingClientRect().top; if (low > 0) scrollBy(0, low); }
    else if (s.kind) { const was = draft.kind, plan = Store.plan(), blocks = k => ["tempo", "intervals"].includes(k); draft.kind = s.kind; if (s.kind !== "rest" && s.kind !== was) { draft.pace = aim({ kind: s.kind }, thePlan()); if (blocks(s.kind) && !blocks(was)) draft.reps = s.kind === "tempo" ? [4, 3] : [5, 3]; } route(true); }
    else if (s.backTo) { Store.setRun(s.backTo, null); editing = draft = null; route(true); }
    else if ("first" in s) { Store.setPlan(null); route(true); }
    else if (s.inplan) { const e = Store.events().find(x => x.id === s.inplan); Store.setRun(e.day, { kind: "long", km: e.km, ...(e.pace && { pace: Math.round(e.pace) }) }); route(true); }
    else if (s.set) { q[s.set] = s.v; newPlan(q.id); }
    else if (s.wday) { const i = Number(s.wday); q.days = q.days.includes(i) ? q.days.filter(x => x !== i) : [...q.days, i]; newPlan(q.id); }
    else if ("stepBack" in s) { q.step--; newPlan(q.id); }
    else if ("next" in s) nextStep();
    else if (s.hard) { const f = $("#add-form"), same = f.dataset.feel === s.hard; f.dataset.feel = same ? "" : s.hard; app.querySelectorAll("[data-hard]").forEach(x => x.setAttribute("aria-pressed", !same && x === b)); }
    else if (s.unlog) { Store.logged(s.unlog, { gone: true }); location.hash = "#timeline"; }
    else if ("ranges" in s) { rangeOpen = !rangeOpen; route(true); }
    else if (s.range) { range = { kind: s.range, ...(s.n && { n: Number(s.n) }) }; try { localStorage.setItem(RANGE, JSON.stringify(range)); } catch (e) {} if (!s.n) rangeOpen = false; route(true); }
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
    else if ("weigh" in s) { weighing = weighAt(today()); route(true); if (!weighing.kg) $("#kg-now").focus({ preventScroll: true }); }
    else if (s.kg) { const v = num($("#kg-now").value); if (!(v > 0)) return $("#kg-now").focus(); $("#kg-now").value = weighing.kg = (Math.round(v * 10 + Number(s.kg) * 10) / 10).toFixed(1); $(".warn").textContent = ""; }
    else if (s.unweigh) { Store.weigh(s.unweigh, null); weighing = null; route(true); }
    else if ("flip" in s) { mill = !mill; route(true); }
    else if (s.by) { if (/distance|time/.test(s.by)) yearOf = s.by; else yearBy = s.by; try { localStorage.setItem(YEAR, `${yearBy} ${yearOf}`); } catch (e) {} route(true); $(`[data-by=${s.by}]`).focus({ preventScroll: true }); }
    else if (s.step) { wrap.i += Number(s.step); wrapped(wrap.key); app.querySelector(`[data-step="${s.step}"]:not(:disabled), .wrap-nav a`)?.focus({ preventScroll: true }); }
    else if (s.sec) { secs = Math.max(150, Math.min(1200, secs + Number(s.sec))); kmh = 3600 / secs; route(true); }
    else if (s.kmh) { kmh = Math.max(3, Math.min(24, Math.round(kmh * 10) / 10 + Number(s.kmh))); secs = Math.round(3600 / kmh); route(true); }
  });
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
  // In the plan: km and pace make the time, and the time makes the km
  addEventListener("input", e => {
    if (!/^pl-/.test(e.target.id) || !draft) return;
    const v = num(e.target.value), m = e.target.value.match(/^(\d+)[:.]([0-5]\d)$/), k = draft;
    if (e.target.id === "pl-km") k.km = v > 0 ? Math.round(v * 10) / 10 : 0;
    if (e.target.id === "pl-pace") { if (!m) return; k.pace = m[1] * 60 + Number(m[2]); }
    if (e.target.id === "pl-n") k.reps = [Math.round(v) || 0, k.reps[1]];
    if (e.target.id === "pl-m") k.reps = [k.reps[0], v || 0];
    if (e.target.id === "pl-min") { k.km = v > 0 ? Math.round(v * 60 / k.pace * 10) / 10 : 0; $("#pl-km").value = k.km || ""; } else if ($("#pl-min")) $("#pl-min").value = k.km ? Math.round(k.km * k.pace / 60) : "";
    $(".warn").textContent = warn(k, all());
  });
  // The file is read here on the phone. Only the hills in it are kept.
  addEventListener("change", async e => {
    const id = e.target.dataset?.course, file = id && e.target.files[0], here = location.hash;
    if (!file) return;
    try { if (file.size > 3e7) throw new Error("That file is too big to be a course."); const c = Hills.gpx(await file.text()); trouble = ""; panel = null; Store.event(id, { course: c }); }
    catch (x) { trouble = /^(That|There)/.test(x.message) ? x.message : "That file couldn't be read."; }
    if (location.hash === here) route(true);
  });
  addEventListener("keydown", e => { if (e.key === "Escape" && (editing || weighing)) { editing = draft = weighing = null; route(true); } });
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
    if (e.target.id === "plan-form") {
      e.preventDefault(); const k = draft, ok = k.kind === "rest" || (["tempo", "intervals"].includes(k.kind) ? k.reps.every(v => v > 0) : k.km >= .5) && k.pace >= 150;
      if (!ok) return;
      document.activeElement?.blur();
      Store.setRun(k.day, k.kind === "rest" ? { rest: true } : ["tempo", "intervals"].includes(k.kind) ? { kind: k.kind, reps: k.reps, pace: k.pace } : { kind: k.kind, km: k.km, pace: k.pace }); editing = draft = null; route(true);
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
