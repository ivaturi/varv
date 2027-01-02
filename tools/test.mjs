// How the plan moves, which run belongs where, what a run says, and that nothing personal is here. Run: node tools/test.mjs
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
const require = createRequire(import.meta.url), Plan = require("../js/plan.js");
globalThis.Plan = Plan; globalThis.localStorage = { getItem: () => null };
const Guide = require("../js/guide.js"), Store = require("../js/store.js");

// A made-up plan of six weeks
const plan = { race: { name: "the race", day: "2030-02-16", km: 10, goal: "0:55", paces: [340, 330, 320] }, start: "2030-01-07", days: [0, 2, 4, 5], warmup: [["2030-01-05", 2]], paces: { easy: 480, slow: 495, tempo: 400, test: 350, race: 330 }, ceiling: 140, zones: [110, 140, 155, 170], walkWeeks: 1, extra: { weekday: "fridays", from: "2030-01-21", checkpoint: "2030-01-20" }, testLine: "x",
  normal: [[3, 3, 0, 5], [3, 3, 0, 6], [3, [4, 3], 0, 7], [3, 3, 0, 8], [3, 3, 0, 5], [3, 3, 0, 10]] };
plan.more = plan.normal.map((w, i) => i > 1 && i < 5 ? [w[0], w[1], 2, w[3]] : w);
const longs = (done, now, more) => Plan.days(plan, done, now, more).filter(x => ["long", "race"].includes(x.kind)).map(x => x.km).join(" ");
assert.equal(longs({}, "2030-01-01"), "5 6 7 8 5 10");
assert.equal(longs({ "2030-01-12": {} }, "2030-01-15"), "5 6 7 8 5 10");
assert.equal(longs({}, "2030-01-13"), "5 6 7 8 5 10", "sunday is still in time");
assert.equal(longs({}, "2030-01-14"), "5 5 6 7 5 10", "the missed week comes back");
assert.equal(longs({ "2030-01-12": { km: 3.8 } }, "2030-01-14"), "5 6 7 8 5 10", "three quarters is enough");
assert.equal(longs({ "2030-01-12": { km: 3 } }, "2030-01-14"), "5 5 6 7 5 10");
assert.equal(longs({ "2030-01-12": {} }, "2030-01-28"), "5 6 6 5 5 10", "two empty weeks go back one more");
assert.equal(Plan.days(plan, {}, "2030-01-01", true).filter(x => Plan.at(x.day).getDay() === 5).length, 3);
assert.equal(Plan.days(plan, {}, "2030-01-01").find(x => x.kind === "race").day, plan.race.day);

assert.deepEqual(["2026-01-01", "2026-12-31", "2027-01-03", "2027-01-04", "2027-05-22", "2024-12-30", "2027-04-01"].map(Plan.week), [1, 53, 53, 1, 20, 1, 13]);

const own = (weeks, runs = {}, done = {}, now = "2030-01-01") => Plan.days(plan, done, now, { weeks, runs }), wk = (l, n) => l.filter(x => x.week === n).map(x => "mtwtfss"[(Plan.at(x.day).getDay() + 6) % 7] + (Plan.at(x.day).getDate()) + x.kind[0] + (x.reps ? x.reps.join("x") : x.km)).join(" ");
assert.deepEqual(own({}), Plan.days(plan, {}, "2030-01-01")); assert.equal(wk(own({ "2030-01-07": { days: [1, 3, 6] } }), 1), "t8e3 t10e3 s13l5"); assert.equal(wk(own({ "2030-01-21": { days: [0, 4, 5] } }), 3), "m21t4x3 f25e3 s26l7", "the hard run keeps away from the long one"); assert.equal(wk(own({ "2030-02-11": { days: [1, 4, 6] } }), 6), "t12e3 s16r10", "the race stays where it is, with a rest day before it");
// A run put in by hand after the last week is there, moves nothing before it, and a rest day there is nothing
{ const l = own({}, { "2030-06-04": { kind: "easy", km: 4 }, "2030-06-06": { rest: true } }), base = own({}); assert.deepEqual(l.slice(0, -1), base); assert.deepEqual([l.at(-1).day, l.at(-1).km, l.at(-1).after], ["2030-06-04", 4, true]); }
assert.equal(wk(own({}, { "2030-01-08": { kind: "intervals", reps: [5, 3] }, "2030-01-09": { rest: true } }), 1), "m7e3 t8i5x3 s12l5"); assert.equal(own({}, { "2030-01-12": { rest: true } }).find(x => x.day === "2030-01-19").km, 5, "without its long run, the week comes back"); assert.equal(own({}, { "2030-01-12": { rest: true }, "2030-01-11": { kind: "long", km: 5 } }).find(x => x.day === "2030-01-19").km, 6, "moved to friday, it counts"); assert.equal(own({}, { "2030-01-12": { rest: true, }, }, {}).length, own({}).length - 1);

