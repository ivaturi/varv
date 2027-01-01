// The kinds of runs and the notes. The numbers come from the plan, so nothing here is about anyone in particular.
// quick: [how long, what, min per km, km per hour on a treadmill, hard?], or { times, rows } for a part that repeats. steps says the same in full.
const Guide = P => {
  const { pace, kph } = Plan, G = !!P.guess, two = s => G ? ["", ""] : [pace(s), kph(s)], E = P.paces.easy, S = P.paces.slow, T = P.paces.tempo, X = P.paces.test, I = P.paces.intervals || T - 20, C = P.ceiling, [r1, r2, r3] = P.race?.paces || [P.paces.race + 5, P.paces.race, P.paces.race - 5], N = P.race?.km || 10, a = Math.max(1, Math.round(N * .24)), b = Math.max(a + 1, Math.round(N * .71));
  const walk = n => [n, "walk", "", "5.5"], jog = (n, s = E) => [n, "jog", ...two(s)], around = G ? "slow enough to talk" : `${pace(E - 15)} to ${pace(E + 15)} per km`, heart = C ? `<br>Heart rate up to ${C}.` : "", alarm = C ? `Set a heart rate alert at ${C}. ` : "";
  const WALK = ["5 min", "Walk briskly", "Start your watch when you begin to jog."], COOL = ["3 min", "Walk", "Let your breathing settle."], talk = `Say a full sentence. Can't? Walk.${heart}`;
  const breaks = x => x && (x.walk || x.week <= P.walkWeeks), turn = x => x.walk || [5, 1], reps = x => x?.reps || [4, 3], size = x => x.min ? x.min + " min" : x.km + " km";
  const kinds = {
    easy: { line: "most of your running",
      quick: x => ({ rows: breaks(x) ? [walk("5 min"), { times: `until ${size(x)}`, rows: [jog(turn(x)[0] + " min"), walk(turn(x)[1] + " min")] }, walk("3 min")] : [walk("5 min"), jog(x ? size(x) : "the run"), walk("3 min")], cue: talk }),
      why: "It lets you run often without digging a hole you then have to climb out of. The engine grows here.",
      steps: x => breaks(x) ? [WALK, [turn(x)[0] + " min", `Jog slowly, ${around}`, "3 out of 10. You can say a full sentence out loud."], [turn(x)[1] + " min", "Walk, even if you feel fine", `Take the break before you need it. Repeat until ${size(x)}.`], COOL] : [WALK, [x ? size(x) : "the run", `Jog slowly, ${around}`, "3 out of 10. You can say a full sentence out loud."], ["every km", "Say a sentence out loud", "Can't finish it in one breath? Walk for 1 minute, then jog slower."], ["last 5 min", "Keep the same pace", "No sprint at the end."], COOL],
      watch: C ? alarm + "When it buzzes, slow down or walk." : "Look at it afterwards, not on the way.", trap: "It will feel too slow. That's the point, so don't speed up because you feel good.", before: "Lay out your clothes and watch the night before, so there's nothing to decide in the morning.", from: "The talk test is from Fellrnr. The walk breaks are a rule of thumb for coming back." },
    long: { line: "easy, just longer",
      quick: x => x?.walk ? kinds.easy.quick(x) : ({ rows: [walk("5 min"), ...(x && x.km < 5 ? [] : [jog("2 km", S)]), { times: x ? `until ${size(x)}` : "then repeat", rows: [jog("3 km"), walk("1 min")] }, walk("3 min")], cue: `Full sentences all the way.${heart}` }),
      why: "It teaches your legs and your patience to last. This is the run that gets you round the race.",
      steps: x => x?.walk ? kinds.easy.steps(x) : [WALK, ["first 2 km", G ? "Jog slower than you think you should" : `Jog at ${pace(S)} per km or slower`, "3 out of 10. Almost silly slow."], ["the rest", G ? "Jog, slow enough to talk" : `Jog at ${around}`, "Full sentences, all the way."], ["every 3 km", "Walk for 1 minute", "Drink something if you'll be out for over an hour."], ["hills", "Walk the steep ones", "Your heart rate should stay calm, not your pace."], COOL],
      watch: alarm + "Late in the run your heart rate creeps up by itself, so slow down with it.", trap: "Starting at your normal pace. The first 2 km decide how the last 2 feel.", before: "Plan the time first: 10 km takes about an hour and a half with the walks. Pick a loop that passes home, in case you need to stop.", from: "No long run is more than about 10% longer than the last. That limit rests on limited evidence." },
    tempo: { line: "hard blocks with short jogs between",
      quick: x => { const [n, m] = reps(x); return { rows: [jog("10 min"), { times: `${n} times`, rows: [[m + " min", "hard", ...two(T), 1], ["90 sec", "easy jog", "", "6.0"]] }, jog("10 min")], cue: "Hard is 7 out of 10: 3 or 4 words.<br>Every block the same speed." }; },
      why: "It raises the speed you can hold before your breathing runs away from you.",
      steps: x => { const [n, m] = reps(x); return [["10 min", `Jog slowly, ${around}`, "3 out of 10."], [m + " min", G ? "Run hard but steady" : `Run hard but steady, about ${pace(T)} per km`, "7 out of 10. You can get out 3 or 4 words, not a sentence."], ["90 sec", "Jog very slowly, or walk", `Until your breathing calms down. Do these two ${n} times.`], ["10 min", "Jog slowly", "3 out of 10."]]; },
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
      quick: () => ({ out: 1, rows: [["first", "easy run", "", ""], { times: "5 times", rows: [["20 sec", "fast", "", "", 1], walk("90 sec")] }], cue: "Fast, not flat out. Loose shoulders.<br>Outside, not on a treadmill." }),
      why: "They practise quick, tidy steps without tiring you out.", steps: () => [["first", "Finish an easy run", "Do these on flat ground at the end."], ["20 sec", "Run fast but relaxed", "Speed up for 5 seconds, hold for 10, ease off for 5."], ["90 sec", "Walk", "Until you feel fresh again. Do these two 5 times."]],
      watch: "No need for it. Pick a lamp post and run to it.", trap: "Sprinting flat out. If you're clenching your jaw, it's too fast.", before: "Know your flat stretch before you set off. 60 to 80 metres is enough.", from: "Coaching practice." },
    intervals: { line: "very hard minutes, with as many easy ones between", not: 1,
      quick: x => { const [n, m] = x?.reps || [5, 3]; return { rows: [jog("10 min"), { times: `${n} times`, rows: [[m + " min", "very hard", ...two(I), 1], [m + " min", "easy jog", "", "6.0"]] }, jog("10 min")], cue: "9 out of 10: one word at a time.<br>Finish with one more in you." }; },
      why: "They lift your ceiling. That matters for a fast 10 km more than for a long race.", steps: x => { const [n, m] = x?.reps || [5, 3]; return [["10 min", "Jog slowly", "3 out of 10."], [m + " min", G ? "Run very hard" : `Run very hard, about ${pace(I)} per km`, "9 out of 10. One word at a time."], [m + " min", "Jog very slowly, or walk", `Rest properly, or the next one is wasted. Do these two ${n} times.`], ["10 min", "Jog slowly", "3 out of 10."]]; },
      watch: "Build it once as a workout in Garmin Connect, like the tempo run.", trap: "Going all out on the first one.", before: "Only when you've slept well and nothing hurts. Take an easy day on either side.", from: "Coaching practice." }
  };
  for (const [id, text] of Object.entries(P.traps || {})) if (kinds[id]) kinds[id].trap = text;
  const [z1, z2, z3, z4] = P.zones || [];
  const notes = [
    ["how easy is easy?", "Say a full sentence out loud. If you have to break it up to breathe, you're going too fast. Slow down or walk.", "Fellrnr"],
...(P.zones ? [["heart rate zones", [`to ${z1}: very easy`, `${z1 + 1} to ${z2}: easy runs live here`, `${z2 + 1} to ${z3}: the grey middle, try to avoid it`, `${z3 + 1} to ${z4}: tempo`, `${z4 + 1} and up: very hard`], "An estimate from your max heart rate. When it disagrees with the talk test, trust the talk test."]] : []),
    ["steps per minute", "On easy runs, try about 5% more steps than you usually take, with shorter steps, not faster running. Think of a bike in a lower gear.", "Studies tested 5 to 10% above a runner's normal rate"],
    ["sore, or hurt?", "A dull ache in both legs that fades as you warm up is normal. Stop if pain is sharp, sits in one spot, gets worse as you run or changes how you run. If it's still there after a few days, see a physio.", "General guidance, not a diagnosis"],
    ["i missed a run", "A short one: let it go. The long run, or a whole week: the same week comes back. Two empty weeks: the plan goes back one more. You don't have to work it out, it moves by itself.", "Rule of thumb"],
    ["i ran more, or less", "More: it's done, and the plan stays the same. You can't bank km. Less: it counts. The long run counts from three quarters of its distance.", "Rule of thumb"],
    ["how fast can i build?", "Make one run longer or harder at a time. A single run much longer than anything in the past month is the risky kind.", "Fellrnr. Limited evidence"],
    ["running and the gym", "Keep heavy squats and deadlifts away from the run that matters most that week.", "Fellrnr"],
    ["dark and ice", "Wear something reflective and a headlamp. On ice use studded shoes, or take the treadmill. It counts.", "Common sense"]];
  // A planned run, block by block, for its picture: how long each takes at its pace, in minutes. lift is how high it stands: walking is low and hard is high.
  // The minutes are what the plan's paces add up to. A walk in the warm-up doesn't count towards the km, as on the watch.
  const blocks = (id, x) => {
    const at = (name, min, sec, lift, color, more) => ({ name, min, lift, color, pace: G || !sec ? "" : pace(sec), kph: G || !sec ? "" : kph(sec), ...more }), EASY = "calm", MID = "long", HARD = "tough";
    const far = (from, to, sec, what, lift, color, more) => at(`km ${from + 1}${to > from + 1 ? " to " + (Number.isInteger(to) ? to : Math.ceil(to)) : ""}, ${what}`, (to - from) * sec / 60, sec, lift, color, { kph: "", ...more });
    if (id === "race") return [far(0, a, r1, "hold back", .55, EASY), far(a, b, r2, "settle", .75, MID, { main: 1 }), far(b, N, r3, "spend it", 1, HARD)];
    if (id === "test") return [at("jog 10 min", 10, E, .35, EASY), far(0, 2, X + 8, "hold back", .75, MID), far(2, 8, X, "hold it", .88, HARD, { main: 1 }), far(8, 10, X, "all in", 1, HARD, { pace: "" }), at("walk 5 min", 5, 0, .2, "", { walk: 1, kph: "5.5" })];
    const fast = { tempo: T, intervals: I }[id], out = []; let km = 0;
    // One step of the card, or what is left of it when the km run out
    const put = ([size, what, , , h], left = Infinity, mins = Infinity) => {
      const walk = what === "walk", sec = walk ? 655 : h ? fast : what === "easy jog" ? 600 : id === "long" && size === "2 km" ? S : E, n = parseFloat(size), full = /km$/.test(size) ? n * sec / 60 : /sec$/.test(size) ? n / 60 : n, min = Math.min(mins, walk ? full : Math.min(full, left * sec / 60)), cut = min < full - .1;
      out.push(at(`${what} ${cut ? Math.max(1, Math.round(min)) + " min" : size}`, min, walk || what === "easy jog" ? 0 : sec, walk ? .2 : h ? 1 : fast ? .48 : sec === S && S !== E ? .62 : .72, walk ? "" : h ? HARD : id === "long" ? MID : EASY, { ...(walk && { walk: 1, kph: "5.5" }), ...(what === "easy jog" && { kph: "6.0" }), ...((h || !fast && !walk && sec === E) && { main: 1 }) }));
      return min * 60 / sec;
    };
    for (const r of kinds[id].quick(x).rows) {
      if (!r.rows) { const d = put(r); if (r[1] !== "walk") km += d; }
      else if (/^until/.test(r.times)) {
        // By time, every minute counts from the first jog. By distance, every km does.
        let t = out.reduce((a, b) => a + (b.walk ? 0 : b.min), 0); const more = () => x.min ? x.min - t > .5 : x.km - km > .15;
        while (more()) for (const s of r.rows) if (more()) { km += put(s, x.min ? Infinity : x.km - km, x.min ? x.min - t : Infinity); t += out.at(-1).min; } if (out.at(-1).walk) out.pop(); }
      else for (let i = parseInt(r.times); i > 0; i--) r.rows.forEach(s => put(s));
    }
    return out;
  };
  return { kinds, notes, guess: G, ceiling: C, blocks };
};
if (typeof module !== "undefined") module.exports = Guide;
