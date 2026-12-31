// Small graphs: one measurement each, one color, and the value under your finger. No numbers are made up between the points.
const Chart = (() => {
  const store = {}, esc = t => String(t).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
  // points: [{ x, y, at }], where `at` says when or where. span is the smallest range shown, so that a small wobble doesn't look like a cliff.
  // gap: each point gets a dot, and the line breaks where two are further apart than this, since nothing was measured there.
  function draw(id, { title, points, fmt = String, down, span = 0, line, bars, note, value, sub, gap }) {
    const p = points.filter(q => q.y != null && isFinite(q.y) && (bars || q.y > 0));
    if (p.length < 2) return "";
    let lo = bars ? 0 : Math.min(...p.map(q => q.y)), hi = Math.max(...p.map(q => q.y), bars ? 1 : -Infinity);
    if (hi - lo < span) { const mid = (hi + lo) / 2; lo = mid - span / 2; hi = mid + span / 2; }
    const x0 = p[0].x, x1 = p.at(-1).x, w = bars ? 100 / p.length : 0, X = (q, i) => bars ? (i + .5) * w : x1 > x0 ? (q.x - x0) / (x1 - x0) * 100 : 50, Y = y => { const f = (y - lo) / (hi - lo || 1); return bars ? 100 - f * 100 : 4 + (down ? f : 1 - f) * 92; };
    const xy = p.map((q, i) => ({ ...q, px: X(q, i), py: Y(q.y) })), shown = value ?? fmt(p.at(-1).y), under = sub ?? p.at(-1).at;
    store[id] = { xy, fmt, shown, under, average: value != null };
    const ends = bars ? "" : `<span class="hi">${fmt(down ? lo : hi)}</span><span class="lo">${fmt(down ? hi : lo)}</span>`, ref = line != null && line > lo && line < hi;
    return `<figure class="chart" data-chart="${id}"><figcaption><span>${esc(title)}</span><b>${esc(shown)}</b><small>${esc(under)}</small></figcaption>
      <div class="plot${bars ? " bars" : ""}" role="img" aria-label="${esc(title)}: from ${esc(fmt(p[0].y))} to ${esc(fmt(p.at(-1).y))}, between ${esc(fmt(Math.min(...p.map(q => q.y))))} and ${esc(fmt(Math.max(...p.map(q => q.y))))}">${bars ? xy.map(q => `<i style="height:${q.y ? Math.max(2, 100 - q.py) : 0}%"></i>`).join("")
      : `<svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">${ref ? `<path class="ref" d="M0 ${Y(line)}H100"/>` : ""}<path d="${xy.map((q, i) => (i && !(gap && q.x - xy[i - 1].x > gap) ? "L" : "M") + q.px.toFixed(2) + " " + q.py.toFixed(2)).join("")}"/>${gap ? `<path class="dots" d="${xy.map(q => `M${q.px.toFixed(2)} ${q.py.toFixed(2)}h0`).join("")}"/>` : ""}</svg><u${value == null ? "" : " hidden"} style="left:${xy.at(-1).px}%;top:${xy.at(-1).py}%"></u>${ends}`}</div>
      ${note ? `<p>${note}</p>` : ""}</figure>`;
  }
  function touch(e) {
    const plot = e.target.closest?.(".plot"), fig = plot?.closest("[data-chart]"), c = fig && store[fig.dataset.chart];
    if (!c) return;
    const box = plot.getBoundingClientRect(), at = (e.clientX - box.left) / box.width * 100, n = c.xy.reduce((best, q, i) => Math.abs(q.px - at) < Math.abs(c.xy[best].px - at) ? i : best, 0), q = c.xy[n];
    fig.querySelector("b").textContent = c.fmt(q.y); fig.querySelector("small").textContent = q.at;
    const dot = plot.querySelector("u"); if (dot) { dot.hidden = false; dot.style.cssText = `left:${q.px}%;top:${q.py}%`; } else plot.querySelectorAll("i").forEach((b, i) => b.classList.toggle("on", i === n));
  }
  function leave(e) {
    const fig = e.target.closest?.("[data-chart]"), c = fig && store[fig.dataset.chart];
    if (!c) return;
    fig.querySelector("b").textContent = c.shown; fig.querySelector("small").textContent = c.under;
    const dot = fig.querySelector("u"), q = c.xy.at(-1); if (dot) { dot.hidden = c.average; dot.style.cssText = `left:${q.px}%;top:${q.py}%`; } fig.querySelectorAll(".on").forEach(b => b.classList.remove("on"));
  }
  // Holding a finger on a graph reads it. It must not select text or open a menu.
  addEventListener("contextmenu", e => { if (e.target.closest?.(".chart")) e.preventDefault(); });
  addEventListener("selectstart", e => { if ((e.target.closest ? e.target : e.target.parentElement)?.closest(".chart")) e.preventDefault(); });
  addEventListener("pointerdown", touch); addEventListener("pointermove", touch);
  document.addEventListener("pointerout", e => { const plot = e.target.closest?.(".plot"); if (plot && !plot.contains(e.relatedTarget)) leave(e); });
  return { draw };
})();