// A plan made in the app: it ends on the race, grows gently, and gives every week the days you picked
const Make = require("../js/make.js"), make = o => Make.plan({ now: "2029-12-31", days: [1, 3, 5], level: "some", km: 4, min: 32, ...o }), race = { kind: "event", id: "e1", name: "the race", km: 10 };
for (const level of ["none", "some", "weekly"]) for (const km of [5, 10, 21.1, 42.2]) for (const picks of [[5], [1, 5], [1, 3, 5], [0, 1, 3, 5, 6]]) for (let w = 0; w < 40; w += 3) {
  const day = Plan.plus("2030-01-01", w * 7 + 5), { plan: p, error } = make({ goal: { ...race, km, day }, level, days: picks }); assert(!error);
  const l = Plan.days(p, {}, "2029-12-31", {}), own_ = l.filter(x => x.kind !== "race"); assert.equal(l.at(-1).kind, "race"); assert.equal(l.at(-1).day, day); assert(own_.every(x => x.km > 0 && picks.includes((Plan.at(x.day).getDay() + 6) % 7)));
  p.normal.slice(0, -2).reduce((far, r) => { assert(r[3] <= Math.max(far * 1.1, far + .5) + .5, `${far} to ${r[3]}`); return Math.max(far, r[3]); }, p.normal[0][3]);
}
const first5 = make({ goal: { kind: "distance", km: 5 }, level: "none", days: [1, 5] }).plan, all5 = Plan.days(first5, {}, "2029-12-31", {});
assert.equal(all5.at(-1).km, 5); assert.deepEqual(all5[0].walk, [1, 2]); assert(Plan.days(first5, {}, "2030-02-01", {}).at(-1).day > all5.at(-1).day, "weeks without a run make it longer, not harder"); assert.equal(Plan.days(first5, {}, "2030-02-01", {}).at(-1).km, 5);
assert(make({ goal: { ...race, day: "2030-01-05" }, now: "2030-01-02" }).error); assert(make({ goal: { ...race, km: 42.2, day: "2030-02-10" } }).short); assert(!make({ goal: { ...race, day: "2030-05-12" } }).short);
// Guessed paces settle after three calm runs. A new target moves the race, not the easy runs.
const calm = [500, 520, 510].map((p, i) => ({ id: "m" + i, day: "2030-01-0" + (i + 1), km: 4, s: p * 4 })); assert.equal(Plan.tune(first5, calm.slice(1)).guess, true); assert.equal(Plan.tune(first5, calm).guess, undefined); assert.equal(Plan.tune(first5, calm).paces.easy, 510); assert.equal(Plan.tune(first5, calm, () => 9).guess, true);
assert.equal(Plan.target(plan, 330), plan); const faster = Plan.target(plan, 300); assert.equal(faster.race.goal, "50:00"); assert.equal(faster.paces.easy, 480); assert(faster.paces.race < 300 && faster.paces.test < 350);
for (const p of [first5, make({ goal: { ...race, day: "2030-05-12" } }).plan, make({ goal: { kind: "keep" } }).plan]) { const g = Guide(p); for (const [id, k] of Object.entries(g.kinds)) for (const x of [null, { km: 4, week: 1 }, { km: 4, week: 1, walk: [1, 2] }]) assert(!/undefined|NaN|null/.test(JSON.stringify([k.quick(x).rows, k.quick(x).cue, k.steps(x), k.watch, k.from]).replace(/,null|null,/g, "")), id); for (const id of Object.keys(g.kinds)) assert(g.blocks(id, { km: 5, week: 99 }).every(b => b.min > 0 && b.lift > 0 && b.name), id); }
// A run by time: the minutes stay, and its blocks last that long, walks between them included
{ const l = Plan.days(first5, {}, "2000-01-01", { runs: { "2029-12-30": { kind: "easy", min: 30, km: 3.6, pace: 495 } } }), x = l.find(y => y.day === "2029-12-30"); if (x) assert.equal(x.min, 30); const g = Guide(first5); for (const [kind, min] of [["easy", 30], ["long", 90], ["easy", 7]]) for (const week of [1, 30]) { const b = g.blocks(kind, { km: min / 8, min, week }).slice(1, -1), sum = b.reduce((a, y) => a + y.min, 0); assert(Math.abs(sum - min) < 1.1, `${kind} ${min} in week ${week}: ${sum}`); } }
// A planned run in blocks: the km add up, nothing ends on a walk but the last, and one block is the main one
for (const p of [first5, make({ goal: { ...race, day: "2030-05-12" } }).plan]) { const g = Guide(p); for (const kind of ["easy", "long", "tempo", "intervals", "test", "race"]) for (const x of [{ km: 4, week: 1 }, { km: 4, week: 1, walk: [1, 2] }, { km: 6, week: 9 }, { km: 18, week: 30 }]) { const l = g.blocks(kind, x); assert(l.every(b => b.min > 0 && b.min < 400 && b.lift > 0 && b.lift <= 1 && !/undefined|NaN/.test(JSON.stringify(b))), kind); assert(l.some(b => b.main), kind); assert(!l.some((b, i) => i && b.walk && l[i - 1].walk), kind + " two walks"); } }

