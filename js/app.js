// The screens: home (the goal and one run), the timeline (a month or a year), a run, look up, and settings with its pages.
(() => {
  const VERSION = "0.3.0", app = document.getElementById("app"), $ = q => app.querySelector(q);
  const { at, iso, plus, pace, kph } = Plan, esc = t => String(t).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
  const say = (day, o) => at(day).toLocaleDateString("en-GB", o).toLowerCase(), wd = d => say(d, { weekday: "long" }), dm = d => say(d, { day: "numeric", month: "short" }), short = d => say(d, { weekday: "short" }) + " " + at(d).getDate(), month = d => say(d, { month: "long" });
  const clock = s => { s = Math.round(s); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), two = n => String(n).padStart(2, "0"); return h ? `${h}:${two(m)}:${two(s % 60)}` : `${m}:${two(s % 60)}`; };
  const today = () => iso(new Date()), slept = min => `${Math.floor(min / 60)}h ${String(min % 60).padStart(2, "0")}`;
  let from = "home", mill = false, show = "pace", secs = 0, kmh = 0, km = 10, came = false, spots = {}, looking = "";

  // Everything the screens need: the plan's days, each with the run that belongs to it, and the runs that belong to none.
  function all() {
    const plan = Store.plan();
    if (!plan) return null;
    const now = today(), runs = Store.runs(), ticks = Store.done(), more = Store.more();
    // The plan moves with what's done, and what's done is matched to the plan: twice is enough to settle it, since the days stay the same.
    let days = Plan.days(plan, {}, plan.start, more), done = {};
    for (let i = 0; i < 2; i++) {
      const { by, used } = Plan.match(days, runs);
      done = Object.fromEntries(days.flatMap(x => { const t = ticks[x.day], r = by[x.day]; return r ? [[x.day, { run: r, km: r.km, feel: t?.feel, note: t?.note }]] : t?.on ? [[x.day, { feel: t.feel, note: t.note }]] : []; }));
      days = Plan.days(plan, done, now, more);
      var extra = runs.filter(r => !used.has(r.id));
    }
    return { plan, now, days, done, extra, sleep: Store.sleep(), coach: Store.coach(), guide: Guide(plan), more };
  }
  const hard = k => ["tempo", "test", "race"].includes(k), tone = x => "k-" + (hard(x.kind) ? "hard" : x.kind === "long" ? "long" : "easy"), aim = (x, plan) => plan.paces[x.kind] || plan.paces.easy, at2 = s => `@ ${pace(s)} (${kph(s)} kph)`;
  const nameOf = (x, plan) => x.kind === "race" ? plan.race.name : x.kind === "test" ? "10 km test" : x.reps ? `${x.reps[0]} × ${x.reps[1]} min tempo` : `${x.kind} ${x.km} km`;
  const line = (x, plan) => x.kind === "race" ? "Hold back for 5 km." : x.kind === "test" ? "As hard as you can hold evenly." : x.reps ? `${x.reps[0]} times ${x.reps[1]} minutes hard.` : x.week <= plan.walkWeeks && x.kind === "easy" ? "Jog 5, walk 1. Slow enough to talk." : "Slow enough to talk.";
  // What the coach said to do on this run, after the one before
  const tip = (d, x) => esc(Object.values(d.coach.runs).filter(n => n.for === x.day && n.day < x.day).sort((a, b) => a.at < b.at ? 1 : -1)[0]?.cue || "");
  const heat = (h, plan) => !h ? "k-easy" : h > plan.zones[2] ? "k-hard" : h > plan.ceiling + 4 ? "k-long" : "k-easy";

  function home() {
    const d = all();
    if (!d) return start();
    const { plan, now, days, done } = d, i = days.findIndex(x => x.day >= now && !done[x.day]), next = days[i], did = days.find(x => x.day === now && done[now]), x = did || next, left = Math.round((at(plan.race.day) - at(now)) / 864e5);
    const goal = `<a class="goal" href="#run-${plan.race.day}"><span><b>${esc(plan.race.goal)}</b>${esc(plan.race.name)}</span><span>${left > 0 ? left + (left === 1 ? " day" : " days") : left ? "" : "today"}</span></a>`;
    if (!x) { app.innerHTML = `<header class="top"><h1 class="brand">varv</h1></header><div class="home" hidden></div>${goal}<section class="now-run"><p class="tell">The plan is done. Look how far you came.</p></section>${foot()}`; return; }
    const got = did && done[now], when = did ? "done today" : x.day === now ? "today" : x.day === plus(now, 1) ? "tomorrow" : `${wd(x.day)} ${dm(x.day)}`, ran = got?.run, big = ran ? +ran.km.toFixed(1) : x.reps ? x.reps.join("×") : x.km;
    app.innerHTML = `<header class="top"><h1 class="brand">varv</h1></header><div class="home" hidden></div>${goal}
      <section class="now-run ${tone(x)}"><small>${when}</small><a class="huge${String(big).length > 3 ? " wide" : ""}" href="#run-${x.day}">${big}<span>${x.reps && !ran ? "min" : "km"}</span><em>${x.kind}</em></a>
      ${did ? `<p class="at">${got.run ? at2(ran.s / ran.km) : "done"}</p>${!got.feel ? `<div class="after"><p>how hard did it feel?</p>${feels(x.day, got)}</div>` : d.coach.runs[ran?.id] ? `<a class="after coach" href="#run-${x.day}">${esc(d.coach.runs[ran.id].head)}</a>` : ""}<p class="sub">${looking || (got.run ? "" : "your run shows here once garmin has it")}</p>${next ? `<p class="sub">next: ${nameOf(next, plan)}, ${short(next.day)}</p>` : ""}${got.run ? "" : `<button class="quiet" data-undo="${x.day}">undo</button>`}`
        : `<p class="at">${at2(aim(x, plan))}</p><p class="sub">${tip(d, x) || line(x, plan)}</p>${x.day === now ? `<button class="do" data-done="${x.day}"><span>done</span></button>` : ""}`}</section>${foot()}`;
  }
  const feels = (day, got) => `<div class="feel">${Array.from({ length: 10 }, (_, i) => `<button data-feel="${i + 1}" data-day="${day}" aria-pressed="${got.feel === i + 1}">${i + 1}</button>`).join("")}</div>`;
  const foot = () => `<nav class="foot"><div><a href="#timeline">timeline</a><a href="#lookup">look up</a></div></nav>`;
  function start() {
    app.innerHTML = `<header class="top"><h1 class="brand">varv</h1></header><div class="home" hidden></div><section class="now-run k-easy"><p class="at">one run at a time</p><p class="sub">Your plan and your runs are in your private repo on GitHub. Connect it once on this device.</p><a class="do" href="#sync" style="line-height:64px"><span>connect</span></a></section>`;
  }

  // The timeline: a month, a row for each day, run or not; and the year, a row for each month. The same drawing, closer or further away.
  const thisMonth = () => today().slice(0, 7), next = (m, n) => { const d = at(m + "-15"); d.setMonth(d.getMonth() + n); return iso(d).slice(0, 7); };
  const every = d => [...d.extra.map(run => ({ day: run.day, run, ok: true })), ...d.days.map(x => ({ day: x.day, x, run: d.done[x.day]?.run, ok: !!d.done[x.day] }))].sort((a, b) => a.day < b.day ? -1 : 1);
  const kmOf = y => y.run ? y.run.km : y.ok ? y.x.km : 0, sum = (l, f) => Math.round(l.reduce((a, y) => a + f(y), 0));
  const gotOf = (got, all) => all > got ? got ? `${got} of ${all}` : all : got;
  const total = l => gotOf(sum(l, kmOf), sum(l, y => y.ok ? kmOf(y) : y.day < today() ? 0 : y.x.km));
  function monthScreen(m = thisMonth()) {
    const d = all();
    if (!d) return start();
    const { plan, now, days, done, sleep, more } = d, items = every(d), first = items[0].day.slice(0, 7), last = items.at(-1).day.slice(0, 7), mine = items.filter(y => y.day.startsWith(m));
    if (!/^\d{4}-\d\d$/.test(m)) return location.replace("#timeline");
    const label = ({ x, run, ok }) => show === "heart" ? run ? run.hr || "–" : ok ? "done" : { tempo: plan.zones[2] + 1 + "+", test: "", race: "" }[x.kind] ?? "≤" + plan.ceiling
      : ok && !run ? "done" : `${x?.reps ? x.reps.join("×") + "′" : run ? +run.km.toFixed(1) : x.km} @ ${pace(run ? run.s / run.km : aim(x, plan))}`;
    let h = "";
    for (let day = m + "-01"; day.startsWith(m); day = plus(day, 1)) {
      const w = at(day).getDay(), cls = `r${day === now ? " now" : ""}`, date = `<span><s>${"smtwtfs"[w]}</s><b>${at(day).getDate()}</b></span>`, runs = mine.filter(y => y.day === day), night = sleep[day];
      const line = (y, i) => { const km = y && (y.ok ? kmOf(y) : y.x.km), name = y?.run?.name || (y?.x && ["race", "test"].includes(y.x.kind) ? nameOf(y.x, plan) : "");
        const bar = show === "sleep" ? night ? `<i style="width:${Math.min(100, night.min / 6)}%"></i>` : "<i class=\"rest\"></i>" : !y ? "<i class=\"rest\"></i>" : `<i class="${y.ok && show === "heart" ? heat(y.run?.hr, plan) : y.x ? tone(y.x) : y.run.name ? "k-hard" : y.run.km >= 13 ? "k-long" : "k-easy"}${y.ok ? "" : day < now ? " miss" : " ahead"}" style="width:${Math.min(100, km / 22 * 100)}%"></i>`;
        const inside = `${i ? "<span></span>" : date}<span>${bar}</span><em>${show === "sleep" ? night && !i ? slept(night.min) : "" : y ? label(y) : ""}</em>`;
        return `${y ? `<a class="${cls}${y.ok ? " ok" : ""}" href="${y.x ? "#run-" + day : "#log-" + y.run.id}">${inside}</a>` : `<div class="${cls}">${inside}</div>`}${name && show !== "sleep" ? `<p class="named">${esc(name)}</p>` : ""}`; };
      if (w === 1 || day.endsWith("-01")) h += `<p class="week">week ${Plan.week(day)}</p>`;
      const said = w === 0 && d.coach.weeks[plus(day, -6)];
      h += runs.length ? runs.map(line).join("") : line(null, 0);
      if (said) h += `<a class="mark coach" href="#week-${plus(day, -6)}">${esc(said.head)} &nbsp;→</a>`;
      if (day === plan.extra.checkpoint) {
        const upTo = days.filter(y => y.week > 0 && y.day <= day), n = upTo.filter(y => done[y.day]).length;
        h += `<p class="mark">${more ? `${plan.extra.weekday} are open.` : n === upTo.length ? `All ${n} done, kept easy, nothing hurting?<br><button data-more="1">open ${plan.extra.weekday}</button>` : `${n ? `${n} of ${upTo.length} done. ` : ""}Do all ${upTo.length} and ${plan.extra.weekday} open.`}</p>`;
      }
      if (runs.some(y => y.x?.kind === "test")) h += `<p class="mark">${esc(plan.testLine)}</p>`;
    }
    const to = (k, s) => k < first || k > last ? "" : `<a href="#month-${k}">${s}</a>`, sh = k => month(k + "-15").slice(0, 3), km = total(mine);
    app.innerHTML = `<header class="top"><a href="#home">‹ home</a></header><div class="steps"><a href="#year-${m.slice(0, 4)}">‹ ${m.slice(0, 4)}</a><span>${to(next(m, -1), "‹ " + sh(next(m, -1)))}${to(next(m, 1), sh(next(m, 1)) + " ›")}</span></div>
      <h1 class="month">${month(m + "-15")}<small>${km ? km + " km" : "no runs"}</small></h1>${h}<nav class="foot"><div>${{ heart: `<p class="key">green to ${plan.ceiling + 4}, yellow to ${plan.zones[2]}, coral above</p>`, sleep: `<p class="key">the night before each day</p>` }[show] || ""}<button data-today>today</button><span class="lens">${["pace", "heart", "sleep"].map(w => `<button data-show="${w}" aria-pressed="${w === show}">${w}</button>`).join("")}</span></div></nav>`;
  }
  function yearScreen(y) {
    const d = all();
    if (!d) return start();
    const items = every(d), first = items[0].day.slice(0, 4), last = items.at(-1).day.slice(0, 4), months = Array.from({ length: 12 }, (_, i) => `${y}-${String(i + 1).padStart(2, "0")}`), of = k => items.filter(x => x.day.startsWith(k));
    if (!(y >= first && y <= last)) return location.replace("#timeline");
    const got = k => sum(of(k), kmOf), left = k => sum(of(k), x => x.ok || x.day < d.now ? 0 : x.x.km), top = Math.max(100, ...months.map(k => got(k) + left(k))), to = (k, s) => k < first || k > last ? "" : `<a href="#year-${k}">${s}</a>`;
    app.innerHTML = `<header class="top"><a href="#home">‹ home</a></header><div class="steps"><span></span><span>${to(String(y - 1), "‹ " + (y - 1))}${to(String(+y + 1), +y + 1 + " ›")}</span></div>
      <h1 class="month">${y}<small>${total(of(y)) || 0} km</small></h1>${months.map(k => `<a class="r long${k === thisMonth() ? " now" : ""}${got(k) ? " ok" : ""}" href="#month-${k}"><span>${month(k + "-15").slice(0, 3)}</span><span>${got(k) ? `<i style="width:${got(k) / top * 100}%"></i>` : ""}${left(k) ? `<i class="ahead" style="width:${left(k) / top * 100}%"></i>` : ""}${got(k) + left(k) ? "" : "<i class=\"rest\"></i>"}</span><em>${total(of(k)) || ""}</em></a>`).join("")}${foot().replace("<a href=\"#timeline\">timeline</a>", "<a href=\"#timeline\">this month</a>")}`;
  }

  const card = (kind, x, guide) => { const q = guide.kinds[kind].quick(x), row = ([a, b, o, m, h]) => `<div class="q${h ? " hard" : ""}"><b>${a}</b><span>${b}</span><em>${mill && !q.out ? m : o}</em></div>`;
    return `${q.out ? "" : `<button class="unit" data-flip>${mill ? "kph, treadmill" : "min per km, outside"} ⇄</button>`}${q.rows.map(w => w.times ? `<div class="loop"><p>${w.times}</p>${w.rows.map(row).join("")}</div>` : row(w)).join("")}<p class="tell">${q.cue}</p>`; };
  const deep = (kind, x, guide) => { const k = guide.kinds[kind], p = (t, s) => `<h3>${t}</h3><p>${s}</p>`; return `<div class="more">${p("why", k.why)}${k.steps(x).map(([a, b, c]) => p(`${a}: ${b[0].toLowerCase() + b.slice(1)}`, c)).join("")}${p("on your watch", k.watch)}${p("the trap", k.trap)}${p("before you go", k.before)}<p class="src">${k.from}</p></div>`; };
  const back = () => `<header class="top"><a href="#${from}">‹ ${from === "home" ? "home" : "timeline"}</a></header>`;

  // What the coach wrote, in full
  const analysis = c => `<div class="essay">${c.sections.map(x => `<h3>${esc(x.title)}</h3><p>${esc(x.text)}</p>`).join("")}<h3>next time</h3><p>${esc(c.next)}</p><p class="src">from your coach, Claude</p></div>`;
  function weekScreen(monday) {
    const c = Store.coach().weeks[monday];
    if (!c) return location.replace("#timeline");
    app.innerHTML = `${back()}<h1 class="big">week ${Plan.week(monday)}</h1><p class="sub">${dm(monday)} to ${dm(plus(monday, 6))}</p><p class="says">${esc(c.head)}</p>${analysis(c)}`;
  }
  // A run that was measured: the numbers, what they say, its shape.
  function measured(run, d, x) {
    const coach = d.coach.runs[run.id], said = Plan.read(run, { planned: x, plan: d.plan }), k = run.splits || [], night = d.sleep[run.day], top = d.plan.zones[2], best = Math.min(...k.filter(x => x[3] >= 100).map(x => x[0] / x[3] * 1000));
    const stat = (v, l) => v ? `<div><b>${v}</b><span>${l}</span></div>` : "";
    return `<div class="stats">${stat(clock(run.s), "time")}${stat(pace(run.s / run.km), kph(run.s / run.km) + " kph")}${stat(run.hr, "heart rate")}${stat(night && slept(night.min), "slept")}</div>
      ${night && night.min < 300 && !night.at ? `<div class="ask"><p>Garmin says you slept ${slept(night.min)}. Right?</p><button data-slept="${night.min}" data-day="${run.day}">yes</button>${[4, 5, 6, 7, 8].filter(n => n * 60 > night.min).map(n => `<button data-slept="${n * 60}" data-day="${run.day}">${n}h</button>`).join("")}</div>` : ""}
      ${coach ? `<p class="says">${esc(coach.head)}</p>` : `<p class="says">${said.main}</p>${said.why ? `<p>${said.why}</p>` : ""}`}
      ${k.length ? `<div class="kms" role="img" aria-label="speed through the run">${k.map(([s, h, , m]) => `<i class="${h > top ? "hot" : ""}" style="flex:${m};height:${Math.max(20, Math.min(100, 100 - (s / m * 1000 - best) / 3))}%"></i>`).join("")}</div><p class="ends"><span>start</span><span>taller is faster, coral is heart rate over ${top}</span><span>end</span></p>` : ""}
      ${coach ? analysis(coach) : said.next ? `<h3>try this</h3><p>${said.next}</p>` : ""}
      ${run.stride || run.spm ? `<h3>your form</h3><div class="stats" style="margin-top:.4rem">${stat(run.spm, "steps a minute")}${stat(run.stride && run.stride + " m", "stride")}${stat(run.bounce && run.bounce + " cm", "bounce")}${stat(run.ground && run.ground + " ms", "on the ground")}</div>` : ""}
      ${run.words ? `<p class="says" style="font-size:1.125rem">“${esc(run.words)}”</p><p class="src" style="margin-top:.2rem">your words</p>` : ""}`;
  }
  const link = run => /^https:\/\//.test(run.link || "") ? `<a class="out" href="${esc(run.link)}" target="_blank" rel="noopener">open on ${run.link.includes("strava") ? "strava" : "garmin"} ↗</a>` : "";
  function runScreen(day) {
    const d = all(), x = d?.days.find(y => y.day === day);
    if (!x) return location.replace("#home");
    const got = d.done[day], ask = got ? `<div class="${tone(x)}"><h3>how hard did it feel?</h3>${feels(day, got)}<h3><label for="tell">tell the coach</label></h3><form id="tell-form" data-day="${day}"><input id="tell" autocomplete="off" maxlength="300" placeholder="heavy legs, icy, felt great…" value="${esc(got.note || "")}"><button>send</button></form></div>` : "";
    app.innerHTML = `${back()}<h1 class="big">${esc(nameOf(x, d.plan))}</h1><p class="sub">${wd(day)} ${dm(day)}${got?.run ? `, ran ${got.run.km} km` : got ? ", done" : ""}</p>${got ? "" : `<p class="at">${at2(aim(x, d.plan))}</p>`}
      ${got?.run ? measured(got.run, d, x) + ask + link(got.run) : ask}
      <div class="${tone(x)}">${got ? "" : card(x.kind, x, d.guide)}${!got && day <= d.now ? `<button class="do" data-done="${day}"><span>${day < d.now ? "i did run it" : "done"}</span></button>` : ""}${got && !got.run ? `<button class="quiet" data-undo="${day}">undo</button>` : ""}${deep(x.kind, x, d.guide)}</div>`;
  }
  function logScreen(id) {
    const d = all(), run = d && Store.runs().find(r => r.id === id);
    if (!run) return location.replace("#home");
    app.innerHTML = `${back()}<h1 class="big">${run.name ? esc(run.name) : run.km.toFixed(1) + " km"}</h1><p class="sub">${wd(run.day)} ${dm(run.day)} ${run.day.slice(0, 4)}${run.name ? `, ${run.km.toFixed(1)} km` : ""}</p>${measured(run, d)}${link(run)}`;
  }

  function lookup() {
    const plan = Store.plan();
    if (!plan) return start();
    const guide = Guide(plan);
    if (!secs) { secs = plan.paces.easy; kmh = 3600 / secs; }
    app.innerHTML = `<header class="top"><a href="#home">‹ home</a></header><h1 class="big">look up</h1><h2 class="month">pace</h2>
      <div class="conv"><button data-sec="-5" aria-label="5 seconds faster">−</button><div><b>${pace(secs)}</b><span>min per km</span></div><button data-sec="5" aria-label="5 seconds slower">+</button></div>
      <div class="conv"><button data-kmh="-.1" aria-label="slower">−</button><div><b>${kmh.toFixed(1)}</b><span>kph</span></div><button data-kmh=".1" aria-label="faster">+</button></div>
      <div class="dist"><label><input id="km" inputmode="decimal" autocomplete="off" value="${km}">km</label><label><input id="mi" inputmode="decimal" autocomplete="off" value="${+(km / 1.609344).toFixed(2)}">miles</label></div>
      <h2 class="month">runs</h2>${Object.entries(guide.kinds).map(([id, k]) => `<a class="pick" href="#kind-${id}">${id} <small>${k.line}</small></a>`).join("")}
      <h2 class="month">questions</h2>${guide.notes.map(([q, a, f]) => `<details><summary>${q}</summary>${[a].flat().map(t => `<p>${t}</p>`).join("")}<p class="src">${f}</p></details>`).join("")}`;
  }
  function kindScreen(id) {
    const plan = Store.plan(), guide = plan && Guide(plan), k = guide?.kinds[id];
    if (!k) return location.replace("#lookup");
    app.innerHTML = `<header class="top"><a href="#lookup">‹ look up</a></header><h1 class="big">${id}</h1><p class="sub">${k.line}${k.not ? ", not in the plan" : ""}</p><div class="${tone({ kind: k.not ? "tempo" : id })}">${card(id, null, guide)}${deep(id, null, guide)}</div>`;
  }

  // ---- Settings ----
  const BACK = `<header class="top"><a href="#settings">‹ settings</a></header>`, row = (href, label, note = "") => `<a class="s-row" href="${href}"><span>${label}</span><span class="s-note">${note} &nbsp;→</span></a>`;
  function settings() {
    const plan = Store.plan();
    app.innerHTML = `<div class="settings"><header class="top"></header><h1 class="heading">settings</h1>
      ${VarvTheme.available ? `<div class="s-group">${row("#customize", "customize", Looks.name(VarvTheme))}</div>` : ""}
      <div class="s-group">${row("#sync", "github sync", Store.hasToken() ? "connected" : "not connected")}${row("/", "launchpad", "your other apps")}</div>
      ${plan ? `<p class="s-label">your plan</p><button class="s-row" type="button" data-more="${Store.more() ? "" : 1}"><span>${plan.extra.weekday}<small>an extra easy run each week, from ${dm(plan.extra.from)}</small></span><span class="s-note">${Store.more() ? "open" : "closed"}</span></button>` : ""}
      <div class="s-group">${row("#versions", `varv ${VERSION}`, "release notes")}${row("#sources", "sources")}</div></div>`;
  }
  function customize() { if (!VarvTheme.available) return settings(); app.innerHTML = `<div class="settings">${BACK}<h1 class="heading">customize</h1><div id="looks"></div></div>`; Looks.show($("#looks"), VarvTheme); }
  function sources() {
    app.innerHTML = `<div class="settings">${BACK}<h1 class="heading">sources</h1>
      <p class="s-print">Much of the training advice follows <a href="https://fellrnr.com/wiki/Main_Page" target="_blank" rel="noopener">Fellrnr</a>, in Varv's own words. The page says where each part comes from, and what is only a rule of thumb.</p>
      <p class="s-print">The advice on steps follows <a href="https://pubmed.ncbi.nlm.nih.gov/20581720/" target="_blank" rel="noopener">Heiderscheit and others</a>. None of this is medical advice.</p>
      <p class="s-print">New runs and sleep come from Garmin, for personal use, through a job in your own private repo. The coach is Claude, asked by the same job. It gets your Garmin runs, sleep, plan and what you tell it, and nothing from Strava. Its advice is judgment, not medicine. Varv isn't connected with Garmin or Strava.</p>
      <p class="s-print">The <a href="https://github.com/ivaturi/varv" target="_blank" rel="noopener">code</a> is MIT licensed. The typefaces are <a href="/fonts/Lora-OFL.txt">Lora</a>, <a href="/fonts/SpaceGrotesk-OFL.txt">Space Grotesk</a> and <a href="fonts/Inter-OFL.txt">Inter</a> (SIL Open Font License).</p>
      <p class="s-print">Nothing you do here is counted, or sent anywhere except to your own GitHub.</p></div>`;
  }
  function syncScreen(message = "") {
    const on = Store.hasToken(), last = Store.lastSync();
    app.innerHTML = `${BACK}<form id="connect"><h1 class="heading">github sync</h1><div class="body">${on ? `<p>Your plan, runs, sleep, ticks and the coach's notes are in <a href="https://github.com/${Store.REPO}" target="_blank" rel="noopener">varv-log</a>, your private repo. Varv syncs when you open it and when you tick a run.</p><p>${last ? `Last synced ${new Date(last).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}.` : "Not synced yet."}</p>`
      : `<ol class="how"><li><a href="https://github.com/settings/personal-access-tokens/new" target="_blank" rel="noopener">Create a token on GitHub</a>.</li><li>Under “Repository access”, pick “Only select repositories”, then varv-log.</li><li>Under “Permissions”, give it Contents: read and write, and Actions: read and write.</li><li>Copy it and paste it here, once on each device.</li></ol><input id="token" name="password" type="password" autocomplete="current-password" autocapitalize="off" spellcheck="false" placeholder="github_pat_…" aria-label="GitHub token">`}
      <p class="message" role="status">${esc(message)}</p></div><div class="row">${on ? `<button type="button" id="off" class="quiet">disconnect from github sync</button><button type="button" id="now" class="main">sync now</button>` : `<span></span><button class="main">connect &nbsp;→</button>`}</div></form>`;
    const why = e => e.status === 0 ? "Couldn't reach GitHub. Check that you're online and try again." : e.status === 401 ? "GitHub didn't accept that token. Check that you copied all of it." : e.status === 403 || e.status === 404 ? "That token can't open varv-log. It needs that repository, with Contents: read and write." : "GitHub had a problem. Try again in a while.";
    const busy = t => { app.querySelectorAll(".row button").forEach(b => b.disabled = true); $(".message").textContent = t; }, stay = t => { if (location.hash === "#sync") syncScreen(t); };
    $("#connect").onsubmit = e => { e.preventDefault(); if (on) return; const token = $("#token").value.trim(); if (!token) return $("#token").focus(); busy("Connecting…"); Store.connect(token).then(() => { if (location.hash === "#sync") location.hash = "#home"; }, e => stay(why(e))); };
    if (on) { $("#now").onclick = () => { busy("Syncing…"); Store.sync().then(() => stay("Synced."), e => stay(why(e))); }; $("#off").onclick = () => { Store.disconnect(); syncScreen("Disconnected. What was here is still on this device."); }; }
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
    const hash = decodeURIComponent(location.hash.slice(1)) || "home", [, kind, id] = hash.match(/^(run|log|kind|week|month|year)-(.+)$/) || [], y = scrollY;
    if (hash === "home" || hash === "timeline" || kind === "month") from = hash;
    app.className = "";
    if (kind) ({ run: runScreen, log: logScreen, kind: kindScreen, week: weekScreen, month: monthScreen, year: yearScreen })[kind](id); else ({ timeline: () => monthScreen(), lookup, settings, customize, sync: () => syncScreen(), versions, sources }[hash] || home)();
    if (keep === true) scrollTo(0, y); else if (hash === "timeline" && !came) { came = true; toToday(); } else scrollTo(0, spots[hash] || 0);
  }
  const toToday = smooth => { const e = $(".r.now"); if (e) scrollTo({ top: e.getBoundingClientRect().top + scrollY - innerHeight * .4, behavior: smooth ? "smooth" : "auto" }); };
  // After "done": GitHub's job asks Garmin, which takes a minute or two.
  let round = 0;
  async function look(day) {
    const mine = ++round;   // a later tap takes over from an earlier one
    if (!Store.hasToken() || !await Store.fetchRun()) return;
    looking = all()?.done[day]?.run ? "your coach is reading it…" : "looking for your run on garmin…"; quietly();
    const before = Store.coach().runs[all()?.done[day]?.run?.id]?.at;
    for (const wait of [50, 30, 45, 60, 90]) { await new Promise(r => setTimeout(r, wait * 1000)); await Store.sync().catch(() => {}); if (mine !== round) return; const run = all()?.done[day]?.run, at = Store.coach().runs[run?.id]?.at; if (run) looking = "your coach is reading it…"; if (run && at !== before) break; quietly(); }
    looking = ""; quietly();
  }
  // Redraws without a word, but not a screen you may be typing or reading in.
  const quietly = () => { if (document.activeElement?.id !== "tell" && /^(home|timeline|(run|month|year)-.+)?$/.test(location.hash.slice(1))) route(true); };

  addEventListener("scroll", () => { if (/^#(timeline|month-)/.test(location.hash)) spots[location.hash.slice(1)] = scrollY; }, { passive: true });
  addEventListener("input", e => { const v = parseFloat(e.target.value.replace(",", ".")); if (e.target.id === "km") { km = v || 0; $("#mi").value = v >= 0 ? +(v / 1.609344).toFixed(2) : ""; } if (e.target.id === "mi") { km = +((v || 0) * 1.609344).toFixed(2); $("#km").value = v >= 0 ? km : ""; } });
  app.addEventListener("click", e => {
    const b = e.target.closest("button"), s = b?.dataset;
    if (!s) return;
    if (s.done) { b.disabled = true; b.classList.add("on"); b.firstElementChild.textContent = "✓"; setTimeout(() => { Store.tick(s.done, true); if (location.hash.startsWith("#run-") && s.done === today()) location.hash = "#home"; else route(true); if (s.done >= plus(today(), -1)) look(s.done); }, 800); }
    else if (s.undo) { Store.tick(s.undo, false); route(true); }
    else if (s.feel) { Store.feel(s.day, Number(s.feel)).then(() => { if (s.day >= plus(today(), -3)) look(s.day); }); route(true); }
    else if (s.slept) { Store.slept(s.day, Number(s.slept)); route(true); }
    else if ("more" in s) { Store.setMore(!!s.more); route(true); }
    else if ("flip" in s) { mill = !mill; route(true); }
    else if (s.show) { show = s.show; route(true); }
    else if ("today" in s) { if ($(".r.now")) toToday(true); else { came = false; location.hash = "#timeline"; } }
    else if (s.sec) { secs = Math.max(150, Math.min(1200, secs + Number(s.sec))); kmh = 3600 / secs; route(true); }
    else if (s.kmh) { kmh = Math.max(3, Math.min(24, Math.round(kmh * 10) / 10 + Number(s.kmh))); secs = Math.round(3600 / kmh); route(true); }
  });
  app.addEventListener("submit", e => { if (e.target.id !== "tell-form") return; e.preventDefault(); const { day } = e.target.dataset, text = $("#tell").value.trim(); $("#tell").blur(); if (!text) return; $("#tell-form button").textContent = "sent"; Store.note(day, text).then(() => { if (day >= plus(today(), -3)) look(day); }); });
  addEventListener("hashchange", () => route());
  route();
  const refresh = () => Store.hasToken() && Store.sync().then(quietly).catch(() => {});
  refresh();
  document.addEventListener("visibilitychange", () => { if (!document.hidden) { quietly(); refresh(); } });
})();
