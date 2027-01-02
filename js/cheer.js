// What home says when the day's run is done: a headline, and the fact behind it. No screens here, so tools/test.mjs can try it.
// Every line is true of the run and glad about it. A short or a slow run is never held against you: then it's simply a run that you did.
const Cheer = (() => {
  const { at } = Plan, one = v => String(+v.toFixed(1)), apart = (a, b) => Math.round((at(b) - at(a)) / 864e5), month = day => at(day).toLocaleDateString("en-GB", { month: "long" });
  const time = s => { const m = Math.round(s / 60); return m < 60 ? `${m} minutes` : `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, "0")}`; };
  // Three voices take turns in every list: proud, playful, and the storyteller
  const SAY = {
    race: ["That’s a finish line.", "Wear the medal to dinner.", "And the crowd went home with a story."],
    back: ["Look who’s back.", "Your shoes missed you.", "The traveller returns."],
    record: ["Further than ever.", "New record. Cake is in order.", "Past the edge of the map."],
    longest: ["Look how far you went.", "Your legs would like a word.", "The long road, and you took it."],
    more: ["You had more in you.", "The plan couldn’t keep up.", "The road went on, and so did you."],
    week: ["That’s the whole week.", "Nothing left to run but a bath.", "And so the week was won."],
    hard: ["You did the hard one.", "Breathing is allowed again.", "You went into the fire, and out again."],
    early: ["Done before most begin.", "The couch is all yours.", "You were up before the dragons."],
    run: ["You showed up.", "Snacks are now a right.", "One more tale for the road.", "That one’s in your legs now.", "Shoes off, feet up.", "Home again, and a little stronger."],
  };
  // run: the run. x: what was planned, if anything. kind: its kind. runs: every run there is. left: how many of the week's planned runs are still open, and of how many.
  function facts(run, { x, kind, runs, week }) {
    const before = runs.filter(r => r.id !== run.id && r.day + (r.at || "") < run.day + (run.at || "")).sort((a, b) => a.day < b.day ? 1 : -1), km = `${one(run.km)} km`, out = [], add = (k, why, big) => out.push({ k, why, big });
    const gap = before.length ? apart(before[0].day, run.day) : 0, longer = before.find(r => r.km >= run.km), since = longer && apart(longer.day, run.day);
    if (run.name || kind === "race") add("race", `${run.name ? run.name[0].toUpperCase() + run.name.slice(1) : km}, in ${time(run.s)}.`, true);
    if (gap >= 14) add("back", `${km}, after ${gap} days away.`, true);
    if (before.length >= 5 && !longer) add("record", `${km}, your longest run yet.`, true);
    if (x?.km && !x.min && !x.reps && !x.parts?.n && kind !== "race" && run.km >= x.km * 1.15 && run.km - x.km >= .5) add("more", `${one(x.km)} km was the plan. You ran ${one(run.km)}.`, true);
    if (since >= 42) add("longest", `${km}, your longest since ${longer.name || (since > 330 ? month(longer.day) + " " + longer.day.slice(0, 4) : month(longer.day))}.`, true);
    if (week && week.of > 1 && !week.left) add("week", `${week.of} runs planned, ${week.of} done.`, true);
    if (["tempo", "intervals", "test"].includes(kind)) add("hard", x?.reps ? `${x.reps[0]} × ${x.reps[1]} ${{ m: "metres", km: "km", sec: "seconds" }[x.unit] || "minutes"}, all behind you.` : `${km} in ${time(run.s)}.`, true);
    const [h, m] = (run.at || "").split(":").map(Number), end = h * 60 + m + run.s / 60;
    if (end < 540) add("early", `${km}, and it wasn’t even ${end < 420 ? "seven" : end < 480 ? "eight" : "nine"}.`);
    add("run", `${km} in ${time(run.s)}.`);
    return { l: out, n: before.length + 1 };
  }
  // The run picks its drawing too: a big moment fills the screen, the end of a week shows the road to the last run of the plan, and every other day gets a sun.
  const view = l => { const has = (...k) => l.some(f => k.includes(f.k)); return has("race", "back", "record") ? "full" : has("week") ? "road" : has("longest") ? "full" : "sun"; };
  // The strongest fact speaks. On an ordinary day the small ones take turns. The voice moves on with each run.
  function of(run, about) {
    const { l, n } = facts(run, about), f = l.find(y => y.big) || l[n % l.length], heads = SAY[f.k];
    return { head: heads[(f.big ? n : Math.floor(n / l.length)) % heads.length], why: f.why, n, fact: f.k, view: view(l) };
  }
  return { of, SAY };
})();
if (typeof module !== "undefined") module.exports = Cheer;