// Your own intervals: the blocks follow the parts, by time or distance, and a run without parts of its own stays what it was
{ const g = Guide(plan), parts = { warm: { s: 300 }, on: { m: 900 }, off: { m: 100 }, cool: { s: 180 } }, far = l => l.reduce((a, b) => a + (b.main || b.m && !b.walk ? b.far : 0), 0), easy = g.blocks("easy", { km: 6, parts });
  assert.equal(easy.filter(b => b.main).length, 6); assert(Math.abs(easy.slice(1, -1).reduce((a, b) => a + b.far, 0) - 5.9) < .01, "until 6 km, without the last walk"); assert.equal(easy[1].name, "jog 900 m"); assert(Math.abs(far(easy) - 5.4) < .01);
  const sets = { warm: { m: 1000 }, n: 5, on: { m: 800 }, off: { m: 400, pace: 540 }, cool: { s: 0 } }, l = g.blocks("tempo", { parts: sets }); assert.equal(l.length, 11, "nothing for a part of 0"); assert(Math.abs(l.reduce((a, b) => a + b.far, 0) - 7) < .01); assert.equal(l[2].pace, "9:00"); assert.equal(l[1].m, 800);
  for (const id of ["easy", "long", "tempo", "intervals", "strides"]) for (const x of [{ km: 5, week: 99 }, { km: 12, week: 99 }]) { const p = g.partsOf(id, x), shown = l => l.map(({ m, far, ...b }) => b); assert.deepEqual(shown(g.blocks(id, { ...x, parts: p })), shown(g.blocks(id, x)), id + ", the same once it's yours"); assert.doesNotMatch(JSON.stringify(g.kinds[id].steps({ parts: p })), /undefined|NaN|null/); }
  const x = Plan.days(plan, {}, "2030-01-01", { runs: { "2030-01-08": { kind: "tempo", km: 7, parts: sets, pace: 410 } } }).find(y => y.day === "2030-01-08"); assert.deepEqual([x.reps, x.unit, x.km, x.pace], [[5, 800], "m", 7, 410]);
  assert.deepEqual([{ s: 20 }, { s: 90 }, { s: 150 }, { s: 600 }, { m: 900 }, { m: 1200 }, { s: 0 }].map(Plan.amount), ["20 sec", "90 sec", "2:30 min", "10 min", "900 m", "1.2 km", "0 min"]);
  assert.deepEqual(Store.merge({ kinds: { easy: { pace: 500, at: "1" } } }, { kinds: { easy: { none: true, at: "2" }, tempo: { parts: sets, at: "1" } } }).kinds, { easy: { none: true, at: "2" }, tempo: { parts: sets, at: "1" } }); }

// A kind of your own: the day keeps which one it is, and two devices agree on the kind and on what you said a run was
// Coming runs go by what you made of their kind, except a day you changed yourself. One from before the change keeps what it was.
{ const T = "2030-01-16T12:00:00", get = (kinds, runs = {}, done = {}) => { const l = Plan.days(plan, done, "2030-01-01", { runs, kinds }); return day => l.find(x => x.day === day); }, easy = Plan.days(plan, {}, "2030-01-01").filter(x => x.kind === "easy" && x.week).map(x => x.day), before = easy.filter(d => d < "2030-01-16").at(-1), after = easy.find(d => d > "2030-01-16");
  const k = { easy: { pace: 420, at: T, old: [{ to: T }] } }, g = get(k, { [after]: { kind: "easy", km: 5, pace: 495 } }); assert.equal(g(before).pace, undefined); assert.equal(g(after).pace, 420, "a copy from before follows");
  assert.equal(get(k, { [after]: { kind: "easy", km: 5, pace: 480, told: true } })(after).pace, 480, "a day of your own stays");
  const on = { "2030-01-16": { kind: "easy", km: 5 } }; assert.equal(get(k, on)("2030-01-16").pace, 420); assert.equal(get(k, on, { "2030-01-16": { km: 5, at: "08:00" } })("2030-01-16").pace, undefined, "run before the change"); assert.equal(get(k, on, { "2030-01-16": { km: 5, at: "18:00" } })("2030-01-16").pace, 420, "and after it");
  const two = { easy: { at: "2030-02-01T12:00:00", old: [{ to: T }, { to: "2030-02-01T12:00:00", pace: 420 }] } }, h = get(two, { "2030-02-05": { kind: "easy", km: 5, pace: 420 } }); assert.equal(h(after).pace, 420, "what it was then"); assert.equal(h("2030-02-05").pace, undefined, "back to Varv's own");
  const own = { o1: { base: "intervals", at: T, km: 6, parts: { warm: { s: 300 }, n: 6, on: { m: 400 }, off: { s: 60 }, cool: { s: 300 } } } }, y = get(own, { [after]: { kind: "tempo", as: "o1", km: 5, parts: { n: 4, on: { s: 180 }, off: { s: 90 } } } })(after); assert.deepEqual([y.kind, y.reps, y.unit, y.km], ["intervals", [6, 400], "m", 6]); }
{ const x = Plan.days(plan, {}, "2030-01-01", { runs: { "2030-01-08": { kind: "easy", km: 5, as: "o1", parts: { warm: { s: 0 }, on: null, cool: { s: 0 } } } } }).find(y => y.day === "2030-01-08"); assert.deepEqual([x.as, x.kind, x.km], ["o1", "easy", 5]);
  const m = Store.merge({ kinds: { o1: { name: "a", base: "easy", at: "1" } }, done: { r: { kind: "o1", at: "2" } } }, { kinds: { o1: { name: "a", base: "easy", gone: true, at: "3" } }, done: { r: { feel: 3, at: "1" } } }); assert.equal(m.kinds.o1.gone, true); assert.equal(m.done.r.kind, "o1"); }

