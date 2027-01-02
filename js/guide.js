// The kinds of runs. The numbers come from the plan, so nothing here is about anyone in particular.
// quick: a cue for the way, and for the test and the race their rows, [how long, what, min per km, km per hour on a treadmill, hard?]. The other kinds are made of parts, which you can change. steps says the same in full.
const Guide = P => {
  const { pace, kph } = Plan, G = !!P.guess, two = s => G ? ["", ""] : [pace(s), kph(s)], E = P.paces.easy, S = P.paces.slow, T = P.paces.tempo, X = P.paces.test, I = P.paces.intervals || T - 20, C = P.ceiling, [r1, r2, r3] = P.race?.paces || [P.paces.race + 5, P.paces.race, P.paces.race - 5], N = P.race?.km || 10, a = Math.max(1, Math.round(N * .24)), b = Math.max(a + 1, Math.round(N * .71));
  const walk = n => [n, "walk", "", "5.5"], jog = (n, s = E) => [n, "jog", ...two(s)], around = G ? "slow enough to talk" : `${pace(E - 15)} to ${pace(E + 15)} per km`, heart = C ? `<br>Heart rate up to ${C}.` : "", alarm = C ? `Set a heart rate alert at ${C}. ` : "";
  const some = l => l.filter(([a]) => a.m !== 0 && a.s !== 0).map(([a, ...rest]) => [typeof a === "string" ? a : say(a), ...rest]), slowly = a => a.pace && !G ? `Jog slowly, ${pace(a.pace)} per km` : "";
  const blocksOf = p => p.each ? Plan.rounds(p) : p.on, again = p => p.each ? "Do this after every block." : `Do these two ${p.n} times.`;
  // A run in rounds, in steps: run is what you do in each, how how hard it is, and rest what the breaks are for
  const rounds = (p, run, how, rest) => { const jog = a => [a, slowly(a) || `Jog slowly, ${around}`, "3 out of 10."]; return some([p.warm.walk ? WALK(p.warm) : jog(p.warm), [blocksOf(p), run, how], ...(p.n > 1 ? [[p.off, p.off.walk ? "Walk" : slowly(p.off) || "Jog very slowly, or walk", `${rest} ${again(p)}`]] : []), p.cool.walk ? COOL(p.cool) : jog(p.cool)]); };
  const WALK = a => [a, "Walk briskly", "Start your watch when you begin to jog."], COOL = a => [a, "Walk", "Let your breathing settle."], talk = `Say a full sentence. Can't? Walk.${heart}`;
  const breaks = x => x && (x.walk || x.week <= P.walkWeeks), turn = x => x.walk || [5, 1], size = x => x.min ? x.min + " min" : x.km + " km", say = Plan.amount;
  // What a run is made of, each part { s } by time or { m } by distance, with its own pace if you gave it one: warm, first (a slow start), on and off, n times or until the run is long enough, and cool.
  // on is null when nothing breaks up the run. A run with parts of its own brings them as x.parts. The pace of the on part is the run's own.
  // walk: true on warm, off or cool, when that part is walked in a run with n rounds.
  // each: the hard blocks one by one, when they differ in length. sets: how often that row comes, if more than once. n counts them all then, and on is the first.
  const partsOf = (id, x) => {
    if (x?.parts) return x.parts;
    const [n, m] = x?.reps || (id === "tempo" ? [4, 3] : [5, 3]), ends = { warm: { s: 300 }, cool: { s: 180 } };
    return { easy: () => breaks(x) ? { ...ends, on: { s: turn(x)[0] * 60 }, off: { s: turn(x)[1] * 60 } } : { ...ends, on: null },
      long: () => x?.walk ? partsOf("easy", x) : { ...ends, ...(!(x && x.km < 5) && { first: { m: 2000 } }), on: { m: 3000 }, off: { s: 60 } },
      tempo: () => ({ warm: { s: 600 }, n, on: { s: m * 60 }, off: { s: 90 }, cool: { s: 600 } }),
      intervals: () => ({ warm: { s: 600 }, n, on: { s: m * 60 }, off: { s: m * 60 }, cool: { s: 600 } }),
      strides: () => ({ n: 5, on: { s: 20 }, off: { s: 90 } }) }[id]?.();
  };
  // The pace of a part, in seconds per km. 0 for a walk, and for strides, which go by feel.
  const paceOf = (id, part, p) => id === "strides" ? 0 : part === "on" ? { tempo: T, intervals: I }[id] || E : p[part]?.walk ? 0 : p[part]?.pace || (part === "first" ? S : p.n ? part === "off" ? 600 : E : 0);
  const kinds = {
    easy: { line: "most of your running",
      quick: () => ({ cue: talk }),
      why: "It lets you run often without digging a hole you then have to climb out of. The engine grows here.",
      steps: x => { const p = partsOf("easy", x), calm = [`Jog slowly, ${around}`, "3 out of 10. You can say a full sentence out loud."]; return p.n ? rounds(p, ...calm, "Take the break before you need it.") : some(p.on ? [WALK(p.warm), ...(p.first ? [[p.first, slowly(p.first) || "Jog slower than you think you should", "3 out of 10. Almost silly slow."]] : []), [p.on, ...calm], [p.off, "Walk, even if you feel fine", `Take the break before you need it. Repeat until ${x?.km ? size(x) : "you're done"}.`], COOL(p.cool)] : [WALK(p.warm), [x?.km ? size(x) : "the run", ...calm], ["every km", "Say a sentence out loud", "Can't finish it in one breath? Walk for 1 minute, then jog slower."], ["last 5 min", "Keep the same pace", "No sprint at the end."], COOL(p.cool)]); },
      watch: C ? alarm + "When it buzzes, slow down or walk." : "Look at it afterwards, not on the way.", trap: "It will feel too slow. That's the point, so don't speed up because you feel good.", before: "Lay out your clothes and watch the night before, so there's nothing to decide in the morning.", from: "The talk test is from Fellrnr. The walk breaks are a rule of thumb for coming back." },
    long: { line: "easy, just longer",
      quick: x => ({ cue: x?.walk ? talk : `Full sentences all the way.${heart}` }),
      why: "It teaches your legs and your patience to last. This is the run that gets you round the race.",
      steps: x => x?.walk || x?.parts ? kinds.easy.steps(x) : some([WALK({ s: 300 }), ["first 2 km", G ? "Jog slower than you think you should" : `Jog at ${pace(S)} per km or slower`, "3 out of 10. Almost silly slow."], ["the rest", G ? "Jog, slow enough to talk" : `Jog at ${around}`, "Full sentences, all the way."], ["every 3 km", "Walk for 1 minute", "Drink something if you'll be out for over an hour."], ["hills", "Walk the steep ones", "Your heart rate should stay calm, not your pace."], COOL({ s: 180 })]),
      watch: alarm + "Late in the run your heart rate creeps up by itself, so slow down with it.", trap: "Starting at your normal pace. The first 2 km decide how the last 2 feel.", before: "Plan the time first: 10 km takes about an hour and a half with the walks. Pick a loop that passes home, in case you need to stop.", from: "No long run is more than about 10% longer than the last. That limit rests on limited evidence." },
    tempo: { line: "hard blocks with short jogs between",
      quick: () => ({ cue: "Hard is 7 out of 10: 3 or 4 words.<br>Every block the same speed." }),
      why: "It raises the speed you can hold before your breathing runs away from you.",
      steps: x => rounds(partsOf("tempo", x), G ? "Run hard but steady" : `Run hard but steady, about ${pace(T)} per km`, "7 out of 10. You can get out 3 or 4 words, not a sentence.", "Until your breathing calms down."),
      watch: "Build it once as a workout in Garmin Connect. The watch then beeps at every change.", trap: "Racing the first block. If you slow down, stop the blocks and jog home.", before: "Choose somewhere flat, or the treadmill. Keep heavy leg work away from the day before.", from: "The method is from Fellrnr. The pace is an estimate, so go by the 7 out of 10." },
    test: { line: "10 km, timed. sets the goal",
      quick: () => ({ out: 1, rows: [jog("10 min"), ["km 1", "hold back", pace(X + 8), ""], ["km 3", "hold it", pace(X), "", 1], ["km 9", "all in", "", "", 1]], cue: P.testLine || "An even run tells you more than a brave one." }),
      why: "It shows what you can really hold, so the race goal comes from a clock and not from hope.",
      steps: () => [["10 min", "Jog slowly", "3 out of 10."], ["km 1 to 2", `Run at about ${pace(X + 8)} per km`, "7 out of 10. Hold back."], ["km 3 to 8", `Settle at about ${pace(X)} per km`, "8 out of 10. One or two words at a time."], ["km 9 to 10", "Give what's left", "9 out of 10."], ["5 min", "Walk", "Done."]],
      watch: "Start a new lap after the warm-up, so the 10 km gets its own time.", trap: "Going out fast. An even run tells you more than a brave one that falls apart.", before: "Treat it like a small race: sleep well, eat what you know, pick a flat route.", from: "The cutoffs come from a race formula and judgment." },
    race: { line: "hold back, settle, then spend it",
      quick: () => ({ out: 1, rows: [["km 1", "hold back", G ? "" : pace(r1), ""], ["km " + (a + 1), "settle", G ? "" : pace(r2), ""], ["km " + (b + 1), "spend it", G ? "" : pace(r3), "", 1]], cue: `First ${a} km too easy? Good.` }),
      why: "The fitness is there by now. The only thing left to get wrong is the start.",
      steps: () => [["km 1 to " + a, G ? "Hold back" : `Hold back, ${pace(r1)} per km`, "4 out of 10. It should feel too easy. Let people pass."], [`km ${a + 1} to ${b}`, G ? "Settle in" : `Settle in at ${pace(r2)} per km`, "6 out of 10. Walk through the drink stations."], [`km ${b + 1} on`, G ? "Spend what's left" : `Spend what's left, ${pace(r3)} or faster`, "8 out of 10. Now you do the passing."]],
      watch: "Look at the pace for each km, not the pace right now, which jumps around.", trap: "Racing the start. Every second you grab early, you pay back late.", before: "Nothing new on the day: only shoes and clothes you've worn on a long run.", from: "A rule of thumb." + (P.testLine ? " The 10 km test sets the real paces." : "") },
    strides: { line: "20 quick seconds, then a full rest", not: 1,
      quick: () => ({ cue: "Fast, not flat out. Loose shoulders.<br>Outside, not on a treadmill." }),
      why: "They practise quick, tidy steps without tiring you out.", steps: x => { const p = partsOf("strides", x); return some([["first", "Finish an easy run", "Do these on flat ground at the end."], [p.on, "Run fast but relaxed", p.on.s === 20 ? "Speed up for 5 seconds, hold for 10, ease off for 5." : "Speed up gently, hold it, and ease off."], [p.off, "Walk", `Until you feel fresh again. Do these two ${p.n} times.`]]); },
      watch: "No need for it. Pick a lamp post and run to it.", trap: "Sprinting flat out. If you're clenching your jaw, it's too fast.", before: "Know your flat stretch before you set off. 60 to 80 metres is enough.", from: "Coaching practice." },
    intervals: { line: "very hard minutes, with as many easy ones between", not: 1,
      quick: () => ({ cue: "9 out of 10: one word at a time.<br>Finish with one more in you." }),
      why: "They lift your ceiling. That matters for a fast 10 km more than for a long race.", steps: x => rounds(partsOf("intervals", x), G ? "Run very hard" : `Run very hard, about ${pace(I)} per km`, "9 out of 10. One word at a time.", "Rest properly, or the next one is wasted."),
      watch: "Build it once as a workout in Garmin Connect, like the tempo run.", trap: "Going all out on the first one.", before: "Only when you've slept well and nothing hurts. Take an easy day on either side.", from: "Coaching practice." }
  };
  for (const [id, text] of Object.entries(P.traps || {})) if (kinds[id]) kinds[id].trap = text;
  // A planned run, block by block, for its picture: how long each takes at its pace, in minutes. lift is how high it stands: walking is low and hard is high.
  // The minutes are what the plan's paces add up to. A walk in the warm-up doesn't count towards the km, as on the watch.
  const blocks = (id, x) => {
    const at = (name, min, sec, lift, color, more) => ({ name, min, lift, color, sec: G ? 0 : sec, pace: G || !sec ? "" : pace(sec), kph: G || !sec ? "" : kph(sec), ...more }), EASY = "calm", MID = "long", HARD = "tough";
    const far = (from, to, sec, what, lift, color, more) => at(`km ${from + 1}${to > from + 1 ? " to " + (Number.isInteger(to) ? to : Math.ceil(to)) : ""}, ${what}`, (to - from) * sec / 60, sec, lift, color, { kph: "", ...more });
    if (id === "race") return [far(0, a, r1, "hold back", .55, EASY), far(a, b, r2, "settle", .75, MID, { main: 1 }), far(b, N, r3, "spend it", 1, HARD)];
    if (id === "test") return [at("jog 10 min", 10, E, .35, EASY), far(0, 2, X + 8, "hold back", .75, MID), far(2, 8, X, "hold it", .88, HARD, { main: 1 }), far(8, 10, X, "all in", 1, HARD, { pace: "" }), at("walk 5 min", 5, 0, .2, "", { walk: 1, kph: "5.5" })];
    const p = partsOf(id, x), out = []; let km = 0;
    // One part, or what is left of it when the run is over. real: the pace that its length is worked out with, also where none is shown.
    const put = (part, what, a, left = Infinity, mins = Infinity) => {
      if (a.m === 0 || a.s === 0) return;
      const walk = what === "walk", sec = paceOf(id, part, p), real = walk ? 655 : sec || T - 60, full = a.m ? a.m * real / 6e4 : a.s / 60, min = Math.min(mins, walk ? full : Math.min(full, left * real / 60)), cut = min < full - .1, easy = what === "easy jog" && !a.pace;
      const lift = walk ? .2 : p.n ? part === "on" ? { easy: .72, tempo: .88 }[id] || 1 : .48 : part === "first" && sec !== E ? sec > E ? .62 : .82 : .72;
      out.push(at(`${what} ${cut ? Math.max(1, Math.round(min)) + " min" : say(a)}`, min, easy ? 0 : sec, lift, walk ? "" : p.n ? part === "on" && id !== "easy" ? HARD : EASY : id === "long" ? MID : EASY, { ...(walk && { walk: 1, kph: "5.5" }), ...(easy && { kph: "6.0" }), ...(part === "on" && { main: 1 }), far: min * 60 / real, ...(a.m && { m: min * 6e4 / real }) }));
      km += min * 60 / real;
    };
    if (p.n) {
      const fast = id === "strides";
      if (fast) out.push(at("the end of an easy run", 5, E, .5, EASY, { far: 300 / E })); else put("warm", p.warm.walk ? "walk" : "jog", p.warm);
      for (let i = 0; i < p.n; i++) { put("on", fast ? "fast" : { easy: "run", tempo: "hard" }[id] || "very hard", p.each?.[i % p.each.length] || p.on); if (fast || p.n > 1) put("off", fast || p.off.walk ? "walk" : "easy jog", p.off); }
      if (!fast) put("cool", p.cool.walk ? "walk" : "jog", p.cool);
      return out;
    }
    put("warm", "walk", p.warm); km = 0; const before = out.length;
    // By time, every minute counts from the first jog. By distance, every km does.
    const gone = () => out.slice(before).reduce((a, b) => a + b.min, 0), left = () => x.min ? Infinity : x.km - km, mins = () => x.min ? x.min - gone() : Infinity, more = () => x.min ? mins() > .5 : left() > .15;
    if (!p.on) put("on", "jog", x.min ? { s: x.min * 60 } : { m: x.km * 1000 });
    else {
      if (p.first) put("first", "jog", p.first, left(), mins());
      while (more()) { put("on", "jog", p.on, left(), mins()); if (more()) put("off", "walk", p.off, Infinity, mins()); }
      if (out.at(-1).walk) out.pop();
    }
    put("cool", "walk", p.cool);
    return out;
  };
  return { kinds, guess: G, ceiling: C, blocks, partsOf, paceOf };
};
if (typeof module !== "undefined") module.exports = Guide;
