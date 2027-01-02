// The graphs in bars, and what a finger on them reads: a run km by km, how you moved in it, and trends over days, weeks or months.
// A bar is a km (or a lap of the watch), as wide as it was long. Its height is what the watch measured for it, and no number is made up.
const Ran = (() => {
  const kept = {}, INK = "var(--ink)", SOFT = "var(--soft)", r1 = v => v.toFixed(1), esc = t => String(t).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
  const word = (x, y, t, { to = "start", color = SOFT, bold } = {}) => `<text x="${r1(x)}" y="${r1(y)}" text-anchor="${to}" style="fill:${color}"${bold ? ' class="strong"' : ""}>${t}</text>`;
  // The run in bars: the watch's laps, or its km. What they add up to is the run's own distance.
  function bars(run) {
    const ok = x => x[3] >= 50 && x[0] >= 10, laps = (run.laps || []).filter(ok), all = laps.length > 1 ? laps : (run.splits || []).filter(ok).length ? run.splits.filter(ok) : laps, sum = all.reduce((a, x) => a + x[3], 0), to = run.km / sum;
    const even = all.every((x, i) => i === all.length - 1 ? x[3] <= 1050 : x[3] >= 950 && x[3] <= 1050), mid = [...all].sort((a, b) => a[3] - b[3])[Math.floor(all.length / 2)]?.[3];
    let at = 0;
    return all.map((x, i) => {
      const from = at; at += x[3] * to;
      // A last bit of a km is shown, but doesn't stretch the scale, so a sprint at the end can't flatten the rest
      return { from, to: at, pace: Math.min(900, x[0] / x[3] * 1000), heart: x[1] || 0, steps: x[2] || 0, stride: x[2] > 0 ? x[3] / (x[0] / 60 * x[2]) : 0, bit: i === all.length - 1 && i > 1 && x[3] < mid / 2, name: even ? x[3] >= 950 ? `km ${i + 1}` : `to ${+at.toFixed(1)} km` : `lap ${i + 1}, ${+(x[3] * to).toFixed(x[3] * to < .995 ? 2 : 1)} km` };
    });
  }
  // The watch's finer data as [km, value], each averaged with its neighbours. Without it, one point for each bar.
  function fine(run, k, list, key) {
    const t = run.track || [], sum = t.reduce((a, x) => a + x[0], 0); let at = 0;
    const l = t.map(x => { const p = [(at + x[0] / 2) / sum * run.km, x[k]]; at += x[0]; return p; }).filter(p => p[1] > 0);
    return l.length > 2 ? l.map(([x], i) => { const n = l.slice(Math.max(0, i - 1), i + 2); return [x, n.reduce((a, p) => a + p[1], 0) / n.length]; }) : list.filter(b => b[key] > 0).map(b => [(b.from + b.to) / 2, b[key]]);
  }
  // What the finer data says over one bar
  function over(run, k, b) {
    const t = run.track || [], sum = t.reduce((a, x) => a + x[0], 0); let at = 0, v = 0, w = 0;
    for (const x of t) { const a = at / sum * run.km; at += x[0]; const part = Math.min(b.to, at / sum * run.km) - Math.max(b.from, a); if (part > 0 && x[k] > 0) { v += x[k] * part; w += part; } }
    return w ? v / w : 0;
  }
  // A scale with round numbers on it. few: the smallest range shown, so that a small wobble doesn't look like a cliff. What it adds goes below, so that the highest bar and the highest point of a line beside it always stand equally high.
  function scale(values, y, h, { down, few, steps, most = 3 }) {
    let lo = Math.min(...values), hi = Math.max(...values); const more = Math.max(0, few - (hi - lo)); if (down) hi += more; else lo -= more;
    const pad = (hi - lo) * .07, a = lo - pad, b = hi + pad, step = steps.find(s => Math.floor(b / s + 1e-9) - Math.ceil(a / s - 1e-9) < most && s / (b - a) * h > 13) || steps.at(-1), marks = [];
    // No number stands above the highest bar, where the words are
    const A = down ? a + pad * .8 : a, B = down ? b : b - pad * .8; for (let n = Math.ceil(A / step - 1e-9); n * step <= B + 1e-9; n++) marks.push(n * step);
    return { marks, peak: y + pad / (b - a) * h, Y: v => { const f = Math.max(0, Math.min(1, (v - a) / (b - a))); return y + (down ? f : 1 - f) * h; } };
  }
  // Where along the run each planned block falls, for the blocks that have a pace. A block counted in minutes takes its minutes, and one counted in km its km.
  // A walk before or after isn't on the watch, and in an easy or a long run the line goes on over the walks between, since the pace to hold stays the same.
  function follow(blocks, l, km, { min, reps, parts, kind, km: size }) {
    const even = !reps && !parts?.n && !/^(race|test)$/.test(kind), list = blocks.filter((b, i) => !(b.walk && (!i || i === blocks.length - 1))), out = [], end = l.reduce((a, b) => a + (b.to - b.from) * b.pace, 0);
    const time = k => l.reduce((a, b) => a + Math.max(0, Math.min(b.to, k) - b.from) * b.pace, 0), far = t => { for (const b of l) { const s = (b.to - b.from) * b.pace; if (t <= s) return b.from + t / b.pace; t -= s; } return km; };
    let k = 0;
    for (const b of list) {
      const from = k; k = b.m ? Math.min(km, k + b.m / 1000) : min || reps || parts?.n || kind === "test" && !/^km /.test(b.name) ? Math.min(km, far(Math.min(end, time(k) + b.min * 60))) : Math.min(km, k + (b.walk ? b.min / 60 * b.kph : b.min * 60 / b.sec));
      if (!(k > from)) break;
      if (b.walk && even && out.length) out.at(-1).to = k;
      else if (b.sec && b.pace) { const was = out.at(-1); if (was && was.sec === b.sec && Math.abs(was.to - from) < .001) was.to = k; else out.push({ from, to: k, sec: b.sec, main: !!b.main }); }
    }
    // The guide leaves out a last walk of a minute, but the plan goes on to its last km
    if (even && !min && out.length) out.at(-1).to = Math.min(km, size);
    return out;
  }
  // The run as a sun: once around the circle from the top, with longer rays where the heart worked harder. Without a heart rate the rays are all alike.
  function sun(run, inside = "") {
    const N = 72, l = fine(run, 2, bars(run), "heart").map(p => p[1]), lo = Math.min(...l), hi = Math.max(...l), few = Math.max(12, hi - lo);
    const rays = Array.from({ length: N }, (_, i) => {
      const at = i / (N - 1) * (l.length - 1), k = Math.floor(at), v = l.length > 2 ? (l[k] + ((l[k + 1] ?? l[k]) - l[k]) * (at - k) - lo) / few : .5, a = i / N * 2 * Math.PI - Math.PI / 2, q = r => `${r1(160 + Math.cos(a) * r)} ${r1(160 + Math.sin(a) * r)}`;
      return `<path d="M${q(106)}L${q(115 + v * 36)}" style="opacity:${(.45 + .55 * v).toFixed(2)}"/>`;
    });
    return `<svg viewBox="0 0 320 320" aria-hidden="true"><g>${rays.join("")}</g>${inside}</svg>`;
  }
  // How high the sun stood when a run ended, in degrees, by the date and the clock. The sky is that of 58 degrees north, and the clock is taken to follow the sun, an hour late in summer time. That's near enough for a drawing.
  function height(run) {
    if (!/^\d\d:\d\d/.test(run.at || "")) return null;
    const rad = Math.PI / 180, d = Plan.at(run.day), y = d.getFullYear(), n = Math.round((d - new Date(y, 0, 1, 12)) / 864e5), late = (Math.max(new Date(y, 0, 1).getTimezoneOffset(), new Date(y, 6, 1).getTimezoneOffset()) - d.getTimezoneOffset()) / 60, [h, m] = run.at.split(":").map(Number);
    const tilt = -23.44 * Math.cos((n + 10) / 365.25 * 2 * Math.PI) * rad, turn = (h + m / 60 + run.s / 3600 - 12 - late) * 15 * rad, north = 58 * rad;
    return Math.asin(Math.sin(north) * Math.sin(tilt) + Math.cos(north) * Math.cos(tilt) * Math.cos(turn)) / rad;
  }
  // Behind a big moment: the run's rays, and in them the sky at the end of it. By day a full sun, near sunrise and sunset a sun that is only partly up, and at night a moon. A run without a time has the rays alone.
  function sky(run) {
    const up = height(run), R = 46, moon = `<path class="lit" d="M${160 + 14} ${160 - 44}A${R} ${R} 0 1 0 ${160 + 44} ${160 + 14}A36 36 0 0 1 ${160 + 14} ${160 - 44}Z"/>`;
    if (up === null) return sun(run);
    if (up < -3) return sun(run, moon);
    // Part of a sun stands on a line, the horizon
    const part = Math.min(1, Math.max(.25, (up + 3) / 9)), y = 184, mid = y + R - 2 * R * part, half = Math.sqrt(Math.max(0, R * R - (y - mid) ** 2));
    return sun(run, part === 1 ? `<circle class="lit" cx="160" cy="160" r="${R}"/>` : `<path class="lit" d="M${r1(160 - half)} ${y}A${R} ${R} 0 ${part > .5 ? 1 : 0} 1 ${r1(160 + half)} ${y}Z"/><path class="rim" d="M107 ${y + 7}H213"/>`);
  }
  // The plan as a road that winds to its last run, far away: a dot for each run in the color of its kind, as far apart as they are large. list: { c, done } for each, i: today's. end and far: what stands at the end of it, next: the words beside the next one. high: the room there is for it.
  function road(list, i, { end, far, next, high = 230 }) {
    const W = 342, H = Math.round(Math.max(118, Math.min(230, high))), n = list.length, E = 400, C = u => { const z = (1 - u) ** 2.2; return { x: W / 2 + Math.sin(u * 8.2 + 2.2) * (14 + 132 * (1 - u) ** 1.15), y: 44 + (H - 66) * z, r: 1.6 + 5.4 * z }; }, way = Array.from({ length: E * 5 + 1 }, (_, j) => C(j / E / 5));
    // Only the last three runs behind you are on it, so that today is always near
    const from = Math.max(0, i - 3), l = list.slice(from), me = i - from, N = l.length;
    const put = gap => { const out = [way[0]]; let went = 0; for (let j = 1; j < way.length && out.length < N; j++) { went += Math.hypot(way[j].x - way[j - 1].x, way[j].y - way[j - 1].y); const k = out.length - 1; if (went >= way[j].r * gap + (k === me || k === me - 1 ? 17 : 0)) { out.push(way[j]); went = 0; } } return out; };
    let lo = .2, hi = 60; for (let j = 0; j < 24; j++) { const mid = (lo + hi) / 2; put(mid).length < N ? hi = mid : lo = mid; }
    const at = put(lo), t = at[me], e = at[N - 1], up = at[me + 1];
    const dots = l.map((x, k) => k === me || k === N - 1 ? "" : `<circle cx="${r1(at[k].x)}" cy="${r1(at[k].y)}" r="${r1(at[k].r)}" style="fill:${k < me ? x.c : `color-mix(in srgb, ${x.c} ${k === me + 1 ? 75 : 42}%, var(--paper))`}"/>`).join("");
    const left = up.x > 190, mid = Math.max(90, Math.min(W - 90, e.x));
    return `<svg class="road" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(next)}. ${esc(end)}, ${esc(far)}">${dots}<circle cx="${r1(e.x)}" cy="${r1(e.y)}" r="5.5" style="fill:${l[N - 1].c}"/>${word(mid, e.y - 28, esc(end), { to: "middle", color: INK, bold: true })}${word(mid, e.y - 13, esc(far), { to: "middle" })}<circle cx="${r1(t.x)}" cy="${r1(t.y)}" r="16" style="fill:${l[me].c}"/><path class="ok" d="M${r1(t.x - 6)} ${r1(t.y + .5)}l4.300 4.300l8 -9"/>${word(left ? up.x - 4 : up.x + 18, up.y + (left ? 26 : 4), esc(next), { to: left ? "end" : "start" })}</svg>`;
  }
  const bar = (x0, x1, top, low, style) => { const a = x0 + Math.min(1, (x1 - x0) * .15), b = x1 - Math.min(1, (x1 - x0) * .15), r = Math.max(0, Math.min(3, (b - a) / 2, low - top)); return `<path d="M${r1(a)} ${r1(low)}V${r1(top + r)}Q${r1(a)} ${r1(top)} ${r1(a + r)} ${r1(top)}H${r1(b - r)}Q${r1(b)} ${r1(top)} ${r1(b)} ${r1(top + r)}V${r1(low)}Z" style="${style}"/>`; };
  // The line goes on, level, from its first and last point to the edges
  const line = (l, X, Y, x0, x1, color) => l.length < 2 ? "" : `<path class="line" d="${Chart.curve([[x0, Y(l[0][1])], ...l.map(([k, v]) => [X(k), Y(v)]), [x1, Y(l.at(-1)[1])]])}" style="stroke:${color}"/>`;
  const dot = (x, y) => `<circle cx="${r1(x)}" cy="${r1(y)}" r="5"/>`, finger = (x, y0, y1) => `<path class="finger" d="M${r1(x)} ${y0}V${r1(y1)}"/>`;
  // Along the foot: a few km, or the one under your finger
  function foot(c, X, y, W, on) {
    if (on) { const t = on.name, half = t.length * 3.9, x = X((on.from + on.to) / 2); return word(Math.max(half, Math.min(W - half, x)), y, t, { to: "middle", color: INK, bold: true }); }
    const step = c.km <= 1.5 ? .5 : c.km <= 6.5 ? 1 : c.km <= 12.5 ? 2 : c.km <= 32 ? 5 : 10, l = [];
    for (let k = step, first = true; k <= c.km + .05; k += step, first = false) l.push(word(Math.min(X(k), W - 4), y, first ? `${k} km` : k, { to: "middle" }));
    return l.join("");
  }
  const at = (l, x) => l.reduce((a, p) => Math.abs(p[0] - x) < Math.abs(a[0] - x) ? p : a);

  // Each of the five zones has its own color, from easy to hard, for pace and for heart rate alike
  const tint = i => Chart.shade(i / 4);
  // Colors a line by the zone it is in: the color changes at the height where a zone ends
  function zoned(id, tops, Y, H) {
    const at = [H, ...tops.map(Y), 0]; let out = "";
    for (let i = 4; i >= 0; i--) if (at[i] - at[i + 1] > .01) out += [at[i + 1], at[i]].map(y => `<stop offset="${(y / H).toFixed(4)}" style="stop-color:${tint(i)}"/>`).join("");
    return `<defs><linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="0" x2="0" y1="0" y2="${r1(H)}">${out}</linearGradient></defs>`;
  }

  // The run page: pace in bars with its numbers on the left, heart rate as a line with its own on the right, and the hills under them. A last bit of a km is never higher than the fastest whole one. The bars are mirrored faintly below, and less where there are hills. Both are colored by zone.
  const paint = {
    run(c, W, i) {
      const more = c.hills ? 19 : 30, H = Math.max(120, Math.min(210, innerHeight - (c.hills ? 560 : 490))) - (innerHeight < 740 ? more : 0), on = c.bars[i], x0 = 38, x1 = W - (c.heart.length ? 40 : c.hills ? 44 : 0), X = k => x0 + k / c.km * (x1 - x0), top = 28, low = top + H + 8, hill = c.hills && c.hills.h, M = hill ? 28 : 34, whole = c.bars.filter(b => !b.bit);
      const plan = c.against ? c.plan : [], P = scale([...whole.map(b => b.pace), ...plan.map(b => b.sec)], top, H, { down: true, few: 60, steps: [10, 15, 30, 60, 120, 240], most: 5 }), h = c.heart.length > 1 && scale(c.heart.map(p => p[1]), top, H, { few: 30, steps: [5, 10, 20, 50], most: 4 });
      // The numbers beside the heart rate are where its zones end, so that a color means something
      const ends = h && c.tops ? c.tops.filter(t => h.Y(t) > top + 1 && h.Y(t) < top + H - 1) : [], beats = h && (ends.length > 1 ? ends : h.marks);
      const mid = on && X((on.from + on.to) / 2), beat = on && h && at(c.heart, (on.from + on.to) / 2)[1], lo = hill && Math.min(...hill), hi = hill && Math.max(...hill), y2 = low + (hill ? 77 : 58), Z = v => y2 - 4 - (v - lo) / Math.max(20, hi - lo) * 40, up = on && hill && hill[Math.round((on.from + on.to) / 2 / c.km * (hill.length - 1))], end = hill ? y2 : low + M - 4, tall = b => Math.max(P.peak, P.Y(b.pace)), hue = b => c.paces ? tint(Plan.zoneOfPace(b.pace, c.paces)) : SOFT, shown = (b, rest) => on ? b === on ? .8 : .18 : rest;
      // Beside your pace stands the planned one: for the km under your finger, for the hard part of a run in blocks, or for all of it
      const hard = plan.length && c.hard ? plan.filter(b => b.main) : [], over_ = hard.length ? hard : plan, sum = (l, f) => l.reduce((a, b) => a + f(b), 0), part = (b, q) => Math.max(0, Math.min(b.to, q.to) - Math.max(b.from, q.from));
      const own = on ? on.pace : hard.length ? sum(c.bars, b => sum(hard, q => part(b, q)) * b.pace) / sum(hard, q => q.to - q.from) : c.pace, aim = on ? plan.find(q => (on.from + on.to) / 2 >= q.from && (on.from + on.to) / 2 < q.to)?.sec : over_.length && sum(over_, q => (q.to - q.from) * q.sec) / sum(over_, q => q.to - q.from);
      return [end + 20, `<text x="0" y="12"><tspan class="strong">${c.say(own)}</tspan><tspan dx="5">${!on && hard.length ? "hard part" : "pace"}</tspan>${aim ? `<tspan dx="10" class="strong aim">${c.say(aim)}</tspan><tspan dx="5">planned</tspan>` : ""}</text>${h ? `<text x="${W}" y="12" text-anchor="end">heart<tspan dx="5" class="strong">${Math.round(on ? beat : c.beat)}</tspan></text>` : ""}
        ${P.marks.map(v => word(0, P.Y(v) + 4, c.say(v))).join("")}${h ? beats.map(v => word(W, h.Y(v) + 4, v, { to: "end" })).join("") : ""}
        ${c.bars.map(b => bar(X(b.from), X(b.to), tall(b), low, `fill:${hue(b)};opacity:${shown(b, .36)}`)).join("")}${plan.length ? `<path class="aimed" d="${plan.map(q => `M${r1(X(q.from) + 2)} ${r1(P.Y(q.sec))}H${r1(X(q.to) - 2)}`).join("")}"/>` : ""}
        <defs><linearGradient id="fade" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".45"/><stop offset=".9" stop-color="#fff" stop-opacity="0"/></linearGradient><mask id="mirror" maskUnits="userSpaceOnUse" x="0" y="${low}" width="${W}" height="${M}"><rect x="0" y="${low}" width="${W}" height="${M}" fill="url(#fade)"/></mask></defs><g class="mirror" mask="url(#mirror)">${c.bars.map(b => { const w = X(b.to) - X(b.from), g = Math.min(1, w * .15); return `<rect x="${r1(X(b.from) + g)}" y="${r1(low + 3)}" width="${r1(w - 2 * g)}" height="${r1((low - tall(b)) * M / 160)}" style="fill:${hue(b)};opacity:${shown(b, .42)}"/>`; }).join("")}</g>
        ${hill ? `<path class="land" d="M${x0} ${y2}${hill.map((v, n) => `L${r1(X(n / (hill.length - 1) * c.km))} ${r1(Z(v))}`).join("")}L${r1(x1)} ${y2}Z"/>${word(W, y2 - 4, on ? `${Math.round(up)} m` : `↑ ${c.hills.up}`, { to: "end", ...(on && { color: INK, bold: true }) })}` : ""}
        ${h && c.tops ? zoned("beats", c.tops, h.Y, low) + line(c.heart, X, h.Y, x0, x1, "url(#beats)").replace('class="line"', 'class="line beats"') : h ? line(c.heart, X, h.Y, x0, x1, `color-mix(in srgb, ${INK} 72%, var(--paper))`) : ""}
        ${on ? finger(mid, top - 6, end) + dot(mid, tall(on)) + (h ? dot(mid, h.Y(beat)) : "") + (hill ? dot(mid, Z(up)) : "") : ""}${foot(c, X, end + 15, W, on && { ...on, name: [on.name, c.paces && Plan.PACES[Plan.zoneOfPace(on.pace, c.paces)], beat && c.tops && `zone ${Plan.zoneOfHeart(Math.round(beat), c.tops) + 1}`].filter(Boolean).join(", ") })}`];
    },
    // Minutes in each of the five zones
    zones(c, W) {
      const H = 64, w = W / 5, most = Math.max(...c.list), first = c.list.indexOf(most), low = 40 + H;
      return [low + 38, `<text x="0" y="12" class="strong">${c.title}</text>` + c.list.map((s, i) => {
        const x = i * w + w / 2, h = Math.max(2, s / most * H), big = i === first, m = Math.round(s / 60);
        return `<rect x="${r1(i * w + 2)}" y="${r1(low - h)}" width="${r1(w - 4)}" height="${r1(h)}" rx="${Math.min(3, h / 2)}" style="fill:${tint(i)};opacity:${big ? .8 : .4}"/>${word(x, low - h - 7, big ? `${m} min` : m, { to: "middle", ...(big && { color: INK, bold: true }) })}${word(x, low + 17, c.names[i], { to: "middle", color: INK })}${word(x, low + 32, c.ends[i], { to: "middle" })}`;
      }).join("")];
    },
    // VO2 max after each run that has one, up to this run
    vo2(c, W) {
      const H = 56, top = 27, x0 = 36, low = top + H, s = scale(c.list.map(r => r.vo2), top, H, { few: 2, steps: [1, 2, 5, 10] }), t = r => +Plan.at(r.day), a = t(c.list[0]), b = t(c.list.at(-1)), X = r => b > a ? x0 + 6 + (t(r) - a) / (b - a) * (W - x0 - 12) : W - 6, color = "var(--m-steps)", p = c.list.map(r => [X(r), s.Y(r.vo2)]);
      return [low + 20, `<text x="0" y="12" class="strong" style="fill:${color}">vo2 max</text><text x="${W}" y="12" text-anchor="end"><tspan class="strong">${c.list.at(-1).vo2.toFixed(1)}</tspan>${c.old ? `<tspan dx="4">on ${c.old}</tspan>` : ""}</text>${s.marks.map(m => `<path class="rule" d="M${x0} ${r1(s.Y(m))}H${W}"/>` + word(0, s.Y(m) + 4, m)).join("")}
        ${p.length > 1 ? `<path class="line" d="M${p.map(q => q.map(r1).join(" ")).join("L")}" style="stroke:${color}"/>` : ""}${p.map((q, i) => i === p.length - 1 ? dot(...q) : `<circle class="past" cx="${r1(q[0])}" cy="${r1(q[1])}" r="2.5" style="fill:${color}"/>`).join("")}${b > a ? word(x0, low + 15, c.from) : ""}${word(W, low + 15, c.to, { to: "end" })}`];
    },
    // One graph for each measurement. The bar is the average for the km, and the line is what happened within it. How you moved has a tone for each, and pace and heart rate the colors of their zones.
    moved(c, W, i) {
      const on = c.bars[i], H = Math.max(50, Math.min(74, (innerHeight - 330) / c.rows.length - 41)), x0 = 36, X = k => x0 + k / c.km * (W - x0); let y = 0, out = "", dots = "";
      for (const q of c.rows) {
        const top = y + 21, low = top + H, v = b => b[q.key], head = (value, unit, color) => `<text x="0" y="${r1(y + 12)}" class="strong" style="fill:${color}">${q.title}</text><text x="${W}" y="${r1(y + 12)}" text-anchor="end"><tspan class="strong">${value}</tspan><tspan dx="4">${unit}</tspan></text>`;
        if (q.hills) {
          const h = q.hills.h, s = scale(h, top, H - 8, { few: 20, steps: [5, 10, 20, 50, 100, 200], most: H < 60 ? 2 : 3 }), mid = on && (on.from + on.to) / 2, up = on && h[Math.round(mid / c.km * (h.length - 1))];
          out += head(on ? Math.round(up) : `↑ ${q.hills.up}`, "m", INK) + `${s.marks.map(m => `<path class="rule" d="M${x0} ${r1(s.Y(m))}H${W}"/>` + word(0, s.Y(m) + 4, m)).join("")}<path class="land" d="M${x0} ${r1(low)}${h.map((m, n) => `L${r1(X(n / (h.length - 1) * c.km))} ${r1(s.Y(m))}`).join("")}L${W} ${r1(low)}Z"/>`;
          if (on) dots += dot(X(mid), s.Y(up));
          y = low + 20; continue;
        }
        const s = scale([...c.bars.filter(b => !b.bit && v(b) > 0).map(v), ...q.line.filter(p => p[0] < (c.bars.at(-1).bit ? c.bars.at(-1).from : c.km)).map(p => p[1])], top, H - 8, { down: q.down, few: q.few, steps: q.steps, most: H < 60 ? 2 : 3 }), color = q.zone ? INK : `var(--m-${q.key})`, fill = b => q.zone ? q.zone(v(b)) : color, full = q.zone ? [.8, .18, .36] : [.5, .14, .2];
        out += `${head(on ? v(on) > 0 ? q.say(v(on)) : "–" : q.value, q.unit, color)}
          ${s.marks.map(m => `<path class="rule" d="M${x0} ${r1(s.Y(m))}H${W}"/>` + word(0, s.Y(m) + 4, q.mark ? q.mark(m) : +m.toFixed(2))).join("")}${c.bars.filter(b => v(b) > 0).map(b => bar(X(b.from), X(b.to), s.Y(v(b)), low, `fill:${fill(b)};opacity:${on ? b === on ? full[0] : full[1] : full[2]}`)).join("")}${q.tops ? zoned("beats", q.tops, s.Y, low) : ""}${line(q.line, X, s.Y, x0, W, q.tops ? "url(#beats)" : q.zone ? `color-mix(in srgb, ${INK} 72%, var(--paper))` : color)}`;
        if (on && v(on) > 0) dots += dot(X((on.from + on.to) / 2), s.Y(v(on)));
        y = low + 20;
      }
      return [y + 2, out + (on ? finger(X((on.from + on.to) / 2), 20, y - 20) + dots : "") + foot(c, X, y - 2, W, on)];
    },
    // Trends: a bar is a day, a week, a month or a quarter. Pace and heart rate as on the run page, and the rest small under it.
    trends(c, W, i) {
      const on = c.bars[i], small = c.rows.length, free = innerHeight - 560 - (c.weighed ? 52 : 0), h = Math.max(34, Math.min(56, free * .2)), x0 = 38, x1 = W - 38, X = k => x0 + k / c.km * (x1 - x0); let y = 0, out = "", dots = "";
      if (c.pace) {
        const H = Math.max(84, Math.min(190, free * .6)), top = 28, low = top + H + 8, v = k => c.bars.filter(b => b[k] > 0), P = scale(v("pace").map(b => b.pace), top, H, { down: true, few: 40, steps: [10, 15, 30, 60, 120, 240], most: 4 }), B = v("heart").length && scale(v("heart").map(b => b.heart), top, H, { few: 20, steps: [5, 10, 20, 50], most: 4 });
        const pace = on ? on.pace : c.pace, beat = on ? on.heart : c.beat;
        out += `<g class="tops"><text x="0" y="12"><tspan class="strong">${pace ? c.say(pace) : "–"}</tspan><tspan dx="5">pace</tspan></text>${B ? `<text x="${W}" y="12" text-anchor="end">heart<tspan dx="5" class="strong">${beat ? Math.round(beat) : "–"}</tspan></text>` : ""}</g>
          ${P.marks.map(m => word(0, P.Y(m) + 4, c.say(m))).join("")}${B ? B.marks.map(m => word(W, B.Y(m) + 4, m, { to: "end" })).join("") : ""}
          ${v("pace").map(b => bar(X(b.from), X(b.to), P.Y(b.pace), low, `fill:${c.grade ? Chart.shade(c.grade(b.pace)) : SOFT};opacity:${on ? b === on ? 1 : .22 : .42}`)).join("")}
          ${B ? through(v("heart").map(b => [X((b.from + b.to) / 2), B.Y(b.heart)]), `color-mix(in srgb, ${INK} 72%, var(--paper))`) : ""}`;
        if (on?.pace) dots += dot(X(i + .5), P.Y(on.pace)); if (on?.heart && B) dots += dot(X(i + .5), B.Y(on.heart));
        y = low + 20;
      }
      const top0 = c.pace ? 22 : 20;
      for (const q of c.rows) { const [low, drawn, d] = strip(c, q, y, h, X, x0, x1, W, on); out += drawn; dots += d; y = low + 20; }
      return [y + 2, out + (on ? finger(X(i + .5), top0, y - 20) + dots : "") + under(c, X, y - 2, W, on)];
    },
    // A run that is still to come: as wide as each block lasts, and as high as it is fast
    planned(c, W, i) {
      const on = c.bars[i], now = on || c.main, X = m => m / c.km * W, low = 30 + c.h, mid = on && X((on.from + on.to) / 2), step = [5, 10, 20, 30, 60].find(s => c.km / s < 6) || 60, marks = [];
      for (let m = step; X(m) < W - 42; m += step) marks.push(word(X(m), low + 18, marks.length ? m : m + " min", { to: "middle" }));
      const top = c.guess ? `<tspan>${c.how}</tspan>` : !now.pace && !now.kph ? "<tspan>by feel</tspan>" : `${now.pace || !now.kph ? `<tspan class="strong">${now.pace || "–"}</tspan><tspan dx="5">pace</tspan>` : ""}${now.kph ? `<tspan dx="${now.pace ? 12 : 0}" class="strong">${now.kph}</tspan><tspan dx="5">kph</tspan>` : ""}`, half = on && on.name.length * 3.9;
      return [low + 24, `<text x="0" y="12">${top}</text>${c.up ? `<text x="${W}" y="12" text-anchor="end">heart up to<tspan dx="5" class="strong">${c.up}</tspan></text>` : ""}
        ${c.bars.map(b => bar(X(b.from), X(b.to), low - b.lift * c.h, low, `fill:${b.color ? `var(--${b.color})` : SOFT};opacity:${on ? b === on ? 1 : .2 : b.walk ? .28 : .5}`)).join("")}
        ${on ? finger(mid, 22, low) + word(Math.max(half, Math.min(W - half, mid)), low + 18, on.name, { to: "middle", color: INK, bold: true }) : marks.join("") + word(W, low + 18, Math.round(c.km), { to: "end" })}`];
    },
    weight(c, W, i) {
      const on = c.bars[i], x0 = 38, x1 = W - 38, X = k => x0 + k / c.km * (x1 - x0), [low, out, d] = strip(c, c.rows[0], 0, 34, X, x0, x1, W - 34, on);
      return [low + 2, out + (on ? finger(X(i + .5), 20, low) + d : "")];
    }
  };
  // One small graph: the bar is the average, and the line is the same, calmed by its neighbours
  function strip(c, q, y, h, X, x0, x1, W, on) {
    const l = c.bars.filter(b => b[q.key] > 0), v = b => b[q.key], top = y + 25, low = y + 21 + h, s = scale(l.map(v), top, h - 9, { few: q.few, steps: q.steps, most: 2 }), color = `var(--m-${q.key})`, now = on ? v(on) : q.value;
    return [low, `<text x="0" y="${r1(y + 12)}" class="strong" style="fill:${color}">${q.title}</text><text x="${W}" y="${r1(y + 12)}" text-anchor="end"><tspan class="strong">${now ? q.say(now) : "–"}</tspan><tspan dx="4">${q.unit}</tspan></text>
      ${s.marks.map(m => `<path class="rule" d="M${x0} ${r1(s.Y(m))}H${x1}"/>` + word(0, s.Y(m) + 4, q.mark ? q.mark(m) : +m.toFixed(1))).join("")}${l.map(b => bar(X(b.from), X(b.to), s.Y(v(b)), low, `fill:${color};opacity:${on ? b === on ? .5 : .14 : .2}`)).join("")}
      ${through(l.map((b, n) => { const k = l.slice(Math.max(0, n - 1), n + 2); return [X((b.from + b.to) / 2), s.Y(q.key === "weight" ? v(b) : k.reduce((a, z) => a + v(z), 0) / k.length)]; }), color)}`, on && v(on) > 0 ? dot(X((on.from + on.to) / 2), s.Y(v(on))) : ""];
  }
  // A line from its first point to its last. A single one is a dot.
  const through = (p, color) => p.length > 1 ? `<path class="line" d="${Chart.curve(p)}" style="stroke:${color}"/>` : p.map(q => `<path class="line" d="M${r1(q[0])} ${r1(q[1])}h.01" style="stroke:${color};stroke-width:5"/>`).join("");
  // When it was: every month with its letter, or about four of the others
  function under(c, X, y, W, on) {
    if (on) { const half = on.name.length * 3.9, x = X((on.from + on.to) / 2); return word(Math.max(half, Math.min(W - half, x)), y, on.name, { to: "middle", color: INK, bold: true }); }
    const n = c.bars.length, by = c.every ? 1 : Math.max(1, Math.ceil(n / 4)), l = []; let was = "";
    for (let i = n - 1; i >= 0; i -= by) { const t = c.label(c.bars[i]); if (c.years && t === was) continue; was = t; l.push(word(Math.min(W - 18, X(i + .5)), y, t, { to: "middle" })); }
    return l.join("");
  }
  const wide = () => { const a = document.getElementById("app"), s = getComputedStyle(a); return a.clientWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight); };
  const svg = (c, W, i) => { const [h, inside] = paint[c.as](c, W, i); return `<svg width="${W}" height="${Math.round(h)}" viewBox="0 0 ${W} ${Math.round(h)}" aria-hidden="true">${inside}</svg>`; };
  function put(c, label) { const key = c.as + (c.key || ""); kept[key] = c; return `<div class="chart ran-graph${c.bars ? "" : " still"}" data-ran="${key}" role="img" aria-label="${esc(label)}">${svg(c, wide())}</div>`; }

  // say(seconds): a pace in words. paces: where the pace zones end.
  // plan: the blocks it was planned as, with the day's own sizes. They lie over the bars once you ask for them.
  function graph(run, { say, paces, plan, against }) {
    const l = bars(run); if (!l.length || !(run.km > 0)) return "";
    const heart = l.length > 7 ? l.filter(b => b.heart).map(b => [(b.from + b.to) / 2, b.heart]) : fine(run, 2, l, "heart"), p = l.map(b => b.pace);
    return put({ as: "run", plan: plan ? follow(plan.blocks, l, run.km, plan.x) : [], hard: !!plan && plan.x.kind !== "easy" && (!!plan.x.reps || !!plan.x.parts?.n || plan.x.kind === "test"), against, bars: l, km: run.km, heart: heart.length > 1 ? heart : [], hills: !run.tread && run.hills?.h?.length > 1 ? run.hills : null, pace: run.s / run.km, beat: run.hr || heart.reduce((a, x) => a + x[1], 0) / (heart.length || 1), say, paces, tops: run.zones?.top }, `pace from ${say(Math.max(...p))} to ${say(Math.min(...p))} per km${run.hr ? `, heart rate ${run.hr} on average` : ""}`);
  }
  // Seconds in each pace zone, from the watch's finer data, or else km by km. The distance is the run's own.
  function paced(run, paces) {
    const t = (run.track || []).length > 2 ? run.track : bars(run).map(b => [(b.to - b.from) * 1000, (b.to - b.from) * b.pace]), sum = t.reduce((a, x) => a + x[0], 0), out = [0, 0, 0, 0, 0];
    if (paces && sum > 0) for (const [m, s] of t) if (m > 0 && s > 0) out[Plan.zoneOfPace(s / (m / sum * run.km), paces)] += s;
    return out.some(Boolean) ? out : null;
  }
  // Time in the zones of heart rate and of pace, and VO2 max. Nothing for what the run doesn't have.
  // all: every run, for the VO2 max before this one. when(day): a date in words, and month(day) a month.
  function zones(run, { say, paces, all, when, month }) {
    const z = run.zones, p = paced(run, paces), told = l => l.map(s => Math.round(s / 60)).join(", "), v = all.filter(r => r.vo2 > 0 && (r.day < run.day || r.id === run.id)).sort((a, b) => a.day < b.day ? -1 : 1), last = v.at(-1);
    return (z?.s.some(Boolean) ? put({ as: "zones", key: "heart", title: "heart rate zones", list: z.s, names: [1, 2, 3, 4, 5].map(n => "zone " + n), ends: [...z.top.map(t => "to " + t), "over " + z.top[3]] }, `minutes in heart rate zones 1 to 5: ${told(z.s)}`) : "")
      + (p ? put({ as: "zones", key: "pace", title: "pace zones", list: p, names: Plan.PACES, ends: [...paces.map(s => say(s) + "+"), "faster"] }, `minutes at each pace, ${Plan.PACES.join(", ")}: ${told(p)}`) : "")
      + (last ? put({ as: "vo2", list: v, old: last.id === run.id ? "" : when(last.day), from: month(v[0].day), to: month(last.day) }, `VO2 max ${last.vo2}`) : "");
  }
  const detailed = (run, paces) => !!(moves(run).length || run.zones || paced(run, paces));
  // Indoors the distance is only a guess until you say what the treadmill said, and so would the stride be
  function moves(run) {
    // Bars and line come from the same data, since the watch counts the steps of a lap a little differently than along the way
    const far = { km: run.km, track: (run.track || []).map(x => [x[0], x[3] > 0 ? x[0] / (x[1] / 60 * x[3]) : 0]) };
    const l = bars(run).map(b => ({ ...b, steps: over(run, 3, b) || b.steps, stride: over(far, 1, b) || b.stride, bounce: over(run, 4, b), ground: over(run, 5, b) })); if (!l.length) return [];
    const some = k => l.some(b => b[k] > 0);
    return [some("steps") && { key: "steps", title: "steps", unit: "a minute", value: run.spm, say: Math.round, line: fine(run, 3, l, "steps"), few: 20, steps: [5, 10, 20, 50] },
      some("stride") && !(run.tread && !run.fixed) && { key: "stride", title: "stride", unit: "m", value: (run.stride || run.km * 1000 / (run.s / 60 * run.spm)).toFixed(2), say: v => v.toFixed(2), line: fine(far, 1, l, "stride"), few: .15, steps: [.05, .1, .2, .5] },
      some("bounce") && { key: "bounce", title: "bounce", unit: "cm", value: run.bounce, say: v => v.toFixed(1), line: fine(run, 4, l, "bounce"), few: 2, steps: [1, 2, 5] },
      some("ground") && { key: "ground", title: "on the ground", unit: "ms", value: run.ground, say: Math.round, line: fine(run, 5, l, "ground"), few: 40, steps: [10, 20, 25, 50, 100] }].filter(Boolean).map(q => ({ ...q, bars: l }));
  }
  // The run itself, for the page with all graphs: pace, heart rate and elevation, each in a graph of its own
  function went(run, { say, paces }) {
    const l = bars(run); if (!l.length || !(run.km > 0)) return "";
    const sum = (run.track || []).reduce((a, x) => a + x[0], 0), fast = { km: run.km, track: (run.track || []).map(x => [x[0], Math.min(900, x[1] / (x[0] / sum * run.km))]) }, tops = run.zones?.top;
    const rows = [{ key: "pace", title: "pace", unit: "per km", value: say(run.s / run.km), say, mark: say, down: true, line: fine(fast, 1, l, "pace"), few: 60, steps: [10, 15, 30, 60, 120, 240], zone: v => paces ? tint(Plan.zoneOfPace(v, paces)) : SOFT },
      l.some(b => b.heart) && { key: "heart", title: "heart rate", unit: "a minute", value: run.hr || Math.round(l.reduce((a, b) => a + b.heart, 0) / l.length), say: Math.round, line: fine(run, 2, l, "heart"), few: 30, steps: [5, 10, 20, 50], tops, zone: v => tops ? tint(Plan.zoneOfHeart(Math.round(v), tops)) : SOFT },
      !run.tread && run.hills?.h?.length > 1 && { title: "elevation", value: run.hills.up, unit: "m up", hills: run.hills }].filter(Boolean);
    return put({ as: "moved", key: "went", bars: l, km: run.km, rows }, rows.map(q => `${q.title} ${q.value} ${q.unit}`).join(", "));
  }
  function moved(run) { const rows = moves(run); return rows.length ? put({ as: "moved", bars: rows[0].bars, km: run.km, rows }, rows.map(q => `${q.title} ${q.value} ${q.unit}`).join(", ")) : ""; }

  // blocks: from the guide. up: the heart rate to stay under. how: what to say while the paces are only a guess.
  function planned(blocks, { up, how, guess, rows }) {
    let at = 0; const l = blocks.map(b => ({ ...b, from: at, to: at += b.min }));
    return put({ as: "planned", bars: l, km: at, main: l.find(b => b.main) || l[0], up, how, guess, h: Math.max(64, Math.min(150, innerHeight - 490 - rows * 30)) }, `about ${Math.round(at)} minutes: ${[...new Set(l.map(b => b.name))].join(", ")}`);
  }

  function trends(c, { say, slept, grade }) {
    const some = (k, n = 1) => c.bars.filter(b => b[k] > 0).length >= n, base = { bars: c.bars, km: c.bars.length, label: c.label, every: c.every, years: c.years };
    const rows = [some("steps") && { key: "steps", title: "steps", unit: "a minute", value: c.steps, say: Math.round, few: 12, steps: [5, 10, 20, 50] }, some("sleep") && { key: "sleep", title: "sleep", unit: "a night", value: c.sleep, say: slept, mark: m => +(m / 60).toFixed(1) + "h", few: 90, steps: [30, 60, 120, 240] }].filter(Boolean), weighed = some("weight", 2);
    return { main: some("pace") || rows.length ? put({ ...base, as: "trends", rows, weighed, pace: c.pace, beat: c.beat, say, grade }, [c.pace && `pace ${say(c.pace)} per km`, c.beat && `heart rate ${Math.round(c.beat)}`, ...rows.map(q => `${q.title} ${q.say(q.value)} ${q.unit}`)].filter(Boolean).join(", ") + ", on average") : "",
      weight: weighed ? put({ ...base, as: "weight", rows: [{ key: "weight", title: "weight", unit: "kg", value: c.weight, say: v => v.toFixed(1), few: 6, steps: [2, 5, 10] }] }, `weight ${c.weight.toFixed(1)} kg, average of four weeks`) : "" };
  }

  // A finger reads the bar it is on. Only the drawing inside changes, never the box that the finger is on, or the phone would lose the touch.
  function read(e) {
    const box = e.target.closest?.("[data-ran]"), c = box && kept[box.dataset.ran]; if (!c?.bars) return;
    const W = wide(), x0 = c.as === "planned" ? 0 : c.as === "moved" ? 36 : 38, x1 = c.as === "run" ? W - (c.heart.length ? 40 : c.hills ? 44 : 0) : /^(moved|planned)$/.test(c.as) ? W : W - 38, k = (e.clientX - box.getBoundingClientRect().left - x0) / (x1 - x0) * c.km, n = c.bars.findIndex(b => k < b.to), i = n < 0 ? c.bars.length - 1 : n;
    if (box.dataset.on !== String(i)) for (const b of beside(c)) { b.dataset.on = i; b.innerHTML = svg(kept[b.dataset.ran], W, i); }
  }
  // Graphs over the same bars are read together
  const beside = c => [...document.querySelectorAll("[data-ran]")].filter(b => kept[b.dataset.ran].bars === c.bars);
  const rest = box => { const c = kept[box.dataset.ran]; if (c) { delete box.dataset.on; box.innerHTML = svg(c, wide()); } };
  // Shows the plan over the run that is on the page, or takes it away
  const against = on => { const box = document.querySelector("[data-ran=run]"); if (box) { kept.run.against = on; rest(box); } }, hasPlan = () => !!kept.run?.plan.length;
  addEventListener("pointerdown", read); addEventListener("pointermove", read);
  document.addEventListener("pointerout", e => { const box = e.target.closest?.("[data-ran]"); if (box && kept[box.dataset.ran]?.bars && !box.contains(e.relatedTarget)) beside(kept[box.dataset.ran]).forEach(rest); });
  addEventListener("resize", () => document.querySelectorAll("[data-ran]").forEach(rest));
  return { sun, sky, height, road, graph, went, moved, moves, zones, detailed, trends, planned, against, hasPlan };
})();