const days = Plan.days(plan, {}, "2030-01-01"), run = (id, day, km = 3) => ({ id, day, km });
assert.equal(Plan.match(days, [run("a", "2030-01-08")]).by["2030-01-07"].id, "a", "a day late still counts");
assert.deepEqual([...Plan.match(days, [run("a", "2029-12-01")]).used], []);
assert.equal(Plan.match(days, [run("a", "2030-01-12", 1), run("b", "2030-01-12", 5)]).by["2030-01-12"].id, "b", "the longest of the day");

const indoors = { id: "t", day: "2030-01-07", km: 5, s: 2000, stride: 1, splits: [[400, 120, 150, 1000]], track: [[500, 200, 120, 150, 9, 300]] }, real = Plan.adjust(indoors, { km: 4 });
assert.deepEqual([real.km, real.stride, real.splits[0][3], real.track[0][0], real.watchKm], [4, .8, 800, 400, 5]); assert.equal(Plan.adjust(indoors, { feel: 3 }), indoors);

assert.deepEqual([["1:50", 21.1], ["52:30", 10], ["1:05", 10], ["1:05:30", 10], ["25:00", 5], ["", 5], ["abc", 5]].map(([t, km]) => Plan.duration(t, km)), [6600, 3150, 3900, 3930, 1500, 0, 0]);
assert.deepEqual([["days", 3], ["weeks", 1], ["months", 1], ["months", 3], ["years", 1]].map(([kind, n]) => Plan.since({ kind, n }, "2030-05-31")), ["2030-05-29", "2030-05-25", "2030-05-01", "2030-03-01", "2029-06-01"]);
{ const p = (from, now, most) => { const l = Plan.pieces(from, now, most); assert(l.every((x, i) => !i || x.from === Plan.plus(l[i - 1].to, 1)), "no gaps"); assert(l.at(-1).from <= now && l.at(-1).to >= now); return [l.length, l[0].unit, l[0].from, l.at(-1).to].join(" "); };
  assert.deepEqual([p("2030-05-01", "2030-05-31"), p("2030-01-02", "2030-05-31"), p("2030-04-03", "2030-05-28", 8), p("2029-06-01", "2030-05-31", 12), p("2029-06-16", "2030-06-15", 12), p("2026-03-10", "2030-02-02")], ["31 day 2030-05-01 2030-05-31", "22 week 2029-12-31 2030-06-02", "8 week 2030-04-08 2030-06-02", "12 month 2029-06-01 2030-05-31", "12 month 2029-07-01 2030-06-30", "17 quarter 2026-01-01 2030-03-31"]); }
const onDay = [run("a", "2030-01-12", 1), run("b", "2030-01-12", 5)];
assert.equal(Plan.runOf({ day: "2030-01-12" }, onDay).id, "b"); assert.equal(Plan.runOf({ day: "2030-01-12", run: "a" }, onDay).id, "a"); assert.equal(Plan.runOf({ day: "2030-01-12", run: "none" }, onDay), undefined);

const twice = [run("a", "2030-01-12", 1), run("b", "2030-01-12", 5), run("c", "2030-01-13", 4)];
assert.equal(Plan.match(days, twice, { "2030-01-12": "a" }).by["2030-01-12"].id, "a", "your pick wins"); assert.equal(Plan.match(days, twice, { "2030-01-12": "c" }).by["2030-01-12"].id, "c"); assert.equal(Plan.match(days, twice, { "2030-01-12": "none" }).by["2030-01-12"], undefined); assert.equal(Plan.match(days, twice, { "2030-01-12": "gone" }).by["2030-01-12"].id, "b", "a pick that no longer exists is ignored");

