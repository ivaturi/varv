// The screens: home (the goal and one run), the timeline, a run, look up, and settings with its pages.
(() => {
  const VERSION = "0.1.0", app = document.getElementById("app"), $ = q => app.querySelector(q);
  const { at, iso, plus, pace, kph } = Plan, esc = t => String(t).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
  const say = (day, o) => at(day).toLocaleDateString("en-GB", o).toLowerCase(), wd = d => say(d, { weekday: "long" }), dm = d => say(d, { day: "numeric", month: "short" }), short = d => say(d, { weekday: "short" }) + " " + at(d).getDate(), month = d => say(d, { month: "long" });
  const clock = s => { s = Math.round(s); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), two = n => String(n).padStart(2, "0"); return h ? `${h}:${two(m)}:${two(s % 60)}` : `${m}:${two(s % 60)}`; };
  const today = () => iso(new Date()), slept = min => `${Math.floor(min / 60)}h ${String(min % 60).padStart(2, "0")}`;
  let from = "home", mill = false, show = "pace", secs = 0, kmh = 0, km = 10, spots = {}, looking = "";

  // Everything the screens need: the plan's days, each with the run that belongs to it, and the runs that belong to none.
  function all() {
    const plan = Store.plan();
    if (!plan) return null;
    const now = today(), runs = Store.runs(), ticks = Store.done(), more = Store.more();
    // The plan moves with what's done, and what's done is matched to the plan: twice is enough to settle it, since the days stay the same.
    let days = Plan.days(plan, {}, plan.start, more), done = {};
    for (let i = 0; i < 2; i++) {
      const { by, used } = Plan.match(days, runs);
      done = Object.fromEntries(days.flatMap(x => { const t = ticks[x.day], r = by[x.day]; return r ? [[x.day, { run: r, km: r.km, feel: t?.feel }]] : t?.on ? [[x.day, { feel: t.feel }]] : []; }));
      days = Plan.days(plan, done, now, more);
      var extra = runs.filter(r => !used.has(r.id));
    }
    return { plan, now, days, done, extra, sleep: Store.sleep(), guide: Guide(plan), more };
  }
  const hard = k => ["tempo", "test", "race"].includes(k), tone = x => "k-" + (hard(x.kind) ? "hard" : x.kind === "long" ? "long" : "easy"), aim = (x, plan) => plan.paces[x.kind] || plan.paces.easy, at2 = s => `@ ${pace(s)} (${kph(s)} kph)`;
  const name = (x, plan) => x.kind === "race" ? plan.race.name : x.kind === "test" ? "10 km test" : x.reps ? `${x.reps[0]} × ${x.reps[1]} min tempo` : `${x.kind} ${x.km} km`;
  const line = (x, plan) => x.kind === "race" ? "Hold back for 5 km." : x.kind === "test" ? "As hard as you can hold evenly." : x.reps ? `${x.reps[0]} times ${x.reps[1]} minutes hard.` : x.week <= plan.walkWeeks && x.kind === "easy" ? "Jog 5, walk 1. Slow enough to talk." : "Slow enough to talk.";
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
      ${did ? `<p class="at">${got.run ? at2(ran.s / ran.km) : "done"}</p><p class="sub">${got.run ? "" : looking || "your run shows here once garmin has it"}</p>${next ? `<p class="sub">next: ${name(next, plan)}, ${short(next.day)}</p>` : ""}${got.run ? "" : `<button class="quiet" data-undo="${x.day}">undo</button>`}`
        : `<p class="at">${at2(aim(x, plan))}</p><p class="sub">${line(x, plan)}</p>${x.day === now ? `<button class="do" data-done="${x.day}"><span>done</span></button>` : ""}`}</section>${foot()}`;
  }
  const foot = () => `<nav class="foot"><div><a href="#timeline">timeline</a><a href="#lookup">look up</a></div></nav>`;
  function start() {
    app.innerHTML = `<header class="top"><h1 class="brand">varv</h1></header><div class="home" hidden></div><section class="now-run k-easy"><p class="at">one run at a time</p><p class="sub">Your plan and your runs are in your private repo on GitHub. Connect it once on this device.</p><a class="do" href="#sync" style="line-height:64px"><span>connect</span></a></section>`;
  }

  const bar = (href, cls, day, plan, got, label, beads) => `<a class="r ${cls}" href="${href}"><span>${short(day)}</span><span><i class="${beads ? "beads" : ""}${beads && got ? " got" : ""}" style="--k:${Math.max(plan, got)}">${beads ? "<s></s>".repeat(beads) : got ? `<u style="width:${Math.min(100, got / Math.max(plan, got) * 100)}%"></u>` : ""}</i><b>${label}</b></span></a>`;
  function timeline() {
    const d = all();
    if (!d) return start();
    const { plan, now, days, done, extra, sleep, more } = d, here = days.find(x => x.day >= now && !done[x.day])?.day;
    const label = (x, run, what) => show === "heart" ? run ? run.hr || "–" : x ? { tempo: plan.zones[2] + 1 + "+", test: "", race: "" }[x.kind] ?? "≤" + plan.ceiling : "" : show === "sleep" ? (s => s ? slept(s.min) : "–")(sleep[x && !run ? x.day : run.day]) : `${what} @ ${pace(run ? run.s / run.km : aim(x, plan))}`;
    const items = [...extra.map(run => ({ day: run.day, run })), ...days.map(x => ({ day: x.day, x, run: done[x.day]?.run, ok: !!done[x.day] }))].sort((a, b) => a.day < b.day ? -1 : 1);
    let h = "", m = "", marked = false;
    const gaps = to => { while (m && plus(m + "-28", 7).slice(0, 7) < to) { m = plus(m + "-28", 7).slice(0, 7); h += `<h2 class="month">${month(m + "-15")}<small>no runs</small></h2>`; } };
    for (const { day, x, run, ok } of items) {
      const k = day.slice(0, 7);
      if (x && !marked && day > plan.extra.checkpoint) {
        marked = true;
        const first = days.filter(y => y.week > 0 && y.day <= plan.extra.checkpoint), n = first.filter(y => done[y.day]).length;
        h += `<p class="mark">${more ? `${plan.extra.weekday} are open.` : n === first.length ? `All ${n} done, kept easy, nothing hurting?<br><button data-more="1">open ${plan.extra.weekday}</button>` : `${n ? `${n} of ${first.length} done. ` : ""}Do all ${first.length} and ${plan.extra.weekday} open.`}<small>checkpoint, ${dm(plan.extra.checkpoint)}</small></p>`;
      }
      if (k !== m) {
        gaps(k); m = k;
        const mine = items.filter(y => y.day.slice(0, 7) === k), got = Math.round(mine.reduce((a, y) => a + (y.run ? y.run.km : y.ok ? y.x.km : 0), 0)), all = Math.round(mine.reduce((a, y) => a + (y.x ? y.x.km : 0), 0));
        h += `<h2 class="month">${month(day)}<small>${!all ? got + " km" : got ? `${got} of ${all} km` : all + " km"}</small></h2>`;
      }
      if (run && !x) { if (run.name) h += `<p class="named">${esc(run.name)}</p>`; h += bar("#log-" + run.id, show === "heart" ? heat(run.hr, plan) : run.name ? "k-hard" : run.km >= 13 ? "k-long" : "k-easy", day, 0, run.km, label(null, run, run.km.toFixed(1))); continue; }
      if (x.kind === "race") h += `<p class="named">${esc(plan.race.name)}, goal ${esc(plan.race.goal)}</p>`;
      if (x.kind === "test") h += `<p class="named">the test</p>`;
      h += bar("#run-" + day, `${run && show === "heart" ? heat(run.hr, plan) : tone(x)} ${day === here ? "now" : ok ? "" : day < now ? "miss" : "ahead"}`, day, x.km, run ? run.km : ok ? x.km : 0, ok && !run && show === "pace" ? "done" : label(x, run, x.reps ? x.reps.join("×") + "′" : run ? run.km.toFixed(1) : x.km), x.reps?.[0]);
      if (x.kind === "test") h += `<p class="mark">${esc(plan.testLine)}<small>checkpoint, ${dm(day)}</small></p>`;
    }
    app.innerHTML = `<header class="top"><a href="#home">‹ home</a></header>${h}<nav class="foot"><div>${{ heart: `<p class="key">green to ${plan.ceiling + 4}, yellow to ${plan.zones[2]}, coral above</p>`, sleep: `<p class="key">the night before each run</p>` }[show] || ""}<button data-today>today</button><span class="lens">${["pace", "heart", "sleep"].map(w => `<button data-show="${w}" aria-pressed="${w === show}">${w}</button>`).join("")}</span></div></nav>`;
  }

  const card = (kind, x, guide) => { const q = guide.kinds[kind].quick(x), row = ([a, b, o, m, h]) => `<div class="q${h ? " hard" : ""}"><b>${a}</b><span>${b}</span><em>${mill && !q.out ? m : o}</em></div>`;
    return `${q.out ? "" : `<button class="unit" data-flip>${mill ? "kph, treadmill" : "min per km, outside"} ⇄</button>`}${q.rows.map(w => w.times ? `<div class="loop"><p>${w.times}</p>${w.rows.map(row).join("")}</div>` : row(w)).join("")}<p class="tell">${q.cue}</p>`; };
  const deep = (kind, x, guide) => { const k = guide.kinds[kind], p = (t, s) => `<h3>${t}</h3><p>${s}</p>`; return `<div class="more">${p("why", k.why)}${k.steps(x).map(([a, b, c]) => p(`${a}: ${b[0].toLowerCase() + b.slice(1)}`, c)).join("")}${p("on your watch", k.watch)}${p("the trap", k.trap)}${p("before you go", k.before)}<p class="src">${k.from}</p></div>`; };
  const back = () => `<header class="top"><a href="#${from}">‹ ${from}</a></header>`;

  // A run that was measured: the numbers, what they say, its shape.
  function measured(run, d, x) {
    const said = Plan.read(run, { planned: x, plan: d.plan }), k = run.splits || [], night = d.sleep[run.day], top = d.plan.zones[2], best = Math.min(...k.filter(x => x[3] >= 100).map(x => x[0] / x[3] * 1000));
    const stat = (v, l) => v ? `<div><b>${v}</b><span>${l}</span></div>` : "";
    return `<div class="stats">${stat(clock(run.s), "time")}${stat(pace(run.s / run.km), kph(run.s / run.km) + " kph")}${stat(run.hr, "heart rate")}${stat(night && slept(night.min), "slept")}</div>
      <p class="says">${said.main}</p>${said.why ? `<p>${said.why}</p>` : ""}
      ${k.length ? `<div class="kms" role="img" aria-label="speed through the run">${k.map(([s, h, , m]) => `<i class="${h > top ? "hot" : ""}" style="flex:${m};height:${Math.max(20, Math.min(100, 100 - (s / m * 1000 - best) / 3))}%"></i>`).join("")}</div><p class="ends"><span>start</span><span>taller is faster, coral is heart rate over ${top}</span><span>end</span></p>` : ""}
      ${said.next ? `<h3>try this</h3><p>${said.next}</p>` : ""}
      ${run.stride || run.spm ? `<h3>your form</h3><div class="stats" style="margin-top:.4rem">${stat(run.spm, "steps a minute")}${stat(run.stride && run.stride + " m", "stride")}${stat(run.bounce && run.bounce + " cm", "bounce")}${stat(run.ground && run.ground + " ms", "on the ground")}</div>` : ""}
      ${run.words ? `<p class="says" style="font-size:1.125rem">“${esc(run.words)}”</p><p class="src" style="margin-top:.2rem">your words</p>` : ""}`;
  }
  const link = run => /^https:\/\//.test(run.link || "") ? `<a class="out" href="${esc(run.link)}" target="_blank" rel="noopener">open on ${run.link.includes("strava") ? "strava" : "garmin"} ↗</a>` : "";
  function runScreen(day) {
    const d = all(), x = d?.days.find(y => y.day === day);
    if (!x) return location.replace("#home");
    const got = d.done[day], ask = got ? `<div class="${tone(x)}"><h3>how hard did it feel?</h3><div class="feel">${Array.from({ length: 10 }, (_, i) => `<button data-feel="${i + 1}" data-day="${day}" aria-pressed="${got.feel === i + 1}">${i + 1}</button>`).join("")}</div></div>` : "";
    app.innerHTML = `${back()}<h1 class="big">${esc(name(x, d.plan))}</h1><p class="sub">${wd(day)} ${dm(day)}${got?.run ? `, ran ${got.run.km} km` : got ? ", done" : ""}</p>${got ? "" : `<p class="at">${at2(aim(x, d.plan))}</p>`}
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
      <p class="s-print">New runs and sleep come from Garmin, for personal use, through a job in your own private repo. Varv isn't connected with Garmin or Strava.</p>
      <p class="s-print">The <a href="https://github.com/ivaturi/varv" target="_blank" rel="noopener">code</a> is MIT licensed. The typefaces are <a href="/fonts/Lora-OFL.txt">Lora</a>, <a href="/fonts/SpaceGrotesk-OFL.txt">Space Grotesk</a> and <a href="fonts/Inter-OFL.txt">Inter</a> (SIL Open Font License).</p>
      <p class="s-print">Nothing you do here is counted, or sent anywhere except to your own GitHub.</p></div>`;
  }
  function syncScreen(message = "") {
    const on = Store.hasToken(), last = Store.lastSync();
    app.innerHTML = `${BACK}<form id="connect"><h1 class="heading">github sync</h1><div class="body">${on ? `<p>Your plan, runs, sleep and ticks are in <a href="https://github.com/${Store.REPO}" target="_blank" rel="noopener">varv-log</a>, your private repo. Varv syncs when you open it and when you tick a run.</p><p>${last ? `Last synced ${new Date(last).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}.` : "Not synced yet."}</p>`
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
    const hash = decodeURIComponent(location.hash.slice(1)) || "home", [, kind, id] = hash.match(/^(run|log|kind)-(.+)$/) || [], y = scrollY;
    if (hash === "home" || hash === "timeline") from = hash;
    app.className = "";
    if (kind) ({ run: runScreen, log: logScreen, kind: kindScreen })[kind](id); else ({ timeline, lookup, settings, customize, sync: () => syncScreen(), versions, sources }[hash] || home)();
    if (keep === true) scrollTo(0, y); else if (hash === "timeline" && spots.timeline == null) toToday(); else scrollTo(0, spots[hash] || 0);
  }
  const toToday = smooth => { const e = $(".r.now"); if (e) scrollTo({ top: e.getBoundingClientRect().top + scrollY - innerHeight * .4, behavior: smooth ? "smooth" : "auto" }); };
  // After "done": GitHub's job asks Garmin, which takes a minute or two.
  async function look(day) {
    if (!Store.hasToken() || !await Store.fetchRun()) return;
    looking = "looking for your run on garmin…"; quietly();
    for (const wait of [50, 30, 45, 60, 90]) { await new Promise(r => setTimeout(r, wait * 1000)); await Store.sync().catch(() => {}); if (all()?.done[day]?.run) break; }
    looking = ""; quietly();
  }
  // Redraws without a word, but not a screen you may be typing or reading in.
  const quietly = () => { if (/^(home|timeline|run-.+)?$/.test(location.hash.slice(1))) route(true); };

  addEventListener("scroll", () => { if (location.hash === "#timeline") spots.timeline = scrollY; }, { passive: true });
  addEventListener("input", e => { const v = parseFloat(e.target.value.replace(",", ".")); if (e.target.id === "km") { km = v || 0; $("#mi").value = v >= 0 ? +(v / 1.609344).toFixed(2) : ""; } if (e.target.id === "mi") { km = +((v || 0) * 1.609344).toFixed(2); $("#km").value = v >= 0 ? km : ""; } });
  app.addEventListener("click", e => {
    const b = e.target.closest("button"), s = b?.dataset;
    if (!s) return;
    if (s.done) { b.disabled = true; b.classList.add("on"); b.firstElementChild.textContent = "✓"; setTimeout(() => { Store.tick(s.done, true); if (location.hash.startsWith("#run-") && s.done === today()) location.hash = "#home"; else route(true); if (s.done >= plus(today(), -1)) look(s.done); }, 800); }
    else if (s.undo) { Store.tick(s.undo, false); route(true); }
    else if (s.feel) { Store.feel(s.day, Number(s.feel)); route(true); }
    else if ("more" in s) { Store.setMore(!!s.more); route(true); }
    else if ("flip" in s) { mill = !mill; route(true); }
    else if (s.show) { show = s.show; route(true); }
    else if ("today" in s) toToday(true);
    else if (s.sec) { secs = Math.max(150, Math.min(1200, secs + Number(s.sec))); kmh = 3600 / secs; route(true); }
    else if (s.kmh) { kmh = Math.max(3, Math.min(24, Math.round(kmh * 10) / 10 + Number(s.kmh))); secs = Math.round(3600 / kmh); route(true); }
  });
  addEventListener("hashchange", () => route());
  route();
  const refresh = () => Store.hasToken() && Store.sync().then(quietly).catch(() => {});
  refresh();
  document.addEventListener("visibilitychange", () => { if (!document.hidden) { quietly(); refresh(); } });
})();
