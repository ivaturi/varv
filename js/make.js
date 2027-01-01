// Makes a plan from a few answers, in the same shape as a plan written by hand. No screens and no storage, so that tools/test.mjs can try it.
// Everything here is a rule of thumb: start from what you ran lately, grow by a tenth at most, ease off every fourth week, and rest before a race.
const Make = (() => {
  const { at, plus } = Plan, half = v => Math.round(v * 2) / 2, five = v => Math.round(v / 5) * 5, mondayOf = day => plus(day, -((at(day).getDay() + 6) % 7)), apart = (a, b) => Math.round((at(b) - at(a)) / 864e5);
  // Everything follows from the pace you can talk at
  const paces = easy => ({ easy, slow: easy + 15, tempo: five(easy * .86), test: five(easy * .79), race: five(easy * .93) });
  const WALK = [[1, 2], [1, 1], [2, 1], [3, 1], [4, 1], [5, 1], [8, 1], [10, 1]], BLOCKS = [[4, 3], [4, 3], [5, 3], [5, 4], [5, 4], [5, 5]];
  // How long the longest run should get for a race, and how long it has to get for the race to be a fair idea
  const peakFor = km => half(km <= 10 ? km * 1.15 : km <= 22 ? km * .82 : km * .72), needFor = km => km * (km <= 10 ? .75 : km <= 22 ? .65 : .6);
  const row = (long, base) => [half(Math.max(Math.min(long, base), Math.min(8, long * .7))), half(Math.max(Math.min(long, base), Math.min(6.5, long * .6))), half(Math.max(Math.min(long, base), Math.min(5, long * .5))), long];

  // goal: { kind: "keep" }, { kind: "distance", km } or { kind: "event", id, name, day, km, pace }. level: "none", "some" or "weekly", with km and min of the longest run lately.
  // days: the weekdays, 0 is Monday. old: the plan before, for what it knows about you. past: its days that were run. ran: whether today's run is done.
  function plan({ goal, level, km, min, days, now, old, past = [], ran }) {
    const none = level === "none", from = none ? 2 : Math.max(1.5, half(km || 3)), base = Math.min(from, 3), start = mondayOf(now) === now ? now : plus(mondayOf(now), 7), rows = [], walk = [];
    const known = old && !old.guess, easy = none ? 570 : five(Math.max(240, Math.min(720, min > 0 ? min * 60 / (km || 3) : 480)));
    let longest = from, light = 0, blocks = 0;
    const add = (long, hard) => { const r = row(long, base); if (hard) r[1] = hard; rows.push(r); if (none) walk.push(WALK[rows.length - 1 - light] || null); };
    const grow = (v, f) => Math.min(v * f, Math.max(v * 1.1, v + (none ? .3 : .5)));
    if (goal.kind === "event") {
      const weeks = apart(start, mondayOf(goal.day)) / 7 + 1, n = weeks - 2, peak = peakFor(goal.km);
      if (weeks < 1) return { error: "That's this week. Rest up and enjoy it." };
      const easier = i => n >= 6 && i % 4 === 3 && i !== n - 1, steps = Array.from({ length: Math.max(0, n) }, (_, i) => i).filter(i => !easier(i)).length;
      let v = Math.min(from, peak); const f = steps > 1 ? (peak / v) ** (1 / (steps - 1)) : 1;
      longest = v;
      for (let i = 0, k = 0; i < n; i++) {
        if (easier(i)) { light++; add(half(v * .75)); continue; }
        if (k++) v = Math.min(peak, grow(v, f));
        longest = Math.max(longest, half(v));
        add(half(v), !none && goal.km >= 5 && days.length > 2 && i >= (level === "weekly" ? 4 : 8) ? BLOCKS[Math.min(blocks++, BLOCKS.length - 1)] : null);
      }
      if (weeks > 1) add(half(Math.max(Math.min(from, 2), Math.min(from, longest) * .6, longest * .6)), blocks ? [3, 3] : null);
      const r = row(Math.min(longest, 5), base); rows.push([r[0], r[1], r[2], goal.km]); if (none) walk.push(walk.at(-1) ?? null);
    } else {
      const far = goal.kind === "distance" ? goal.km : Math.max(6, Math.min(from * 1.5, from + 6)), many = goal.kind === "distance" ? 104 : 24;
      if (goal.kind === "distance" && !none && from >= far) return { error: `You already ran ${from} km lately. Pick something longer.` };
      let v = from;
      for (let i = 0; i < many; i++) {
        if (i % 4 === 3) { light++; add(half(v * .75)); continue; }
        add(half(v)); longest = Math.max(longest, half(v));
        if (goal.kind === "distance" && v >= far) { rows.at(-1)[3] = far; longest = far; break; }
        v = Math.min(far, goal.kind === "distance" ? grow(v, 2) : Math.min(v * 1.07 + .1, far));
      }
    }
    const warm = start === now ? [] : Array.from({ length: apart(now, start) }, (_, i) => plus(now, i)).filter(d => days.includes((at(d).getDay() + 6) % 7) && !(ran && d === now)).map(d => [d, rows[0][0]]);
    const p = known ? old.paces : paces(easy), r = five(p.easy * .95), out = {
      made: now, ...(goal.kind === "event" ? { race: { name: goal.name, day: goal.day, km: goal.km, goal: "", paces: [r + 5, r, r - 5], event: goal.id } } : { open: true, name: goal.kind === "distance" ? goal.km + " km" : "keep running" }),
      start, days: [0, 2, 4, 5], pick: [...days].sort((a, b) => a - b), past, warmup: warm, paces: p, ...(known ? {} : { guess: true }), ...(old?.ceiling && { ceiling: old.ceiling, zones: old.zones }), walkWeeks: level === "some" ? 2 : 0, ...(none && { walk }), normal: rows, more: rows };
    return { plan: out, weeks: rows.length, longest, short: goal.kind === "event" && longest < needFor(goal.km), end: goal.kind === "event" ? goal.day : plus(start, rows.length * 7 - 1) };
  }
  // A plan with nothing in it: you put in each run yourself. It keeps what the one before knew about you.
  const empty = ({ now, old, past = [], sec }) => ({ made: now, empty: true, open: true, name: "", start: now, days: [0, 2, 4, 5], past, warmup: [], paces: old?.paces || paces(five(sec || 480)), ...(!old && !sec || old?.guess ? { guess: true } : {}), ...(old?.ceiling && { ceiling: old.ceiling, zones: old.zones }), walkWeeks: 0, normal: [], more: [] });
  return { plan, paces, empty };
})();
if (typeof module !== "undefined") module.exports = Make;