const k = (...paces) => paces.map(p => [p, 135, 150, 1000]), easy = { kind: "easy", km: 4 }, read = (splits, planned) => Plan.read({ km: splits.length, splits }, { plan, planned });
assert.match(read(k(400, 405, 450, 480)).main, /^You faded/); assert.match(read(k(420, 400, 395, 390)).main, /^You got faster/); assert.match(read(k(400, 402, 401, 400)).main, /^Steady/); assert.match(read(k(360, 440, 350, 450)).main, /^Stop and go/);
assert.match(read(k(400, 400, 400, 400), easy).main, /^Too fast/); assert.equal(read(k(482, 485, 480, 484), easy).main, "That's what easy looks like."); assert.match(read(k(482, 485, 480, 484, 482, 483), easy).main, /^Further/); assert.match(read(k(480, 400, 480, 400), { kind: "tempo", km: 4 }).main, /^Your fastest/); assert.match(read(k(400)).main, /^Too short/);

const flat = Array.from({ length: 12 }, () => [250, 120, 130, 150, 8.5, 300]), gears = flat.map((x, i) => i % 4 < 2 ? [250, 90, 150, 160, 9.5, 280] : x), fade = flat.map((x, i) => [250, 100 + i * 4, 130 + i * 2, 150, 8.5, 300]);
const says = (l, u, k) => Plan.remarks(l, plan, u, k);
assert.deepEqual(says(flat), { pace: "You own this pace.", heart: "This is where the engine gets built." }); assert.match(says(gears).pace, /^Every surge/); assert.match(says(gears).heart, /hard day/); assert.match(says(gears).steps, /rhythm/); assert.match(says(fade).pace, /^You started faster/);
assert.match(says(flat, { bounce: 7.9, ground: 280 }).bounce, /low ceiling/); assert.equal(says(gears, {}, "tempo").pace, undefined); assert.equal(says(gears, {}, "race").heart, undefined); assert.deepEqual(says([]), {});
for (const l of [flat, gears, fade]) assert.doesNotMatch(Object.values(says(l, { bounce: 7, ground: 200 })).join(" "), /\d/, "a remark says what it means, not what it shows");

const shoes = { a: { since: "2030-01-01", base: 10, at: "1" }, b: { since: "2030-01-10", base: 0, at: "2" }, c: { base: 5, at: "1" } }, worn = [{ id: 1, day: "2030-01-05", km: 5 }, { id: 2, day: "2030-01-10", km: 7 }, { id: 3, day: "2030-01-11", km: 2, shoe: "c" }, { id: 4, day: "2030-01-12", km: 1 }];
assert.deepEqual(Plan.shoeKm(worn, x => x.id === 4 ? { shoe: "a" } : null, shoes), { a: 16, b: 7, c: 7 });
assert.equal(Store.merge({ shoes }, { shoes: { a: { base: 1, at: "2" } } }).shoes.a.base, 1);

