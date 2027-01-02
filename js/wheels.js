// A period picked with two wheels in the title: how many, and of what. Each follows the finger, rolls on, and stops on a row. While nothing turns, only the one picked shows.
const Wheels = (() => {
  const ROW = 39, STAY = 1000, calm = matchMedia("(prefers-reduced-motion: reduce)");
  // One wheel: rows that follow the finger, roll on and stop. passed(row) comes with every row that passes, rest() when it stands still.
  function roll(el, list, start, passed, { here, wake, rest, far: seen, fade, thrown = 260 }) {
    let pos = start, at = start, to = null, held = null, speed = 0, turning = 0, itself = false;
    const last = () => list().length - 1, within = n => Math.max(0, Math.min(last(), n));
    function draw() {
      const l = list(), far = seen(), dim = fade(), top = Math.max(0, Math.ceil(pos - far));
      el.innerHTML = l.slice(top, Math.floor(pos + far) + 1).map((t, k) => { const i = top + k, d = i - pos, turn = d * .5; return `<b${Math.round(pos) === i ? ' class="on"' : ""} style="transform:translateY(${(Math.sin(turn) * ROW * 2).toFixed(1)}px) scaleY(${Math.cos(turn).toFixed(3)});opacity:${Math.max(0, 1 - Math.abs(d) * dim).toFixed(2)}">${t}</b>`; }).join("");
      el.setAttribute("aria-valuenow", at); el.setAttribute("aria-valuetext", l[at]);
    }
    // Rolling by itself to a number you had before, the rows that pass don't count
    function move() { const n = Math.round(within(pos)); if (n !== at && !itself) { at = n; passed(n); } draw(); }
    function step() { turning = 0; if (to == null || !here()) return; const left = to - pos; pos += left * (calm.matches ? 1 : .2); if (Math.abs(left) < .004) { pos = to; to = null; itself = false; } move(); if (to == null) rest(); else turning = requestAnimationFrame(step); }
    const go = (n, own) => { itself = !!own; to = within(Math.round(n)); turning ||= requestAnimationFrame(step); };
    el.addEventListener("pointerdown", e => { if (held) return; el.setPointerCapture(e.pointerId); to = null; itself = false; speed = 0; held = { id: e.pointerId, y: e.clientY, pos, last: e.clientY, t: e.timeStamp, far: 0 }; wake(); });
    el.addEventListener("pointermove", e => {
      if (held?.id !== e.pointerId) return;
      const by = e.clientY - held.y; speed = .6 * speed + .4 * (held.last - e.clientY) / Math.max(1, e.timeStamp - held.t); Object.assign(held, { last: e.clientY, t: e.timeStamp, far: Math.max(held.far, Math.abs(by)) });
      // Past the first or the last row it gives a little, and comes back
      const p = held.pos - by / ROW, end = last(); pos = p < 0 ? Math.max(-.9, p * .35) : p > end ? Math.min(end + .9, end + (p - end) * .35) : p; move();
    });
    for (const end of ["pointerup", "pointercancel"]) el.addEventListener(end, e => {
      if (held?.id !== e.pointerId) return; const was = held; held = null;
      // A tap on a row beside the middle goes there. A finger that stopped before it let go doesn't throw the wheel.
      if (was.far < 5 && end === "pointerup") { const box_ = el.getBoundingClientRect(), by = (e.clientY - box_.top - box_.height / 2) / ROW; return go(pos + (Math.abs(by) > .5 ? by : 0)); }
      go(pos + (e.timeStamp - was.t > 80 ? 0 : speed * thrown / ROW));
    });
    el.addEventListener("wheel", e => { e.preventDefault(); wake(); go((to ?? pos) + Math.sign(e.deltaY)); }, { passive: false });
    el.addEventListener("keydown", e => { const by = { ArrowDown: 1, ArrowUp: -1 }[e.key]; if (by) { e.preventDefault(); wake(); go((to ?? pos) + by); } });
    return { draw, stop() { if (to == null) return; pos = to; to = null; itself = false; move(); }, get held() { return !!held; }, get turning() { return to != null; }, set(n) { at = n; pos = calm.matches ? n : Math.max(0, Math.min(last(), n + Math.sign(pos - n) * Math.min(3, Math.abs(pos - n)))); go(n, true); } };
  }
  // A number in a wheel of its own, with the one before and the one after in view. at: the row it starts on. change(row) comes with every row, rest() once it stands still.
  const dials = new Set();
  function dial(el, rows, at, { change, rest }) {
    const row = roll(el, () => rows, at, change, { here: () => el.isConnected, wake: () => {}, rest, far: () => 1.6, fade: () => .62, thrown: 420 });
    for (const d of dials) if (!d.el.isConnected) dials.delete(d);
    dials.add({ el, row }); row.draw();
  }
  const busy = () => [...dials].some(({ el, row }) => el.isConnected && (row.held || row.turning)), stop = but => { for (const { el, row } of dials) if (el !== but) row.stop(); };
  // kinds: { days: [fewest, most], ... }. each: how many of every kind was picked last, which is kept up to date. change(kind, n) comes with every row that passes.
  function put(box, { kinds, kind, each, change }) {
    const names = Object.keys(kinds), word = k => each[k] === 1 ? k.slice(0, -1) : k, count = k => Array.from({ length: kinds[k][1] - kinds[k][0] + 1 }, (_, i) => String(i + kinds[k][0]));
    box.innerHTML = `<div class="wheel" tabindex="0" role="spinbutton" aria-label="how many"></div><div class="wheel" tabindex="0" role="spinbutton" aria-label="${names.join(", ")}"></div><svg viewBox="0 0 14 16" aria-hidden="true"><path d="M3 5.5L7 1.5l4 4M3 10.5l4 4 4-4"/></svg><span class="try" aria-hidden="true"></span>`;
    const [a, b] = box.querySelectorAll(".wheel"), trial = box.querySelector(".try"), wide = t => { trial.textContent = t; return trial.getBoundingClientRect().width; }, page = document.documentElement;
    let gap = null, sliding = 0, closing = 0;
    const open = () => box.classList.contains("open"), here = () => box.isConnected;
    const wheel = (el, list, start, passed) => roll(el, list, start, passed, { here, wake, rest, far: () => open() ? 2.6 : .95, fade: () => open() ? .36 : 1.1 });
    // At rest the number stands close to its word. While turning, it makes room for the longest one.
    const room = () => open() ? Math.max(...names.map(wide)) + 17 : wide(word(kind)) + 7;
    function place(now) {
      const set = () => { a.style.right = (22 + gap).toFixed(1) + "px"; b.style.width = (gap - 4).toFixed(1) + "px"; }, slide = () => { sliding = 0; if (!here()) return; const left = room() - gap; gap += Math.abs(left) < .4 ? left : left * .25; set(); if (Math.abs(left) >= .4) sliding = requestAnimationFrame(slide); };
      if (gap == null || now || calm.matches) { gap = room(); return set(); }
      sliding ||= requestAnimationFrame(slide);
    }
    const all = () => { many.draw(); what.draw(); place(); };
    function wake() { clearTimeout(closing); if (open()) return; box.classList.add("open"); page.classList.add("turning"); all(); }
    function shut() { clearTimeout(closing); box.classList.remove("open"); page.classList.remove("turning"); if (here()) all(); }
    function rest() { clearTimeout(closing); closing = setTimeout(() => { if (!many.held && !what.held && !many.turning && !what.turning) shut(); }, STAY); }
    const tell = () => { place(); change(kind, each[kind]); };
    const many = wheel(a, () => count(kind), each[kind] - kinds[kind][0], n => { each[kind] = n + kinds[kind][0]; what.draw(); tell(); });
    // Another word brings back the number you had with it
    const what = wheel(b, () => names.map(word), names.indexOf(kind), n => { kind = names[n]; many.set(each[kind] - kinds[kind][0]); tell(); });
    many.draw(); what.draw(); place(true); document.fonts.ready.then(() => here() && place(true));
    away = e => { if (!here()) return page.classList.remove("turning"); if (open() && !e.target.closest?.(".wheel")) shut(); };
  }
  let away = () => {};
  addEventListener("pointerdown", e => away(e));
  addEventListener("hashchange", () => document.documentElement.classList.remove("turning"));
  return { put, dial, busy, stop };
})();
