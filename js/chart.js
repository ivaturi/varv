// Graphs, and the value under your finger: small ones with one measurement each, and one for a run where you pick the lines. No numbers are made up between the points.
const Chart = (() => {
  const store = {}, esc = t => String(t).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
  // The color of lap i of n: from green through yellow to coral, so that they come in order
  const tint = (i, n) => { const t = n > 1 ? i / (n - 1) * 2 : 0; return t <= 1 ? `color-mix(in oklab, var(--long) ${Math.round(t * 100)}%, var(--easy))` : `color-mix(in oklab, var(--hard) ${Math.round((t - 1) * 100)}%, var(--long))`; };
  const slopes = p => { const d = p.slice(1).map((q, i) => (q[1] - p[i][1]) / (q[0] - p[i][0] || 1e-6)); return p.map((_, i) => i === 0 ? d[0] : i === p.length - 1 ? d.at(-1) : d[i - 1] * d[i] <= 0 ? 0 : 2 * d[i - 1] * d[i] / (d[i - 1] + d[i])); };
  // How high that curve is at x
  function height(p, x) {
    const i = Math.max(0, Math.min(p.length - 2, p.findIndex(q => q[0] >= x) - 1)), a = p[i], b = p[i + 1], m = slopes(p), h = b[0] - a[0] || 1e-6, t = (x - a[0]) / h;
    return (2 * t ** 3 - 3 * t ** 2 + 1) * a[1] + (t ** 3 - 2 * t ** 2 + t) * h * m[i] + (3 * t ** 2 - 2 * t ** 3) * b[1] + (t ** 3 - t ** 2) * h * m[i + 1];
  }
  // A soft curve through the points that never swings past them.
  function curve(p) {
    if (p.length < 3) return p.map((q, i) => (i ? "L" : "M") + q[0].toFixed(2) + " " + q[1].toFixed(2)).join("");
    const m = slopes(p);
    return `M${p[0][0].toFixed(2)} ${p[0][1].toFixed(2)}` + p.slice(1).map((q, i) => { const a = p[i], h = (q[0] - a[0]) / 3; return `C${(a[0] + h).toFixed(2)} ${(a[1] + m[i] * h).toFixed(2)} ${(q[0] - h).toFixed(2)} ${(q[1] - m[i + 1] * h).toFixed(2)} ${q[0].toFixed(2)} ${q[1].toFixed(2)}`; }).join("");
  }
  // Each value averaged with its neighbours, for measurements that come in coarse steps.
  const soften = l => l.map((q, i) => { let s = 0, w = 0; for (let k = -2; k <= 2; k++) { const n = l[i + k], f = 3 - Math.abs(k); if (n?.y > 0) { s += n.y * f; w += f; } } return q.y > 0 ? { ...q, y: s / w } : q; });
  // points: [{ x, y, at }], where `at` says when or where. span is the smallest range shown, so that a small wobble doesn't look like a cliff.
  // marks: where a lap ended. A thin upright line stands there, and each lap of the curve has a color of its own.
  // gap: the points are runs. Each gets a faint dot, and the line is the average of the last four. It breaks where two runs are further apart than this.
  // any: heights can be zero or below. climbs: [from, to] on the x axis, each filled and in the color of hard work.
  function draw(id, { title, points, fmt = String, down, span = 0, line, bars, note, value, sub, gap, soft, marks = [], any, climbs = [] }) {
    const p = (soft ? soften(points) : points).filter(q => q.y != null && isFinite(q.y) && (bars || any || q.y > 0));
    if (p.length < 2) return "";
    let lo = bars ? 0 : Math.min(...p.map(q => q.y)), hi = Math.max(...p.map(q => q.y), bars ? 1 : -Infinity);
    if (hi - lo < span) { const mid = (hi + lo) / 2; lo = mid - span / 2; hi = mid + span / 2; }
    const x0 = p[0].x, x1 = p.at(-1).x, w = bars ? 100 / p.length : 0, X = (q, i) => bars ? (i + .5) * w : x1 > x0 ? (q.x - x0) / (x1 - x0) * 100 : 50, Y = y => { const f = (y - lo) / (hi - lo || 1); return bars ? 100 - f * 100 : 4 + (down ? f : 1 - f) * 92; };
    const xy = p.map((q, i) => ({ ...q, px: X(q, i), py: Y(q.y) })), shown = value ?? fmt(p.at(-1).y), under = sub ?? p.at(-1).at;
    // The runs in stretches without a long break, each with its running average
    const parts = []; xy.forEach((q, i) => { if (!i || gap && q.x - xy[i - 1].x > gap) parts.push([]); parts.at(-1).push(q); });
    const line2 = bars ? "" : gap ? `<path class="dots" d="${xy.map(q => `M${q.px.toFixed(2)} ${q.py.toFixed(2)}h0`).join("")}"/>` + parts.filter(l => l.length > 4).map(l => `<path d="${curve(l.map((q, i) => { const k = l.slice(Math.max(0, i - 3), i + 1); return [q.px, k.reduce((a, z) => a + z.py, 0) / k.length]; }))}"/>`).join("") : !marks.length || xy.length < 3 ? `<path d="${curve(xy.map(q => [q.px, q.py]))}"/>` : (l => {
      const ends = [0, ...marks.map(k => (k - x0) / (x1 - x0) * 100).filter(k => k > 0 && k < 100), 100], n = marks.length + 1;
      return ends.slice(1, -1).map(k => `<path class="mark-line" d="M${k.toFixed(2)} 0V100"/>`).join("") + ends.slice(1).map((b, i) => { const a = ends[i], steps = Math.max(2, Math.ceil((b - a) * 2)); return `<path class="lap-line" style="stroke:${tint(i, n)}" d="${Array.from({ length: steps + 1 }, (_, k) => { const x = a + (b - a) * k / steps; return (k ? "L" : "M") + x.toFixed(2) + " " + height(l, x).toFixed(2); }).join("")}"/>`; }).join("");
    })(xy.map(q => [q.px, q.py]));
    const hill = climbs.map(([a, b]) => { const l = xy.filter(q => q.x >= a - .5 && q.x <= b + .5).map(q => `${q.px.toFixed(2)} ${q.py.toFixed(2)}`); return l.length < 2 ? "" : `<path class="hill" d="M${l[0].split(" ")[0]} 100L${l.join("L")}L${l.at(-1).split(" ")[0]} 100Z"/><path class="climb" d="M${l.join("L")}"/>`; }).join("");
    store[id] = { xy, fmt, shown, under, average: value != null };
    const ends = bars ? "" : `<span class="hi">${fmt(down ? lo : hi)}</span><span class="lo">${fmt(down ? hi : lo)}</span>`, ref = line != null && line > lo && line < hi;
    return `<figure class="chart" data-chart="${id}"><figcaption><span>${esc(title)}</span><b>${esc(shown)}</b><small>${esc(under)}</small></figcaption>
      <div class="plot${bars ? " bars" : ""}" role="img" aria-label="${esc(title)}: from ${esc(fmt(p[0].y))} to ${esc(fmt(p.at(-1).y))}, between ${esc(fmt(Math.min(...p.map(q => q.y))))} and ${esc(fmt(Math.max(...p.map(q => q.y))))}">${bars ? xy.map(q => `<i style="height:${q.y ? Math.max(2, 100 - q.py) : 0}%"></i>`).join("")
      : `<svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">${ref ? `<path class="ref" d="M0 ${Y(line)}H100"/>` : ""}${line2}${hill}</svg><u${value == null ? "" : " hidden"} style="left:${xy.at(-1).px}%;top:${xy.at(-1).py}%"></u>${ends}`}</div>
      ${note ? `<p>${note}</p>` : ""}</figure>`;
  }
  // One graph for a run, with the lines you pick. Each line has a scale of its own, so only its shape can be compared with another's: heights are written beside it when it stands alone.
  // lines: [{ key, title, points, fmt, down, span, value, sub, note, line, soft, any }] on the same metres. on: the keys shown, the latest pick last. pick(on) is told of each change.
  function many(id, { lines, on, to, marks = [], pick }) {
    const all = lines.map(l => ({ ...l, p: (l.soft ? soften(l.points) : l.points).filter(q => q.y != null && isFinite(q.y) && (l.any || q.y > 0)) })).filter(l => l.p.length > 1);
    if (!all.length) return "";
    let keys = on.filter(k => all.some(l => l.key === k));
    if (!keys.length) keys = [all[0].key];
    const X = x => Math.max(0, Math.min(100, x / to * 100)), alone = keys.length === 1, shown = all.filter(l => keys.includes(l.key)).map(l => {
      let lo = Math.min(...l.p.map(q => q.y)), hi = Math.max(...l.p.map(q => q.y));
      if (hi - lo < (l.span || 0)) { const mid = (hi + lo) / 2; lo = mid - l.span / 2; hi = mid + l.span / 2; }
      const Y = y => { const f = (y - lo) / (hi - lo || 1); return 4 + (l.down ? f : 1 - f) * 92; };
      return { ...l, lo, hi, Y, xy: l.p.map(q => ({ ...q, px: X(q.x), py: Y(q.y) })) };
    });
    const one = alone && shown[0], said = [...keys].reverse().map(k => shown.find(l => l.key === k)).find(l => l.note), rest = one ? one.sub : "average";
    const path = l => { const d = curve(l.xy.map(q => [q.px, q.py])); return l.key === "hills" ? `<path class="ground-fill" d="${d}L${l.xy.at(-1).px.toFixed(2)} 100L${l.xy[0].px.toFixed(2)} 100Z"/><path class="l-hills" d="${d}"/>` : `<path class="l-${l.key}" d="${d}"/>`; };
    const ordered = [...shown].sort((a, b) => (b.key === "hills") - (a.key === "hills"));
    store[id] = { many: { lines, on: keys, to, marks, pick }, shown, rest };
    return `<figure class="chart many" data-chart="${id}"><div class="picks">${all.map(l => `<button class="l-${l.key}" data-line="${l.key}" aria-pressed="${keys.includes(l.key)}"><span>${esc(l.title)}</span><svg viewBox="0 0 100 4" preserveAspectRatio="none" aria-hidden="true"><path class="l-${l.key}" d="M1 2H99"/></svg><b>${keys.includes(l.key) ? esc(l.value) : ""}</b></button>`).join("")}</div><small>${esc(rest)}</small>
      <div class="plot" role="img" aria-label="${esc(shown.map(l => `${l.title}: between ${l.fmt(Math.min(...l.p.map(q => q.y)))} and ${l.fmt(Math.max(...l.p.map(q => q.y)))}`).join(", "))}"><svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">${ordered.filter(l => l.key === "hills").map(path).join("")}${marks.map(m => `<path class="mark-line" d="M${X(m).toFixed(2)} 0V100"/>`).join("")}${one && one.line > one.lo && one.line < one.hi ? `<path class="ref" d="M0 ${one.Y(one.line).toFixed(2)}H100"/>` : ""}${ordered.filter(l => l.key !== "hills").map(path).join("")}</svg>${shown.map(l => `<u class="l-${l.key}" data-dot="${l.key}" hidden></u>`).join("")}${one ? `<span class="hi">${esc(one.fmt(one.down ? one.lo : one.hi))}</span><span class="lo">${esc(one.fmt(one.down ? one.hi : one.lo))}</span>` : ""}</div>
      ${said ? `<p>${alone ? "" : `<b>${esc(said.title)}</b> `}${said.note}</p>` : ""}</figure>`;
  }
  function touchMany(fig, plot, c, e) {
    const box = plot.getBoundingClientRect(), at = (e.clientX - box.left) / box.width * 100;
    c.shown.forEach((l, i) => {
      const q = l.xy.reduce((best, z) => Math.abs(z.px - at) < Math.abs(best.px - at) ? z : best);
      if (!i) fig.querySelector("small").textContent = q.at;
      fig.querySelector(`[data-line="${l.key}"] b`).textContent = l.fmt(q.y);
      const dot = fig.querySelector(`[data-dot="${l.key}"]`); dot.hidden = false; dot.style.cssText = `left:${q.px}%;top:${q.py}%`;
    });
  }
  function leaveMany(fig, c) {
    fig.querySelector("small").textContent = c.rest;
    c.shown.forEach(l => { fig.querySelector(`[data-line="${l.key}"] b`).textContent = l.value; fig.querySelector(`[data-dot="${l.key}"]`).hidden = true; });
  }
  // A tap on a name shows its line or takes it away. The last one stays: an empty graph says nothing.
  document.addEventListener("click", e => {
    const b = e.target.closest?.(".picks [data-line]"), fig = b?.closest("[data-chart]"), m = fig && store[fig.dataset.chart]?.many;
    if (!m) return;
    const key = b.dataset.line, on = !m.on.includes(key) ? [...m.on, key] : m.on.length > 1 ? m.on.filter(k => k !== key) : m.on, id = fig.dataset.chart;
    m.pick?.(on);
    fig.outerHTML = many(id, { ...m, on });
    document.querySelector(`[data-chart="${id}"] [data-line="${key}"]`).focus({ preventScroll: true });
  });
  function touch(e) {
    const plot = e.target.closest?.(".plot"), fig = plot?.closest("[data-chart]"), c = fig && store[fig.dataset.chart];
    if (!c) return;
    if (c.many) return touchMany(fig, plot, c, e);
    const box = plot.getBoundingClientRect(), at = (e.clientX - box.left) / box.width * 100, n = c.xy.reduce((best, q, i) => Math.abs(q.px - at) < Math.abs(c.xy[best].px - at) ? i : best, 0), q = c.xy[n];
    fig.querySelector("b").textContent = c.fmt(q.y); fig.querySelector("small").textContent = q.at;
    const dot = plot.querySelector("u"); if (dot) { dot.hidden = false; dot.style.cssText = `left:${q.px}%;top:${q.py}%`; } else plot.querySelectorAll("i").forEach((b, i) => b.classList.toggle("on", i === n));
  }
  function leave(e) {
    const fig = e.target.closest?.("[data-chart]"), c = fig && store[fig.dataset.chart];
    if (!c) return;
    if (c.many) return leaveMany(fig, c);
    fig.querySelector("b").textContent = c.shown; fig.querySelector("small").textContent = c.under;
    const dot = fig.querySelector("u"), q = c.xy.at(-1); if (dot) { dot.hidden = c.average; dot.style.cssText = `left:${q.px}%;top:${q.py}%`; } fig.querySelectorAll(".on").forEach(b => b.classList.remove("on"));
  }
  // Holding a finger on a graph reads it. It must not select text or open a menu.
  addEventListener("contextmenu", e => { if (e.target.closest?.(".chart")) e.preventDefault(); });
  addEventListener("selectstart", e => { if ((e.target.closest ? e.target : e.target.parentElement)?.closest(".chart")) e.preventDefault(); });
  // A phone that may not select the graph can pick the text beside it instead, so nothing on the page can be selected while a finger is on one.
  const hold = on => document.documentElement.classList.toggle("reading", on);
  document.addEventListener("touchstart", e => { if (e.target.closest?.(".chart")) { hold(true); getSelection()?.removeAllRanges(); } }, { passive: true });
  for (const end of ["touchend", "touchcancel"]) document.addEventListener(end, () => setTimeout(hold, 300, false), { passive: true });
  addEventListener("pointerdown", touch); addEventListener("pointermove", touch);
  document.addEventListener("pointerout", e => { const plot = e.target.closest?.(".plot"); if (plot && !plot.contains(e.relatedTarget)) leave(e); });
  return { draw, many, curve, tint };
})();