const Wrapped = require("../js/wrapped.js"), year = [["2029-01-01", 5, "Great morning. I finally made it!"], ["2029-01-03", 8], ["2029-01-06", 6], ["2029-03-02", 7, "I'm back now!"], ["2029-05-05", 12, "Plan: 5 x 1k, 1k rest."]].map(([day, km, words], id) => ({ id, day, km, s: km * 400, at: "05:10", words }));
const about = { plan, now: "2029-12-31" }, drawn = key => Wrapped.like(key, year), tops = key => { const extra = drawn(key).map(c => c.top); return Wrapped.cards(year, key, about).map(c => c.top).filter(t => !extra.includes(t)); };
assert.deepEqual(tops("2029"), ["2029", "you ran", "your best months", "your longest", "your words, 1 january", "your day", "the quiet part", "next year"]); assert.deepEqual(tops("2029-02"), []); assert.deepEqual(tops("2029-05"), ["may", "you ran", "the quiet part"]);
assert.deepEqual(Wrapped.cards(year, "2029", about).find(c => c.rows).rows.map(r => [r.label, r.text]), [["distance", "january, 19 km"], ["time", "january, 2:06 h"], ["pace", "january, 6:40 per km"]]);
assert.equal(Wrapped.line("Plan: 5 x 1k, 1k rest."), null); assert.equal(Wrapped.line("My foot hurt a lot today!"), null); assert.ok(Wrapped.ready("2029-12", "2029-12-31") && Wrapped.ready("2029", "2029-12-31") && !Wrapped.ready("2029", "2029-12-30") && !Wrapped.ready("2030-01", "2030-01-30"));
for (const c of Wrapped.cards(year, "2029", about)) assert.doesNotMatch(JSON.stringify(c), /undefined|NaN/);
// The comparisons: worked out right, never twice the same kind, the same each time, two for a month and three for a year
const ran = (...l) => l.map(([day, km, s]) => ({ day, km, s })), find = (runs, key, top) => { for (let y = 2000; y < 2060; y++) { const c = Wrapped.like(y + key, runs.map(r => ({ ...r, day: y + r.day.slice(4) }))).find(c => c.top === top); if (c) return `${c.big}. ${c.text}`; } };
const far = ran(["2029-05-01", 411.1, 171360]);
assert.match(find(far, "", "in laps"), /^1,027 laps/); assert.match(find(far, "", "straight up"), /^the space station.*You ran 411\.$/); assert.match(find(far, "", "on foot from Bag End"), /^Weathertop\. About 385 km\. Rivendell is next\.$/); assert.match(find(far, "", "stood on end"), /^46 Everests/); assert.match(find(far, "", "over the sea"), /^52 crossings/); assert.match(find(far, "", "under the sea"), /^8 crossings/); assert.match(find(far, "", "end to end"), /^19 Manhattans/); assert.match(find(far, "", "in your time"), /^30 orbits/);
{ const t = [171360, 180000].map(s => { for (let y = 2000; y < 2060; y++) { const c = Wrapped.like(String(y), ran([y + "-05-01", 411, s])).find(c => /trilog/.test(c.big)); if (c) return c.big + ". " + c.text; } }); assert.match(t[0], /^four trilogies.*Nearly four times/); assert.match(t[1], /^four trilogies.*At least four times/); }
for (let y = 2025; y < 2060; y++) for (const key of [String(y), y + "-01", y + "-05"]) for (const km of [0, 1, 5, 20, 90, 411, 3000]) { const runs = km ? ran([y + "-01-03", km, km * 420], [y + "-05-01", km, km * 420]) : [], l = Wrapped.like(key, runs), most = key.length === 4 ? 3 : 2; assert.deepEqual(l, Wrapped.like(key, runs)); assert.ok(l.length <= most && (km < 20 || l.length === most), key + " " + km); assert.equal(new Set(l.map(c => c.top)).size, l.length); assert.doesNotMatch(JSON.stringify(l), /undefined|NaN|null|"0 |"1 /); }
{ const same = Array.from({ length: 12 }, (_, i) => `2029-${String(i + 1).padStart(2, "0")}`), runs = ran(...same.map(k => [k + "-05", 90, 37800])); for (let i = 1; i < 12; i++) { const a = Wrapped.like(same[i - 1], runs).map(c => c.top + c.big); assert.ok(Wrapped.like(same[i], runs).every(c => !a.includes(c.top + c.big)), same[i] + " repeats the month before"); } }

const guide = Guide(plan);
for (const [id, g] of Object.entries(guide.kinds)) for (const x of [null, days.find(d => d.kind === id)]) { assert.ok(g.quick(x || null).cue && g.steps(x || null).every(s => s.length === 3), id); assert.doesNotMatch(JSON.stringify([g.quick(x || null), g.steps(x || null), g.trap, g.watch]), /undefined|NaN/, id); }
const one = { done: { a: { on: true, at: "2" }, b: { on: true, at: "1" } }, changedAt: "2" }, two = { done: { a: { on: false, at: "3" } }, more: { on: true, at: "1" }, changedAt: "3" };
assert.deepEqual(Store.merge(one, two), Store.merge(two, one)); assert.equal(Store.merge(one, two).done.a.on, false);
assert.deepEqual(Store.merge({ sleep: { a: { min: 1, at: "1" } } }, { sleep: { a: { min: 2, at: "2" } } }).sleep.a.min, 2);

// An empty plan: only what you put in, what you ran before stays, and the paces come along. Plans you put away add up between devices.
{ const old = { paces: { easy: 400, tempo: 340, test: 320, race: 350 }, ceiling: 140, zones: [1, 2, 3, 4] }, e = Make.empty({ now: "2030-01-03", old, past: [{ day: "2030-01-02", kind: "easy", km: 5 }] }), runs = { "2030-01-05": { kind: "easy", km: 4 }, "2031-03-01": { kind: "long", km: 12 } };
  assert.equal(e.paces.easy, 400); assert.equal(e.guess, undefined); assert.equal(Make.empty({ now: "2030-01-03" }).guess, true); assert.deepEqual(Plan.days(e, {}, "2030-01-03", {}).map(x => x.day), ["2030-01-02"]); assert.deepEqual(Plan.days(e, {}, "2030-06-03", { runs }).map(x => x.km), [5, 4, 12]);
  const a = { plans: { p1: { plan: e, weeks: {}, runs, at: "1" } } }, b = { plans: { p1: { gone: true, at: "2" }, first: { weeks: {}, runs: {}, at: "1" } } }; assert.deepEqual(Store.merge(a, b), Store.merge(b, a)); assert.equal(Store.merge(a, b).plans.p1.gone, true); assert(Store.merge(a, b).plans.first); }
