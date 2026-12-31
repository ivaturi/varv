// The hills of a run or a course: heights at even steps, the climbs in them, and what to do about the biggest.
// A course is { km, up, h }: its length, the metres climbed, and up to 201 heights in metres from start to finish. Where it is on the map is never kept.
const Hills = (() => {
  const RAD = Math.PI / 180;
  function metres(a, b) {
    const x = Math.sin((b.lat - a.lat) * RAD / 2), y = Math.sin((b.lon - a.lon) * RAD / 2);
    return 12742000 * Math.asin(Math.min(1, Math.sqrt(x * x + Math.cos(a.lat * RAD) * Math.cos(b.lat * RAD) * y * y)));
  }
  // Metres climbed, without the wobble: a rise counts once it is 3 m above the last low, and ends once it is 3 m under the last high.
  function up(h) {
    let sum = 0, low = h[0], high = h[0], rising = false;
    for (const v of h) {
      if (rising) { if (v > high) high = v; else if (high - v >= 3) { sum += high - low; rising = false; low = v; } }
      else if (v < low) low = v; else if (v - low >= 3) { rising = true; high = v; }
    }
    return Math.round(sum + (rising ? high - low : 0));
  }
  // points: [[metres from the start, height]], in order. Each height is averaged over its own step, since both watches and maps are a few metres off.
  function profile(points) {
    const p = points.filter(q => isFinite(q[0]) && isFinite(q[1])), total = p.length ? p.at(-1)[0] : 0;
    if (p.length < 10 || total < 500) return null;
    const n = Math.min(200, Math.floor(total / 50)), step = total / n;
    const reader = () => { let i = 0; return d => { while (i < p.length - 2 && p[i + 1][0] < d) i++; const [a, x] = p[i], [b, y] = p[i + 1], t = b > a ? Math.max(0, Math.min(1, (d - a) / (b - a))) : 1; return x + (y - x) * t; }; };
    const reads = [-.5, -.25, 0, .25, .5].map(k => [k, reader()]), h = Array.from({ length: n + 1 }, (_, i) => +(reads.reduce((s, [k, f]) => s + f(Math.max(0, Math.min(total, (i + k) * step))), 0) / 5).toFixed(1));
    return { km: +(total / 1000).toFixed(2), up: up(h), h };
  }
  // A GPX file, as text. It throws a sentence to show when there is nothing to use in it.
  function gpx(text) {
    if (!/<(\w+:)?gpx[\s>]/i.test(text)) throw new Error("That isn't a GPX file.");
    const read = (part, tag) => [...part.matchAll(new RegExp(`<(?:\\w+:)?${tag}\\b([^>]*?)(?:/>|>([\\s\\S]*?)</(?:\\w+:)?${tag}>)`, "gi"))].map(([, at, inside = ""]) => {
      const num = n => { const m = at.match(new RegExp(`\\b${n}\\s*=\\s*["']\\s*(-?[\\d.]+)`)); return m ? Number(m[1]) : NaN; }, e = inside.match(/<(?:\w+:)?ele>\s*(-?[\d.]+)/i);
      return { lat: num("lat"), lon: num("lon"), h: e ? Number(e[1]) : NaN };
    }).filter(q => isFinite(q.lat) && isFinite(q.lon));
    // A file can hold more than one track. The longest is the course.
    const parts = text.split(/<(?:\w+:)?(?:trk|rte)[\s>]/i).slice(1).map(part => { const l = read(part, "trkpt"), q = l.length ? l : read(part, "rtept"); let d = 0; return q.map((x, i) => [i ? d += metres(q[i - 1], x) : 0, x.h]); }).filter(l => l.length > 1).sort((a, b) => b.at(-1)[0] - a.at(-1)[0]);
    if (!parts.length) throw new Error("There is no route in that file.");
    const known = parts[0].filter(q => isFinite(q[1]));
    if (known.length < parts[0].length / 2 || known.every(q => q[1] === known[0][1])) throw new Error("That file has a route but no heights. Export it again with elevation.");
    const out = profile(known);
    if (!out) throw new Error("That route is too short to be a course.");
    return out;
  }
  // Each climb as { from, to, gain, grade }, from and to in metres. A small dip doesn't end one.
  function climbs({ km, h }) {
    const step = km * 1000 / (h.length - 1), out = [];
    let lo = 0, hi = 0;
    const close = () => {
      const gain = h[hi] - h[lo];
      if (gain < 15) return;
      // The flat run-up and the flat top aren't part of it
      let a = lo, b = hi; while (h[a + 1] - h[lo] < gain * .05) a++; while (h[hi] - h[b - 1] < gain * .05) b--;
      const g = h[b] - h[a], long = (b - a) * step; if (g / long >= .03) out.push({ from: a * step, to: b * step, gain: g, grade: g / long });
    };
    for (let i = 1; i < h.length; i++) {
      if (h[i] > h[hi]) hi = i;
      if (h[i] <= h[lo] || h[hi] - h[i] > Math.max(5, (h[hi] - h[lo]) * .25)) { close(); lo = hi = i; }
    }
    close();
    return out;
  }
  // The climbs to save yourself for: the biggest, long and steep counted together, and any that come close to it.
  function big(course) {
    const l = climbs(course), size = c => c.gain * c.grade, most = Math.max(0, ...l.map(size));
    return l.filter(c => size(c) >= most * .75);
  }
  // What to do about them. Walking what is steeper than one in ten is a rule of thumb.
  function advice(course) {
    const l = big(course), c = l.at(-1);
    if (!c) return { main: "No climb to save yourself for.", why: "Find your pace early and keep it." };
    const at = Math.round(c.from / 500) / 2, where = at ? `at about ${at} km` : "right at the start", far = c.from / (course.km * 1000), steep = c.grade >= .1;
    const how = steep ? "Walk from the bottom, with short steps. On hills this steep, running costs you more than it gains." : "Slow down before it starts, and let the effort stay the same.";
    if (l.length > 1) return { main: `Save yourself for the last big climb, ${where}.`, why: `Take the one${l.length > 2 ? "s" : ""} before it easier than you want to. ${how}` };
    return { main: far < .2 ? `The big climb comes early, ${where}.` : `Save yourself for the climb ${where}.`, why: (far < .2 ? "Start slower than feels right. " : "") + how };
  }
  return { gpx, profile, up, climbs, big, advice };
})();
if (typeof module !== "undefined") module.exports = Hills;
