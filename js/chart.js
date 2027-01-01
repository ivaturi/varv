// Graphs, and the value under your finger: one measurement each. A run's own are in ran.js. No numbers are made up between the points.
const Chart = (() => {
  const store = {}, esc = t => String(t).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
  // How hard it was, from 0 to 1: green is easy, then yellow, and red is hard
  const shade = g => { const t = Math.max(0, Math.min(1, g)) * 2; return t <= 1 ? `color-mix(in oklab, var(--long) ${Math.round(t * 100)}%, var(--calm))` : `color-mix(in oklab, var(--tough) ${Math.round((t - 1) * 100)}%, var(--long))`; };
  const slopes = p => { const d = p.slice(1).map((q, i) => (q[1] - p[i][1]) / (q[0] - p[i][0] || 1e-6)); return p.map((_, i) => i === 0 ? d[0] : i === p.length - 1 ? d.at(-1) : d[i - 1] * d[i] <= 0 ? 0 : 2 * d[i - 1] * d[i] / (d[i - 1] + d[i])); };
  // A soft curve through the points that never swings past them.
  function curve(p) {
    if (p.length < 3) return p.map((q, i) => (i ? "L" : "M") + q[0].toFixed(2) + " " + q[1].toFixed(2)).join("");
    const m = slopes(p);
    return `M${p[0][0].toFixed(2)} ${p[0][1].toFixed(2)}` + p.slice(1).map((q, i) => { const a = p[i], h = (q[0] - a[0]) / 3; return `C${(a[0] + h).toFixed(2)} ${(a[1] + m[i] * h).toFixed(2)} ${(q[0] - h).toFixed(2)} ${(q[1] - m[i + 1] * h).toFixed(2)} ${q[0].toFixed(2)} ${q[1].toFixed(2)}`; }).join("");
  }
  // points: [{ x, y, at }], where `at` says when or where. span is the smallest range shown, so that a small wobble doesn't look like a cliff.
  // key: whose color the line has.
  // gap: the points are runs. Each gets a faint dot, and the line is the average of the last four. It breaks where two runs are further apart than this.
  // any: heights can be zero or below. climbs: [from, to] on the x axis, each filled and in the color of hard work.
  // points with a mean: each gets a faint dot, and the line goes through the means. At rest the big dot stands where the line ends.
  function draw(id, { title, points, fmt = String, down, span = 0, line, bars, note, value, sub, gap, any, climbs = [], key, after = "" }) {
    const p = points.filter(q => q.y != null && isFinite(q.y) && (bars || any || q.y > 0));
    if (p.length < 2) return "";
    let lo = bars ? 0 : Math.min(...p.map(q => q.y)), hi = Math.max(...p.map(q => q.y), bars ? 1 : -Infinity);
    if (hi - lo < span) { const mid = (hi + lo) / 2; lo = mid - span / 2; hi = mid + span / 2; }
    const x0 = p[0].x, x1 = p.at(-1).x, w = bars ? 100 / p.length : 0, X = (q, i) => bars ? (i + .5) * w : x1 > x0 ? (q.x - x0) / (x1 - x0) * 100 : 50, Y = y => { const f = (y - lo) / (hi - lo || 1); return bars ? 100 - f * 100 : 4 + (down ? f : 1 - f) * 92; };
    const xy = p.map((q, i) => ({ ...q, px: X(q, i), py: Y(q.y) })), shown = value ?? fmt(p.at(-1).y), under = sub ?? p.at(-1).at;
    // The runs in stretches without a long break, each with its running average
    const parts = []; xy.forEach((q, i) => { if (!i || gap && q.x - xy[i - 1].x > gap) parts.push([]); parts.at(-1).push(q); });
    const means = p.every(q => q.mean) ? xy.map(q => ({ px: q.px, py: Y(q.mean) })) : null, end = means ? means.at(-1) : xy.at(-1);
    const line2 = bars ? "" : means ? `<path class="dots" d="${xy.map(q => `M${q.px.toFixed(2)} ${q.py.toFixed(2)}h0`).join("")}"/><path class="l-${key}" d="${curve(means.map(q => [q.px, q.py]))}"/>` : gap ? `<path class="dots" d="${xy.map(q => `M${q.px.toFixed(2)} ${q.py.toFixed(2)}h0`).join("")}"/>` + parts.filter(l => l.length > 4).map(l => `<path d="${curve(l.map((q, i) => { const k = l.slice(Math.max(0, i - 3), i + 1); return [q.px, k.reduce((a, z) => a + z.py, 0) / k.length]; }))}"/>`).join("") : `<path${key ? ` class="l-${key}"` : ""} d="${curve(xy.map(q => [q.px, q.py]))}"/>`;
    const hill = climbs.map(([a, b]) => { const l = xy.filter(q => q.x >= a - .5 && q.x <= b + .5).map(q => `${q.px.toFixed(2)} ${q.py.toFixed(2)}`); return l.length < 2 ? "" : `<path class="hill" d="M${l[0].split(" ")[0]} 100L${l.join("L")}L${l.at(-1).split(" ")[0]} 100Z"/><path class="climb" d="M${l.join("L")}"/>`; }).join("");
    store[id] = { xy, fmt, shown, under, average: value != null && !means, end, tone: key ? () => `var(--l-${key})` : null };
    const ends = bars ? "" : `<span class="hi">${fmt(down ? lo : hi)}</span><span class="lo">${fmt(down ? hi : lo)}</span>`, ref = line != null && line > lo && line < hi;
    return `<figure class="chart" data-chart="${id}"><figcaption><span>${esc(title)}</span><b>${esc(shown)}</b><small>${esc(under)}</small></figcaption>
      <div class="plot${bars ? " bars" : ""}" role="img" aria-label="${esc(title)}: from ${esc(fmt(p[0].y))} to ${esc(fmt(p.at(-1).y))}, between ${esc(fmt(Math.min(...p.map(q => q.y))))} and ${esc(fmt(Math.max(...p.map(q => q.y))))}">${bars ? xy.map(q => `<i style="height:${q.y ? Math.max(2, 100 - q.py) : 0}%"></i>`).join("")
      : `<svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">${ref ? `<path class="ref" d="M0 ${Y(line)}H100"/>` : ""}${line2}${hill}</svg><u${value == null || means ? "" : " hidden"} style="left:${end.px}%;top:${end.py}%"></u>${ends}`}</div>
      ${note ? `<p>${note}</p>` : ""}${after}</figure>`;
  }
  function touch(e) {
    const plot = e.target.closest?.(".plot"), fig = plot?.closest("[data-chart]"), c = fig && store[fig.dataset.chart];
    if (!c) return;
    const box = plot.getBoundingClientRect(), at = (e.clientX - box.left) / box.width * 100, n = c.xy.reduce((best, q, i) => Math.abs(q.px - at) < Math.abs(c.xy[best].px - at) ? i : best, 0), q = c.xy[n];
    fig.querySelector("b").textContent = c.fmt(q.y); fig.querySelector("small").textContent = q.at;
    const dot = plot.querySelector("u"); if (dot) { dot.hidden = false; dot.style.cssText = `left:${q.px}%;top:${q.py}%${c.tone ? `;background:${c.tone(q)}` : ""}`; } else plot.querySelectorAll("i").forEach((b, i) => b.classList.toggle("on", i === n));
  }
  function leave(e) {
    const fig = e.target.closest?.("[data-chart]"), c = fig && store[fig.dataset.chart];
    if (!c) return;
    fig.querySelector("b").textContent = c.shown; fig.querySelector("small").textContent = c.under;
    const dot = fig.querySelector("u"), q = c.end; if (dot) { dot.hidden = c.average; dot.style.cssText = `left:${q.px}%;top:${q.py}%`; } fig.querySelectorAll(".on").forEach(b => b.classList.remove("on"));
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
  return { draw, curve, shade };
})();