// Weight: made-up numbers. The average looks back four weeks and no further, and the newest entry for a day wins.
assert.deepEqual(Plan.steady([["2030-01-01", 80], ["2030-01-28", 82], ["2030-01-29", 84], ["2030-04-01", 70]].map(([day, kg]) => ({ day, kg }))).map(w => w.mean), [80, 81, 83, 70]); assert.deepEqual(Plan.steady([]), []);
{ const w = (kg, at) => ({ weight: { "2030-01-01": kg ? { kg, at } : { none: true, at } } }); assert.equal(Store.merge(w(80, "1"), w(81, "2")).weight["2030-01-01"].kg, 81); assert.deepEqual(Store.merge(w(80, "1"), w(0, "3")), Store.merge(w(0, "3"), w(80, "1"))); assert.equal(Store.merge(w(80, "1"), w(0, "3")).weight["2030-01-01"].none, true); }

// Hills: a made-up course at sea level, with a wobble in the heights. Nothing of where it is stays.
const Hills = require("../js/hills.js"), shape = (bumps, n = 1000) => Array.from({ length: n + 1 }, (_, i) => { const km = i * 10 / n; return [km * 1000, bumps.reduce((h, [from, to, m]) => h + m * Math.min(1, Math.max(0, (km - from) / (to - from))), 0) + Math.sin(i * 1.7)]; });
const file = (l, tag = "trkpt", ele = true) => `<?xml version="1.0"?><gpx version="1.1"><trk><trkseg>${l.map(([d, h]) => `<${tag} lon="0" lat="${d / 111195}">${ele ? `<ele>${h.toFixed(1)}</ele>` : ""}</${tag}>`).join("")}</trkseg></trk></gpx>`;
const one_ = Hills.gpx(file(shape([[2, 3, 40], [3, 4, -40], [6, 6.6, 75], [7, 9, -75]])));
assert.deepEqual(Object.keys(one_), ["km", "up", "h"]); assert(Math.abs(one_.km - 10) < .02 && one_.h.length >= 200 && Math.abs(one_.up - 115) <= 4, one_.km + " " + one_.up);
assert.deepEqual(Hills.climbs(one_).map(c => [Math.round(c.from / 1000), Math.round(c.gain / 10)]), [[2, 4], [6, 7]]); assert.equal(Hills.big(one_).length, 1);
assert.equal(Hills.advice(one_).main, "Save yourself for the climb at about 6 km."); assert.match(Hills.advice(one_).why, /^Walk/);
const say_ = b => Hills.advice(Hills.profile(shape(b))); assert.equal(say_([]).main, "No climb to save yourself for."); assert.match(say_([[.1, 1, 60]]).main, /early, right at the start/); assert.match(say_([[4, 6, 90]]).why, /^Slow down/);
assert.equal(say_([[1, 1.5, 60], [2, 3, -60], [6, 6.5, 60], [7, 8, -60]]).main, "Save yourself for the last big climb, at about 6 km.");
assert.equal(Hills.up([0, 1, 0, 1, 0, 1, 0]), 0); assert.equal(Hills.up([0, 10, 8, 20, 0]), 20); assert.equal(Hills.up([-5, 5]), 10);
assert.equal(Hills.gpx(file(shape([[6, 7, 70]]), "rtept")).up > 60, true); assert.throws(() => Hills.gpx(file(shape([]), "trkpt", false)), /no heights/); assert.throws(() => Hills.gpx("<html>"), /isn't a GPX/); assert.throws(() => Hills.gpx("<gpx></gpx>"), /no route/);

// Every run of a long plan gets a quote, never the same twice in a row, short enough for a small phone
const Quotes = require("../js/quotes.js"); assert.equal(new Set(Quotes.map(q => q[0])).size, Quotes.length); assert.equal(Quotes.of(1), Quotes[0]); assert.equal(Quotes.of(0), Quotes.at(-1)); assert.equal(Quotes.of(Quotes.length + 1), Quotes[0]);
Quotes.forEach((q, i) => { assert(q.length === 3 && q.every(t => t && t === t.trim()) && q[0].length < 140, q[0]); assert.notEqual(q[1], Quotes.of(i + 2)[1], q[0]); });
// The headline on home after a run: true of the run, and the drawing that goes with it
const Cheer = require("../js/cheer.js"); { let n = 0; const r = (day, km, o = {}) => ({ id: "r" + ++n, day, at: "17:00", km, s: km * 400, ...o }), base = ["04", "06", "08", "11", "13", "15"].map((d, i) => r("2030-03-" + d, i === 2 ? 9 : 5)), say = (run, o = {}, l = base) => { const c = Cheer.of(run, { kind: "easy", runs: [...l, run], week: { of: 3, left: 1 }, ...o }); return [c.fact, c.view, c.why]; };
  assert.deepEqual(say(r("2030-03-18", 5)), ["run", "sun", "5 km in 33 minutes."]); assert.deepEqual(say(r("2030-03-18", 5), { week: { of: 3, left: 0 } }), ["week", "road", "3 runs planned, 3 done."]); assert.deepEqual(say(r("2030-04-18", 5)), ["back", "full", "5 km, after 34 days away."]); assert.deepEqual(say(r("2030-03-18", 9.1)), ["record", "full", "9.1 km, your longest run yet."]);
  assert.deepEqual(say(r("2030-03-18", 6.3), { x: { km: 5 } }), ["more", "sun", "5 km was the plan. You ran 6.3."]); assert.equal(say(r("2030-03-18", 5.3), { x: { km: 5 } })[0], "run", "a little further is just the run"); assert.equal(say(r("2030-03-18", 6.3), { x: { km: 5, min: 30 } })[0], "run", "a run by time had no km to beat"); assert.equal(say(r("2030-03-18", 3), { x: { km: 5 } })[0], "run", "a shorter run is never held against you");
  assert.deepEqual(say(r("2030-03-18", 10, { name: "the race", s: 4380 }), { kind: "race" }), ["race", "full", "The race, in 1h 13."]); assert.equal(say(r("2030-03-18", 5), { kind: "tempo", x: { reps: [4, 3] } })[2], "4 × 3 minutes, all behind you."); assert.equal(say(r("2030-03-18", 5), {}, [])[0], "run", "a first run"); const far = [r("2030-01-02", 12), ...["02-20", "02-27", "03-04", "03-11"].map(d => r("2030-" + d, 5))]; assert.deepEqual(say(r("2030-03-18", 8), {}, far), ["longest", "full", "8 km, your longest since January."]);
  const many = Array.from({ length: 60 }, (_, i) => r(Plan.plus("2030-03-04", i), 5, { at: i % 2 ? "06:30" : "17:00" })), heads = many.slice(6).map((x, i) => Cheer.of(x, { kind: "easy", runs: many.slice(0, 7 + i), week: { of: 3, left: 1 } }).head); heads.forEach((h, i) => assert(i < 2 || !heads.slice(i - 2, i).includes(h), h)); for (const l of Object.values(Cheer.SAY)) for (const h of l) assert(h.length < 40 && h.endsWith("."), h); }
// After a run comes a line from a tale: a year or more of runs without the same one, never the same source twice in a row, and none that home shows before a run
const Tales = require("../js/tales.js"), plain = s => s.toLowerCase().replace(/[^a-z]+/g, " ").trim(); assert(Tales.length >= 365); assert.equal(new Set([...Tales, ...Quotes].map(q => plain(q[0]))).size, Tales.length + Quotes.length); assert.equal(Tales.of(1), Tales[0]); assert.equal(Tales.of(0), Tales.at(-1)); assert.equal(Tales.of(Tales.length + 1), Tales[0]);
Tales.forEach((q, i) => { assert(q.length === 3 && q.every(t => t && t === t.trim()) && q[0].length <= 115 && q[0].split("|").length <= 3 && (q[1] + ", " + q[2]).length <= 50 && !/--|['"]/.test(q.join("")), q.join(", ")); assert.notEqual(q[1], Tales.of(i + 2)[1], q[0]); });
const text = f => readFileSync(new URL("../" + f, import.meta.url), "utf8"), version = text("js/app.js").match(/VERSION = "(.+?)"/)[1];
assert.deepEqual([...new Set(text("index.html").match(/\?v=[\d.]+/g))], [`?v=${version}`]);
assert.equal(text("CHANGELOG.md").match(/^## (\S+) · /m)[1], version);
new Function(text("js/app.js")); // a slip in the screens would otherwise pass and leave the page empty
// Pace zones come from the easy and the tempo pace, always from slow to fast, and not from a guess
{ const z = Plan.paceZones({ paces: { easy: 400, tempo: 300 } }); assert.deepEqual(z, [350, 313, 272, 227]); assert.deepEqual([500, 350, 349, 300, 250, 200].map(s => Plan.zoneOfPace(s, z)), [0, 0, 1, 2, 3, 4]); assert.equal(Plan.PACES.length, 5); for (const p of [{ guess: true, paces: { easy: 400, tempo: 300 } }, { paces: { easy: 300, tempo: 300 } }, {}, undefined]) assert.equal(Plan.paceZones(p), null); assert.deepEqual([90, 110, 111, 171].map(b => Plan.zoneOfHeart(b, [110, 130, 150, 170])), [0, 0, 1, 4]); }
for (const f of ["index.html", "js/plan.js", "js/guide.js", "js/store.js", "js/app.js", "js/chart.js", "js/hills.js", "js/wrapped.js", "js/quotes.js", "js/tales.js", "js/cheer.js", "README.md", "CHANGELOG.md", "docs/vision.md", "docs/ideas.md", "docs/learning-log.md"]) assert.doesNotMatch(text(f), /göteborg|varvet|midnatt|activities\/\d|2:15|github_pat_\w/i, f + " says nothing personal");
console.log("All good.");
