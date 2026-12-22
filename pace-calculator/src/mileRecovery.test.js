import test from "node:test";
import assert from "node:assert/strict";
import { calculateMileRecovery, formatSeconds, milePositions } from "./paceMath.js";

test("quarter and fine presets stop before the marker", () => {
  assert.deepEqual(milePositions("quarters"), [0.25, 0.5, 0.75]);
  assert.deepEqual(milePositions("fine"), [0.15, 0.3, 0.45, 0.6, 0.75, 0.9]);
  assert.deepEqual(milePositions("fine", 0.218757), [0.15]);
  assert.deepEqual(milePositions("quarters", 0.25), []);
});

test("mile four at 0.75 and 10:00/mi needs 6:00/mi for a 9:00 split", () => {
  const r = calculateMileRecovery({ distance: 1, position: 0.75, currentPace: 600, goalPace: 540 });
  assert.equal(r.remaining, 0.25);
  assert.equal(r.elapsed, 450);
  assert.equal(formatSeconds(r.neededPace), "6:00");
});

test("uses the actual partial finish distance and precise split target", () => {
  const r = calculateMileRecovery({ distance: 0.218757, position: 0.15, currentPace: 540.23, goalPace: 540.23 });
  assert.ok(Math.abs(r.neededPace - 540.23) < 1e-8);
});

test("reports a missed target or invalid positions without recommending an impossible pace", () => {
  const input = { distance: 1, position: 0.9, currentPace: 600, goalPace: 540 };
  assert.match(calculateMileRecovery(input).error, /already passed/);
  assert.match(calculateMileRecovery({ ...input, position: 1 }).error, /before the split ends/);
  assert.match(calculateMileRecovery({ ...input, currentPace: null }).error, /valid paces/);
});
