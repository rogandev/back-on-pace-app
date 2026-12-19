import assert from "node:assert/strict";
import test from "node:test";
import { distanceForPreset, newRacePlan, planRace, readRacePlan, STORAGE_KEY, withPaceGroup, withSplitPace } from "./racePlan.js";

const plan = (extra = {}) => ({ ...newRacePlan(), preset: "", distance: "26.2", ...extra });
const group = (profile, from, to, pace, replaceIndex) => withPaceGroup(profile, { from, to, pace }, replaceIndex);
const near = (a,b) => assert.ok(Math.abs(a-b) < 0.00001, `${a} did not match ${b}`);

test("default marathon uses its exact distance and includes the partial finish", () => {
  const race = planRace(newRacePlan());
  near(race.distance, distanceForPreset("Marathon"));
  assert.equal(race.rows.length, 27);
  near(race.rows[26].miles, race.distance - 26);
  near(race.projected, 540 * race.distance);
  assert.equal(race.canLock, true);
});

test("goal finish distributes even pace without rounding each split", () => {
  const race = planRace(plan({ mode: "finish", finish: "3:40:00" }));
  near(race.goalPace, 13200 / 26.2);
  near(race.rows.at(-1).elapsed, 13200);
  assert.equal(race.canLock, true);
});

test("groups respect actual distance, reject overlap/overflow, and show the example total", () => {
  const a = group(plan({ pace: "8:22" }), "1", "5", "8:20").plan;
  assert.ok(group(a, "5", "7", "8:30").error);
  assert.ok(group(a, "6", "28", "8:30").error);
  const b = group(a, "6", "27", "8:30").plan;
  const race = planRace(b);
  assert.equal(race.rows[4].pace, 500);
  assert.equal(race.rows[5].pace, 510);
  near(race.rows[26].elapsed, 5 * 500 + 21.2 * 510);
  assert.ok(race.delta > 0);
  assert.equal(race.canLock, false);
  assert.equal(group(b, 1, 5, "8:21", 0).plan.groups[0].pace, 501);
});

test("overage always fails lock even when it rounds to the same finish second", () => {
  const race = planRace(withSplitPace(plan({distance: "0.2", pace: "8:20"}), 1, "8:21").plan);
  near(race.delta, 0.2);
  assert.equal(race.canLock, false);
});

test("a per-mile override beats its group; balancing applies only to unedited miles", () => {
  const a = group(plan({ mode: "finish", finish: "3:40:00" }), 1, 5, "8:20").plan;
  const b = withSplitPace(a, 2, "8:25").plan;
  const r = planRace({ ...b, balanced: true });
  assert.equal(r.rows[0].pace, 500);
  assert.equal(r.rows[1].pace, 505);
  assert.equal(r.rows[3].pace, 500);
  assert.ok(r.useBalance);
  near(r.rows[5].pace, (13200 - 2505) / 21.2);
  near(r.projected, 13200);
  assert.equal(r.canLock, true);
});

test("invalid inputs and orphaned range after reducing mileage cannot lock", () => {
  assert.ok(planRace(plan({ distance: "" })).error);
  assert.ok(planRace(plan({ distance: "501" })).error);
  assert.ok(planRace(plan({ pace: "8:60" })).error);
  const a = group(plan(), 6, 27, "8:30").plan;
  assert.ok(planRace({ ...a, distance: "5" }).error);
  assert.ok(withSplitPace(plan(), 28, "8:30").error);
});

test("locked plan restores after reload, but corrupt or invalid storage cannot lock", () => {
  const original = { ...newRacePlan(), locked: true };
  const storage = { getItem(key) { assert.equal(key, STORAGE_KEY); return JSON.stringify(original); } };
  assert.deepEqual(readRacePlan(storage, newRacePlan()), original);
  assert.equal(readRacePlan({ getItem: () => "!" }, newRacePlan()).locked, false);
  assert.equal(readRacePlan({ getItem: () => JSON.stringify({ ...original, distance: "1000", preset: "" }) }, newRacePlan()).locked, false);
});
